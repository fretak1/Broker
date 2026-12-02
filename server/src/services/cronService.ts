import nodeCron from 'node-cron';
import axios from 'axios';
import prisma from '../lib/prisma.js';

const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000;

/**
 * Automatically marks ACTIVE listings past their 14-day expiresAt timestamp as EXPIRED
 * and notifies their owners so they can renew if still available.
 */
export async function expireStaleListings() {
    const now = new Date();

    const staleListings = await prisma.listing.findMany({
        where: {
            status: 'ACTIVE',
            expiresAt: { lte: now }
        },
        select: {
            id: true,
            title: true,
            brokerId: true
        }
    });

    if (staleListings.length === 0) {
        return { expiredCount: 0, listingIds: [] as string[] };
    }

    const ids = staleListings.map(l => l.id);

    await prisma.$transaction([
        prisma.listing.updateMany({
            where: { id: { in: ids } },
            data: { status: 'EXPIRED' }
        }),
        prisma.notification.createMany({
            data: staleListings.map(l => ({
                userId: l.brokerId,
                title: '⏰ Listing Expired',
                message: `Your listing "${l.title}" reached its 14-day lifecycle. Tap Renew to reactivate it for another 14 days.`,
                type: 'SYSTEM',
                link: `/listings/${l.id}`
            }))
        })
    ]);

    return { expiredCount: staleListings.length, listingIds: ids };
}

/**
 * Finds active listings expiring within 48 hours and sends an EXPIRATION_WARNING
 * notification once per listing within the 48-hour window.
 */
export async function sendExpirationReminders() {
    const now = new Date();
    const warningCutoff = new Date(now.getTime() + FORTY_EIGHT_HOURS_MS);
    const recentWindowStart = new Date(now.getTime() - FORTY_EIGHT_HOURS_MS);

    const expiringSoon = await prisma.listing.findMany({
        where: {
            status: 'ACTIVE',
            expiresAt: {
                gt: now,
                lte: warningCutoff
            }
        },
        include: {
            broker: {
                select: {
                    id: true,
                    name: true,
                    telegramChatId: true
                }
            }
        }
    });

    if (expiringSoon.length === 0) {
        return { remindedCount: 0, listingIds: [] as string[] };
    }

    const candidateLinks = expiringSoon.map(l => `/listings/${l.id}`);

    // Prevent duplicate hourly reminders for the same listing inside the 48h window
    const alreadyWarned = await prisma.notification.findMany({
        where: {
            type: 'EXPIRATION_WARNING',
            link: { in: candidateLinks },
            createdAt: { gte: recentWindowStart }
        },
        select: { link: true }
    });

    const warnedSet = new Set(alreadyWarned.map(n => n.link));
    const toRemind = expiringSoon.filter(l => !warnedSet.has(`/listings/${l.id}`));

    if (toRemind.length === 0) {
        return { remindedCount: 0, listingIds: [] as string[] };
    }

    await prisma.notification.createMany({
        data: toRemind.map(l => {
            const hoursLeft = Math.max(1, Math.round((l.expiresAt.getTime() - now.getTime()) / (60 * 60 * 1000)));
            return {
                userId: l.brokerId,
                title: `⏳ Expiring Soon (${hoursLeft}h left): ${l.title}`,
                message: `Your listing "${l.title}" will expire in ~${hoursLeft} hours. Tap Renew (+14 days) if this deal is still active.`,
                type: 'EXPIRATION_WARNING',
                link: `/listings/${l.id}`
            };
        })
    });

    // Optional Telegram webhook push for brokers synced with the bot
    const telegramWebhookUrl = process.env.TELEGRAM_BOT_WEBHOOK_URL;
    if (telegramWebhookUrl) {
        const telegramTargets = toRemind.filter(l => Boolean(l.broker.telegramChatId));
        if (telegramTargets.length > 0) {
            await axios.post(
                telegramWebhookUrl,
                {
                    event: 'EXPIRATION_WARNING_BATCH',
                    listings: telegramTargets.map(l => ({
                        listingId: l.id,
                        title: l.title,
                        expiresAt: l.expiresAt,
                        telegramChatId: l.broker.telegramChatId
                    }))
                },
                {
                    timeout: 5000,
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Telegram-Bot-Secret': process.env.TELEGRAM_BOT_SECRET || ''
                    }
                }
            ).catch(err => {
                console.warn('Telegram expiration reminder webhook note:', err.message);
            });
        }
    }

    return {
        remindedCount: toRemind.length,
        listingIds: toRemind.map(l => l.id)
    };
}

/**
 * Deactivates VIP Monthly Passes whose 30-day endDate has passed.
 */
export async function expireOldVipSubscriptions() {
    const result = await prisma.subscription.updateMany({
        where: {
            isActive: true,
            endDate: { lte: new Date() }
        },
        data: { isActive: false }
    });

    return { expiredSubscriptions: result.count };
}

/**
 * Runs all B2B maintenance sweeps sequentially.
 */
export async function runHourlyMaintenanceSweep() {
    try {
        const expired = await expireStaleListings();
        const reminders = await sendExpirationReminders();
        const subs = await expireOldVipSubscriptions();

        if (expired.expiredCount > 0 || reminders.remindedCount > 0 || subs.expiredSubscriptions > 0) {
            console.log(
                `[CronSweep] Expired listings: ${expired.expiredCount}, 48h reminders: ${reminders.remindedCount}, Expired VIPs: ${subs.expiredSubscriptions}`
            );
        }

        return { ...expired, ...reminders, ...subs };
    } catch (error) {
        console.error('Error in B2B hourly maintenance cron:', error);
        return null;
    }
}

// Schedule automated freshness & subscription sweep every hour
export const initCronJobs = () => {
    nodeCron.schedule('0 * * * *', () => {
        runHourlyMaintenanceSweep();
    });

    console.log('B2B Cron jobs initialized (hourly freshness & subscription sweep)');
};
