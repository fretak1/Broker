import prisma from '../lib/prisma.js';

export class WalletError extends Error {
    statusCode: number;

    constructor(message: string, statusCode: number = 400) {
        super(message);
        this.name = 'WalletError';
        this.statusCode = statusCode;
    }
}

/**
 * Fetches or initializes the global SystemConfig row ('default').
 */
export async function getSystemMonetizationConfig() {
    return prisma.systemConfig.upsert({
        where: { id: 'default' },
        update: {},
        create: {
            id: 'default',
            isMonetizationActive: false,
            unlockCostETB: 50.0,
            monthlySubCostETB: 400.0,
            freeTrialUnlocks: 5,
            listingDurationDays: 14
        }
    });
}

export interface UpdateMonetizationInput {
    isMonetizationActive?: boolean;
    unlockCostETB?: number;
    monthlySubCostETB?: number;
    freeTrialUnlocks?: number;
    listingDurationDays?: number;
}

/**
 * Updates global monetization settings & pricing (Admin only).
 */
export async function updateSystemMonetizationConfig(input: UpdateMonetizationInput) {
    const updateData: any = {};

    if (typeof input.isMonetizationActive === 'boolean') {
        updateData.isMonetizationActive = input.isMonetizationActive;
    }

    if (input.unlockCostETB !== undefined) {
        const val = Number(input.unlockCostETB);
        if (isNaN(val) || val < 0) {
            throw new WalletError('unlockCostETB must be a non-negative number.', 400);
        }
        updateData.unlockCostETB = val;
    }

    if (input.monthlySubCostETB !== undefined) {
        const val = Number(input.monthlySubCostETB);
        if (isNaN(val) || val < 0) {
            throw new WalletError('monthlySubCostETB must be a non-negative number.', 400);
        }
        updateData.monthlySubCostETB = val;
    }

    if (input.freeTrialUnlocks !== undefined) {
        const val = Math.floor(Number(input.freeTrialUnlocks));
        if (isNaN(val) || val < 0) {
            throw new WalletError('freeTrialUnlocks must be a non-negative integer.', 400);
        }
        updateData.freeTrialUnlocks = val;
    }

    if (input.listingDurationDays !== undefined) {
        const val = Math.floor(Number(input.listingDurationDays));
        if (isNaN(val) || val < 1) {
            throw new WalletError('listingDurationDays must be at least 1 day.', 400);
        }
        updateData.listingDurationDays = val;
    }

    return prisma.systemConfig.upsert({
        where: { id: 'default' },
        update: updateData,
        create: {
            id: 'default',
            isMonetizationActive: updateData.isMonetizationActive ?? false,
            unlockCostETB: updateData.unlockCostETB ?? 50.0,
            monthlySubCostETB: updateData.monthlySubCostETB ?? 400.0,
            freeTrialUnlocks: updateData.freeTrialUnlocks ?? 5,
            listingDurationDays: updateData.listingDurationDays ?? 14
        }
    });
}

/**
 * Returns the broker's wallet balance, free trial credits, active VIP subscription,
 * current pricing config, and transaction ledger.
 */
export async function getBrokerWalletSummary(brokerId: string) {
    const config = await getSystemMonetizationConfig();
    const now = new Date();

    const [wallet, activeSub] = await Promise.all([
        prisma.wallet.upsert({
            where: { userId: brokerId },
            update: {},
            create: {
                userId: brokerId,
                balance: 0,
                freeUnlocksRemaining: config.freeTrialUnlocks
            },
            include: {
                transactions: {
                    orderBy: { createdAt: 'desc' },
                    take: 25
                }
            }
        }),
        prisma.subscription.findFirst({
            where: {
                userId: brokerId,
                isActive: true,
                endDate: { gt: now }
            },
            orderBy: { endDate: 'desc' }
        })
    ]);

    const daysRemaining = activeSub
        ? Math.max(0, Math.ceil((activeSub.endDate.getTime() - now.getTime()) / 86400000))
        : 0;

    return {
        walletId: wallet.id,
        balanceETB: wallet.balance,
        freeUnlocksRemaining: wallet.freeUnlocksRemaining,
        activeSubscription: activeSub
            ? {
                  id: activeSub.id,
                  plan: activeSub.plan,
                  startDate: activeSub.startDate,
                  endDate: activeSub.endDate,
                  daysRemaining
              }
            : null,
        pricing: {
            isMonetizationActive: config.isMonetizationActive,
            unlockCostETB: config.unlockCostETB,
            monthlySubCostETB: config.monthlySubCostETB
        },
        transactions: wallet.transactions
    };
}

/**
 * Purchases a 30-day VIP Monthly Unlimited Pass using the broker's wallet balance.
 */
export async function activateVipMonthlyPass(brokerId: string) {
    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
        const config = await tx.systemConfig.findUnique({ where: { id: 'default' } });
        const vipPriceETB = config?.monthlySubCostETB ?? 400.0;

        // 1. Prevent accidental double subscription if already active
        const existingSub = await tx.subscription.findFirst({
            where: {
                userId: brokerId,
                isActive: true,
                endDate: { gt: now }
            }
        });

        if (existingSub) {
            throw new WalletError(
                `You already have an active VIP Monthly Pass valid until ${existingSub.endDate.toDateString()}.`,
                400
            );
        }

        // 2. Verify wallet & deduct atomically
        const wallet = await tx.wallet.findUnique({ where: { userId: brokerId } });
        if (!wallet || wallet.balance < vipPriceETB) {
            const currentBal = wallet?.balance ?? 0;
            throw new WalletError(
                `Insufficient wallet balance (${currentBal} ETB). VIP Monthly Pass costs ${vipPriceETB} ETB.`,
                402
            );
        }

        const deducted = await tx.wallet.updateMany({
            where: {
                id: wallet.id,
                balance: { gte: vipPriceETB }
            },
            data: {
                balance: { decrement: vipPriceETB }
            }
        });

        if (deducted.count !== 1) {
            throw new WalletError('Insufficient wallet balance for VIP Monthly Pass.', 402);
        }

        // 3. Create 30-day VIP subscription
        const endDate = new Date(now.getTime() + 30 * 86400000);
        const subscription = await tx.subscription.create({
            data: {
                userId: brokerId,
                plan: 'VIP_MONTHLY',
                startDate: now,
                endDate,
                isActive: true
            }
        });

        // 4. Record ledger transaction
        await tx.walletTransaction.create({
            data: {
                walletId: wallet.id,
                amount: -vipPriceETB,
                type: 'UNLOCK_SPEND',
                reference: subscription.id,
                description: 'VIP Monthly Unlimited Pass (30 Days)'
            }
        });

        // 5. Notify broker
        await tx.notification.create({
            data: {
                userId: brokerId,
                title: '⭐ VIP Monthly Pass Activated',
                message: `Unlimited contact unlocks are now active until ${endDate.toDateString()}.`,
                type: 'SYSTEM',
                link: '/wallet'
            }
        });

        return {
            subscription,
            chargedETB: vipPriceETB,
            newBalanceETB: wallet.balance - vipPriceETB
        };
    });

    return result;
}

/**
 * Admin helper to credit or debit a broker's wallet manually (e.g. promo bonuses or cash verification).
 */
export async function adminAdjustWallet(brokerId: string, amountETB: number, description: string) {
    if (isNaN(amountETB) || amountETB === 0) {
        throw new WalletError('Adjustment amount must be a non-zero number.', 400);
    }

    return prisma.$transaction(async (tx) => {
        const wallet = await tx.wallet.upsert({
            where: { userId: brokerId },
            update: {},
            create: { userId: brokerId, balance: 0, freeUnlocksRemaining: 5 }
        });

        if (wallet.balance + amountETB < 0) {
            throw new WalletError('Adjustment would cause negative wallet balance.', 400);
        }

        const updatedWallet = await tx.wallet.update({
            where: { id: wallet.id },
            data: { balance: { increment: amountETB } }
        });

        const txRecord = await tx.walletTransaction.create({
            data: {
                walletId: wallet.id,
                amount: amountETB,
                type: 'ADMIN_ADJUSTMENT',
                description: description || 'Admin wallet adjustment'
            }
        });

        return { wallet: updatedWallet, transaction: txRecord };
    });
}
