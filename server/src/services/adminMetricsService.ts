import axios from 'axios';
import prisma from '../lib/prisma.js';

const VALID_CITIES = ['ADDIS_ABABA', 'BAHIR_DAR'] as const;
const VALID_SECTORS = ['RESIDENTIAL', 'COMMERCIAL', 'LAND', 'VEHICLE'] as const;

export class AdminError extends Error {
    statusCode: number;

    constructor(message: string, statusCode: number = 400) {
        super(message);
        this.name = 'AdminError';
        this.statusCode = statusCode;
    }
}

function groupCountsToMap<T extends Record<string, any>>(
    rows: T[],
    keyField: keyof T,
    defaults: Record<string, number> = {}
): Record<string, number> {
    const result: Record<string, number> = { ...defaults };
    for (const row of rows) {
        const key = String(row[keyField] ?? 'UNSPECIFIED');
        result[key] = row._count?._all ?? 0;
    }
    return result;
}

/**
 * Computes real-time B2B marketplace metrics across Addis Ababa and Bahir Dar.
 */
export async function getAdminMarketplaceMetrics() {
    const now = new Date();

    const [
        brokerAgg,
        verifiedBrokersCount,
        brokersByCity,
        listingsByStatus,
        listingsByType,
        listingsByCity,
        listingsByCategory,
        matchAgg,
        totalUnlocks,
        refundedUnlocks,
        unlocksByFeedback,
        depositsAgg,
        activeVipCount
    ] = await Promise.all([
        prisma.user.aggregate({
            where: { role: 'BROKER' },
            _count: { _all: true },
            _avg: { trustScore: true }
        }),
        prisma.user.count({ where: { role: 'BROKER', isVerified: true } }),
        prisma.user.groupBy({
            by: ['operatingCity'],
            where: { role: 'BROKER' },
            _count: { _all: true }
        }),
        prisma.listing.groupBy({
            by: ['status'],
            _count: { _all: true }
        }),
        prisma.listing.groupBy({
            by: ['type'],
            _count: { _all: true }
        }),
        prisma.listing.groupBy({
            by: ['city'],
            _count: { _all: true }
        }),
        prisma.listing.groupBy({
            by: ['category'],
            _count: { _all: true }
        }),
        prisma.match.aggregate({
            _count: { _all: true },
            _avg: { matchScore: true }
        }),
        prisma.contactUnlock.count(),
        prisma.contactUnlock.count({ where: { isRefunded: true } }),
        prisma.contactUnlock.groupBy({
            by: ['feedbackRating'],
            _count: { _all: true }
        }),
        prisma.walletTransaction.aggregate({
            where: { type: 'DEPOSIT' },
            _sum: { amount: true },
            _count: { _all: true }
        }),
        prisma.subscription.count({
            where: { isActive: true, endDate: { gt: now } }
        })
    ]);

    const statusCounts = groupCountsToMap(listingsByStatus, 'status', {
        ACTIVE: 0,
        MATCHED: 0,
        CLOSED: 0,
        EXPIRED: 0
    });
    const totalListings = Object.values(statusCounts).reduce((sum, n) => sum + n, 0);

    return {
        generatedAt: now.toISOString(),
        brokers: {
            total: brokerAgg._count._all,
            verified: verifiedBrokersCount,
            averageTrustScore: Math.round(brokerAgg._avg.trustScore ?? 50),
            byCity: groupCountsToMap(brokersByCity, 'operatingCity', {
                ADDIS_ABABA: 0,
                BAHIR_DAR: 0
            })
        },
        listings: {
            total: totalListings,
            byStatus: statusCounts,
            byType: groupCountsToMap(listingsByType, 'type', {
                SUPPLY: 0,
                DEMAND: 0
            }),
            byCity: groupCountsToMap(listingsByCity, 'city', {
                ADDIS_ABABA: 0,
                BAHIR_DAR: 0
            }),
            byCategory: groupCountsToMap(listingsByCategory, 'category', {
                RESIDENTIAL: 0,
                COMMERCIAL: 0,
                LAND: 0,
                VEHICLE: 0
            })
        },
        matchmaking: {
            totalMatches: matchAgg._count._all,
            averageMatchScore: Math.round(matchAgg._avg.matchScore ?? 0)
        },
        contactExchange: {
            totalUnlocks,
            refundedUnlocks,
            feedbackBreakdown: groupCountsToMap(unlocksByFeedback, 'feedbackRating')
        },
        revenue: {
            totalDepositsETB: depositsAgg._sum.amount ?? 0,
            depositTransactionsCount: depositsAgg._count._all,
            activeVipSubscriptions: activeVipCount
        }
    };
}

export interface AdminBroadcastInput {
    title: string;
    message: string;
    city?: string;
    sector?: string;
}

/**
 * Broadcasts an announcement notification (in-app + optional Telegram webhook)
 * to brokers filtered optionally by operatingCity and/or sector.
 */
export async function broadcastAdminAnnouncement(input: AdminBroadcastInput) {
    const title = input.title?.trim();
    const message = input.message?.trim();

    if (!title || title.length < 3) {
        throw new AdminError('Broadcast title must be at least 3 characters.', 400);
    }
    if (!message || message.length < 5) {
        throw new AdminError('Broadcast message must be at least 5 characters.', 400);
    }

    const where: any = { role: 'BROKER' };

    let normalizedCity: string | undefined;
    if (input.city) {
        normalizedCity = String(input.city).toUpperCase();
        if (!(VALID_CITIES as readonly string[]).includes(normalizedCity)) {
            throw new AdminError(`Invalid city filter. Must be ADDIS_ABABA or BAHIR_DAR.`, 400);
        }
        where.operatingCity = normalizedCity;
    }

    let normalizedSector: string | undefined;
    if (input.sector) {
        normalizedSector = String(input.sector).toUpperCase();
        if (!(VALID_SECTORS as readonly string[]).includes(normalizedSector)) {
            throw new AdminError(`Invalid sector filter. Must be RESIDENTIAL, COMMERCIAL, LAND, or VEHICLE.`, 400);
        }
        where.sectors = { has: normalizedSector };
    }

    const recipients = await prisma.user.findMany({
        where,
        select: { id: true, telegramChatId: true }
    });

    if (recipients.length === 0) {
        return {
            recipientCount: 0,
            city: normalizedCity ?? 'ALL',
            sector: normalizedSector ?? 'ALL'
        };
    }

    await prisma.notification.createMany({
        data: recipients.map(r => ({
            userId: r.id,
            title,
            message,
            type: 'SYSTEM',
            link: '/notifications'
        }))
    });

    const telegramWebhookUrl = process.env.TELEGRAM_BOT_WEBHOOK_URL;
    if (telegramWebhookUrl) {
        const chatIds = recipients.map(r => r.telegramChatId).filter(Boolean);
        if (chatIds.length > 0) {
            await axios.post(
                telegramWebhookUrl,
                {
                    event: 'ADMIN_BROADCAST',
                    title,
                    message,
                    city: normalizedCity ?? 'ALL',
                    sector: normalizedSector ?? 'ALL',
                    telegramChatIds: chatIds
                },
                {
                    timeout: 5000,
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Telegram-Bot-Secret': process.env.TELEGRAM_BOT_SECRET || ''
                    }
                }
            ).catch(err => {
                console.warn('Telegram broadcast webhook note:', err.message);
            });
        }
    }

    return {
        recipientCount: recipients.length,
        city: normalizedCity ?? 'ALL',
        sector: normalizedSector ?? 'ALL'
    };
}
