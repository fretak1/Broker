import prisma from '../lib/prisma.js';
import { emitNotification } from '../socket.js';

export type UnlockPaymentSource =
    | 'FREE_LAUNCH_MODE'
    | 'VIP_SUBSCRIPTION'
    | 'FREE_TRIAL_CREDIT'
    | 'WALLET_BALANCE'
    | 'ALREADY_UNLOCKED'
    | 'OWNER';

export class UnlockError extends Error {
    statusCode: number;

    constructor(message: string, statusCode: number = 400) {
        super(message);
        this.name = 'UnlockError';
        this.statusCode = statusCode;
    }
}

function formatBrokerContact(broker: any) {
    return {
        id: broker.id,
        name: broker.name,
        phoneNumber: broker.phoneNumber,
        telegramUsername: broker.telegramUsername ?? null,
        operatingCity: broker.operatingCity,
        trustScore: broker.trustScore,
        isVerified: broker.isVerified
    };
}

/**
 * Unlocks the counterpart broker's direct contact details for a listing.
 * Enforces idempotency (never double-charges), ownership bypass, and the
 * global monetization toggle (Free Launch Mode vs Paid Credit/VIP Mode).
 */
export async function unlockListingContact(unlockedById: string, listingId: string) {
    if (!unlockedById || !listingId) {
        throw new UnlockError('Broker ID and Listing ID are required.', 400);
    }

    // 1. Check if already unlocked first (idempotent — works even if listing later closed/expired)
    const existingUnlock = await prisma.contactUnlock.findUnique({
        where: {
            unlockedById_listingId: { unlockedById, listingId }
        },
        include: {
            targetBroker: {
                select: {
                    id: true,
                    name: true,
                    phoneNumber: true,
                    telegramUsername: true,
                    operatingCity: true,
                    trustScore: true,
                    isVerified: true
                }
            }
        }
    });

    if (existingUnlock) {
        return {
            alreadyUnlocked: true,
            costETB: existingUnlock.costETB,
            paymentSource: 'ALREADY_UNLOCKED' as UnlockPaymentSource,
            unlock: existingUnlock,
            contact: formatBrokerContact(existingUnlock.targetBroker)
        };
    }

    // 2. Fetch the target listing & poster broker details
    const listing = await prisma.listing.findUnique({
        where: { id: listingId },
        include: {
            broker: {
                select: {
                    id: true,
                    name: true,
                    phoneNumber: true,
                    telegramUsername: true,
                    operatingCity: true,
                    trustScore: true,
                    isVerified: true
                }
            }
        }
    });

    if (!listing) {
        throw new UnlockError('Listing not found.', 404);
    }

    // 3. Owner bypass: a broker viewing/unlocking their own listing pays 0 ETB
    if (listing.brokerId === unlockedById) {
        return {
            alreadyUnlocked: true,
            isOwner: true,
            costETB: 0,
            paymentSource: 'OWNER' as UnlockPaymentSource,
            unlock: null,
            contact: formatBrokerContact(listing.broker)
        };
    }

    // 4. Only ACTIVE and unexpired listings can be newly unlocked
    const now = new Date();
    if (listing.status !== 'ACTIVE') {
        throw new UnlockError(`Cannot unlock contact: listing is ${listing.status}.`, 400);
    }
    if (listing.expiresAt.getTime() <= now.getTime()) {
        throw new UnlockError('Cannot unlock contact: this listing has expired.', 400);
    }

    // 5. Execute monetization & unlock creation atomically
    const result = await prisma.$transaction(async (tx) => {
        const config = await tx.systemConfig.findUnique({ where: { id: 'default' } });
        const isMonetizationActive = config?.isMonetizationActive ?? false;
        const unlockCostETB = config?.unlockCostETB ?? 50;

        let costETB = 0;
        let paymentSource: UnlockPaymentSource = 'FREE_LAUNCH_MODE';

        if (isMonetizationActive) {
            // Check 5a: Active VIP Monthly Subscription
            const activeSub = await tx.subscription.findFirst({
                where: {
                    userId: unlockedById,
                    isActive: true,
                    endDate: { gt: now }
                }
            });

            if (activeSub) {
                costETB = 0;
                paymentSource = 'VIP_SUBSCRIPTION';
            } else {
                // Check 5b: Free Trial Unlocks or Wallet Balance
                const wallet = await tx.wallet.findUnique({ where: { userId: unlockedById } });
                if (!wallet) {
                    throw new UnlockError(
                        'Insufficient wallet balance. Please top up your wallet or subscribe to a VIP pass.',
                        402
                    );
                }

                // Try atomic deduction from free trial unlocks first
                const freeUpdated = await tx.wallet.updateMany({
                    where: {
                        id: wallet.id,
                        freeUnlocksRemaining: { gt: 0 }
                    },
                    data: {
                        freeUnlocksRemaining: { decrement: 1 }
                    }
                });

                if (freeUpdated.count === 1) {
                    costETB = 0;
                    paymentSource = 'FREE_TRIAL_CREDIT';
                } else {
                    // Try atomic deduction from ETB wallet balance
                    const balanceUpdated = await tx.wallet.updateMany({
                        where: {
                            id: wallet.id,
                            balance: { gte: unlockCostETB }
                        },
                        data: {
                            balance: { decrement: unlockCostETB }
                        }
                    });

                    if (balanceUpdated.count !== 1) {
                        throw new UnlockError(
                            `Insufficient wallet balance (${wallet.balance} ETB). Unlock costs ${unlockCostETB} ETB.`,
                            402
                        );
                    }

                    costETB = unlockCostETB;
                    paymentSource = 'WALLET_BALANCE';

                    await tx.walletTransaction.create({
                        data: {
                            walletId: wallet.id,
                            amount: -unlockCostETB,
                            type: 'UNLOCK_SPEND',
                            reference: listingId,
                            description: `Contact unlock for listing: ${listing.title}`
                        }
                    });
                }
            }
        }

        // 6. Create the ContactUnlock record
        const unlock = await tx.contactUnlock.create({
            data: {
                unlockedById,
                listingId,
                targetBrokerId: listing.brokerId,
                costETB
            }
        });

        // 7. Increment listing unlock counter
        await tx.listing.update({
            where: { id: listingId },
            data: { unlocksCount: { increment: 1 } }
        });

        // 8. Notify the listing owner that a colleague unlocked their contact
        const ownerNotification = await tx.notification.create({
            data: {
                userId: listing.brokerId,
                title: '📞 Contact Unlocked',
                message: `A fellow broker unlocked your contact for "${listing.title}". Expect a call soon!`,
                type: 'CONTACT_UNLOCKED',
                link: '/matches'
            }
        });

        return { unlock, costETB, paymentSource, ownerNotification };
    });

    emitNotification(listing.brokerId, result.ownerNotification);

    return {
        alreadyUnlocked: false,
        costETB: result.costETB,
        paymentSource: result.paymentSource,
        unlock: result.unlock,
        contact: formatBrokerContact(listing.broker)
    };
}

/**
 * Returns the authenticated broker's unlocked contact history ("My Connections / Call History").
 */
export async function getBrokerUnlockHistory(brokerId: string) {
    const unlocks = await prisma.contactUnlock.findMany({
        where: { unlockedById: brokerId },
        orderBy: { createdAt: 'desc' },
        include: {
            listing: {
                select: {
                    id: true,
                    type: true,
                    category: true,
                    dealType: true,
                    title: true,
                    city: true,
                    subcity: true,
                    zone: true,
                    priceMin: true,
                    priceMax: true,
                    commissionSplit: true,
                    status: true
                }
            },
            targetBroker: {
                select: {
                    id: true,
                    name: true,
                    phoneNumber: true,
                    telegramUsername: true,
                    operatingCity: true,
                    trustScore: true,
                    isVerified: true
                }
            }
        }
    });

    return unlocks.map((u) => ({
        unlockId: u.id,
        unlockedAt: u.createdAt,
        costETB: u.costETB,
        isRefunded: u.isRefunded,
        feedbackRating: u.feedbackRating,
        feedbackComment: u.feedbackComment,
        feedbackSubmittedAt: u.feedbackSubmittedAt,
        listing: u.listing,
        contact: formatBrokerContact(u.targetBroker)
    }));
}

const TRUST_DELTAS = {
    VERIFIED_LEAD: 5,
    FAKE_OR_STALE: -15,
    NO_ANSWER: 0
} as const;

type ValidFeedbackRating = keyof typeof TRUST_DELTAS;
const AUTO_REFUND_WINDOW_MS = 2 * 60 * 60 * 1000; // 2 hours

/**
 * Records post-call feedback for an unlocked contact, updates the poster's trust score,
 * and issues an automatic wallet refund if reported FAKE_OR_STALE within 2 hours of a paid unlock.
 */
export async function submitUnlockFeedback(
    unlockId: string,
    brokerId: string,
    rating: string,
    comment?: string
) {
    const normalizedRating = rating ? String(rating).toUpperCase() : '';
    if (!(normalizedRating in TRUST_DELTAS)) {
        throw new UnlockError(
            'Invalid feedback rating. Must be VERIFIED_LEAD, FAKE_OR_STALE, or NO_ANSWER.',
            400
        );
    }

    const typedRating = normalizedRating as ValidFeedbackRating;
    const unlock = await prisma.contactUnlock.findUnique({
        where: { id: unlockId },
        include: {
            listing: { select: { id: true, title: true } },
            targetBroker: { select: { id: true, trustScore: true } }
        }
    });

    if (!unlock) {
        throw new UnlockError('Unlock record not found.', 404);
    }

    if (unlock.unlockedById !== brokerId) {
        throw new UnlockError('Forbidden: Only the broker who unlocked this contact can submit feedback.', 403);
    }

    if (unlock.feedbackRating !== null) {
        throw new UnlockError('Feedback has already been submitted for this unlock.', 400);
    }

    const delta = TRUST_DELTAS[typedRating];
    const nextTrustScore = Math.max(0, Math.min(100, unlock.targetBroker.trustScore + delta));
    const withinRefundWindow = (Date.now() - unlock.createdAt.getTime()) <= AUTO_REFUND_WINDOW_MS;
    const shouldAutoRefund =
        typedRating === 'FAKE_OR_STALE' &&
        unlock.costETB > 0 &&
        !unlock.isRefunded &&
        withinRefundWindow;

    const result = await prisma.$transaction(async (tx) => {
        let refundedAmountETB = 0;

        if (shouldAutoRefund) {
            const callerWallet = await tx.wallet.upsert({
                where: { userId: brokerId },
                update: { balance: { increment: unlock.costETB } },
                create: { userId: brokerId, balance: unlock.costETB, freeUnlocksRemaining: 0 }
            });

            await tx.walletTransaction.create({
                data: {
                    walletId: callerWallet.id,
                    amount: unlock.costETB,
                    type: 'REFUND',
                    reference: unlock.id,
                    description: `Auto-refund for fake/stale lead: ${unlock.listing.title}`
                }
            });

            refundedAmountETB = unlock.costETB;
        }

        const updatedUnlock = await tx.contactUnlock.update({
            where: { id: unlockId },
            data: {
                feedbackRating: typedRating,
                feedbackComment: comment?.trim() || null,
                feedbackSubmittedAt: new Date(),
                isRefunded: unlock.isRefunded || refundedAmountETB > 0
            }
        });

        if (delta !== 0) {
            await tx.user.update({
                where: { id: unlock.targetBrokerId },
                data: { trustScore: nextTrustScore }
            });
        }

        if (typedRating === 'FAKE_OR_STALE') {
            await tx.notification.create({
                data: {
                    userId: unlock.targetBrokerId,
                    title: '⚠️ Lead Quality Warning (-15 Trust)',
                    message: `A colleague reported "${unlock.listing.title}" as sold or inaccurate. Please close unavailable listings to protect your Trust Score (now ${nextTrustScore}).`,
                    type: 'SYSTEM',
                    link: '/listings/my-listings'
                }
            });
        }

        return { updatedUnlock, refundedAmountETB };
    });

    return {
        unlock: result.updatedUnlock,
        trustScoreChange: delta,
        newTargetTrustScore: nextTrustScore,
        refundedAmountETB: result.refundedAmountETB
    };
}
