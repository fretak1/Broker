import prisma from '../lib/prisma.js';
import axios from 'axios';
import { emitNotification } from '../socket.js';

interface NotifyMatchParams {
    matchId: string;
    supplyId: string;
    demandId: string;
    score: number;
}

/**
 * Dispatches In-App Notifications and Outbound Webhooks for high-confidence matches.
 */
export async function notifyMatchCounterparts({ matchId, supplyId, demandId, score }: NotifyMatchParams) {
    try {
        // Only notify if confidence score >= 75%
        if (score < 75) {
            return;
        }

        // Fetch supply and demand with broker details
        const [supply, demand] = await Promise.all([
            prisma.listing.findUnique({
                where: { id: supplyId },
                include: { broker: true }
            }),
            prisma.listing.findUnique({
                where: { id: demandId },
                include: { broker: true }
            })
        ]);

        if (!supply || !demand) return;

        // 1. Create In-App Notification for Supply Broker & emit via Socket.IO
        const supplyNotification = await prisma.notification.create({
            data: {
                userId: supply.brokerId,
                title: `🎯 Match Found (${score}%): ${demand.title}`,
                message: `A colleague has a client looking for inventory matching your "${supply.title}" in ${supply.subcity}.`,
                type: 'MATCH_FOUND',
                link: `/matches`
            }
        });
        emitNotification(supply.brokerId, supplyNotification);

        // 2. Create In-App Notification for Demand Broker & emit via Socket.IO
        const demandNotification = await prisma.notification.create({
            data: {
                userId: demand.brokerId,
                title: `🎯 Match Found (${score}%): ${supply.title}`,
                message: `A colleague has available inventory matching your client request "${demand.title}" in ${demand.subcity}.`,
                type: 'MATCH_FOUND',
                link: `/matches`
            }
        });
        emitNotification(demand.brokerId, demandNotification);

        // 3. Mark brokers as notified in Match record
        await prisma.match.update({
            where: { id: matchId },
            data: {
                notifiedSupplyBroker: true,
                notifiedDemandBroker: true
            }
        }).catch(() => {});

        // 4. Outbound Webhook to External Telegram Bot (if configured)
        const telegramWebhookUrl = process.env.TELEGRAM_BOT_WEBHOOK_URL;
        if (telegramWebhookUrl) {
            const webhookPayload = {
                event: 'MATCH_FOUND',
                matchId,
                matchScore: score,
                supplyBroker: {
                    id: supply.broker.id,
                    name: supply.broker.name,
                    telegramChatId: supply.broker.telegramChatId
                },
                demandBroker: {
                    id: demand.broker.id,
                    name: demand.broker.name,
                    telegramChatId: demand.broker.telegramChatId
                },
                supplyListing: {
                    id: supply.id,
                    title: supply.title,
                    price: supply.priceMin,
                    subcity: supply.subcity
                },
                demandListing: {
                    id: demand.id,
                    title: demand.title,
                    budgetMin: demand.priceMin,
                    budgetMax: demand.priceMax,
                    subcity: demand.subcity
                }
            };

            await axios.post(telegramWebhookUrl, webhookPayload, {
                timeout: 5000,
                headers: {
                    'Content-Type': 'application/json',
                    'X-Telegram-Bot-Secret': process.env.TELEGRAM_BOT_SECRET || ''
                }
            }).catch(err => {
                console.warn('Telegram webhook delivery note: Bot endpoint unreachable or not running yet.', err.message);
            });
        }
    } catch (error) {
        console.error('Error notifying match counterparts:', error);
    }
}
