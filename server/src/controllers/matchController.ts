import { Response } from 'express';
import prisma from '../lib/prisma.js';
import { AuthRequest } from '../middleware/auth.js';
import { maskPhoneNumber } from '../utils/phoneUtils.js';
import { calculateMatchBreakdown } from '../services/matchService.js';

function formatMatchForBroker(match: any, currentBrokerId: string) {
    const isSupplyMine = match.supply.brokerId === currentBrokerId;
    const myListing = isSupplyMine ? match.supply : match.demand;
    const counterpartListing = isSupplyMine ? match.demand : match.supply;
    const counterpartBroker = counterpartListing.broker;

    const hasUnlocked = Boolean(
        counterpartListing.unlocks && counterpartListing.unlocks.length > 0
    );

    const breakdown = calculateMatchBreakdown(match.supply, match.demand);

    return {
        id: match.id,
        matchScore: match.matchScore,
        scoreBreakdown: {
            location: breakdown.location,
            budget: breakdown.budget,
            commission: breakdown.commission
        },
        status: match.status,
        createdAt: match.createdAt,
        myListing: {
            id: myListing.id,
            type: myListing.type,
            title: myListing.title,
            category: myListing.category,
            dealType: myListing.dealType,
            city: myListing.city,
            subcity: myListing.subcity,
            zone: myListing.zone,
            priceMin: myListing.priceMin,
            priceMax: myListing.priceMax,
            commissionSplit: myListing.commissionSplit,
            status: myListing.status,
            createdAt: myListing.createdAt,
            expiresAt: myListing.expiresAt
        },
        counterpartListing: {
            id: counterpartListing.id,
            type: counterpartListing.type,
            title: counterpartListing.title,
            description: counterpartListing.description,
            category: counterpartListing.category,
            dealType: counterpartListing.dealType,
            city: counterpartListing.city,
            subcity: counterpartListing.subcity,
            zone: counterpartListing.zone,
            priceMin: counterpartListing.priceMin,
            priceMax: counterpartListing.priceMax,
            commissionSplit: counterpartListing.commissionSplit,
            images: counterpartListing.images,
            status: counterpartListing.status,
            createdAt: counterpartListing.createdAt,
            expiresAt: counterpartListing.expiresAt,
            isUnlocked: hasUnlocked,
            broker: {
                id: counterpartBroker?.id,
                name: hasUnlocked ? counterpartBroker?.name : null,
                operatingCity: counterpartBroker?.operatingCity,
                trustScore: counterpartBroker?.trustScore,
                isVerified: counterpartBroker?.isVerified,
                telegramUsername: hasUnlocked ? (counterpartBroker?.telegramUsername ?? null) : null,
                phoneNumber: hasUnlocked ? counterpartBroker?.phoneNumber : maskPhoneNumber(counterpartBroker?.phoneNumber),
                isContactMasked: !hasUnlocked
            }
        }
    };
}

/**
 * Get All Active Matches for the Authenticated Broker
 * GET /api/matches
 */
export async function getMyMatches(req: AuthRequest, res: Response) {
    try {
        const brokerId = req.user?.id;
        if (!brokerId) {
            return res.status(401).json({ error: 'Unauthorized: Broker context required.' });
        }

        const now = new Date();

        const matches = await prisma.match.findMany({
            where: {
                status: 'ACTIVE',
                OR: [
                    { supply: { brokerId, status: 'ACTIVE', expiresAt: { gt: now } } },
                    { demand: { brokerId, status: 'ACTIVE', expiresAt: { gt: now } } }
                ]
            },
            include: {
                supply: {
                    include: {
                        broker: true,
                        unlocks: { where: { unlockedById: brokerId }, select: { id: true } }
                    }
                },
                demand: {
                    include: {
                        broker: true,
                        unlocks: { where: { unlockedById: brokerId }, select: { id: true } }
                    }
                }
            },
            orderBy: { matchScore: 'desc' }
        });

        const formatted = matches.map(m => formatMatchForBroker(m, brokerId));

        return res.status(200).json({
            success: true,
            count: formatted.length,
            matches: formatted
        });
    } catch (error: any) {
        console.error('Error fetching broker matches:', error);
        return res.status(500).json({ error: 'Internal server error fetching matches.' });
    }
}

/**
 * Get Matches Specifically for One Listing
 * GET /api/matches/listing/:listingId
 */
export async function getMatchesForListing(req: AuthRequest, res: Response) {
    try {
        const brokerId = req.user?.id;
        const { listingId } = req.params;

        if (!brokerId) {
            return res.status(401).json({ error: 'Unauthorized: Broker context required.' });
        }

        const listing = await prisma.listing.findUnique({
            where: { id: listingId }
        });

        if (!listing) {
            return res.status(404).json({ error: 'Listing not found.' });
        }

        if (listing.brokerId !== brokerId) {
            return res.status(403).json({ error: 'Forbidden: You can only view matches for your own listings.' });
        }

        const matches = await prisma.match.findMany({
            where: {
                status: 'ACTIVE',
                OR: [
                    { supplyId: listingId },
                    { demandId: listingId }
                ]
            },
            include: {
                supply: {
                    include: {
                        broker: true,
                        unlocks: { where: { unlockedById: brokerId }, select: { id: true } }
                    }
                },
                demand: {
                    include: {
                        broker: true,
                        unlocks: { where: { unlockedById: brokerId }, select: { id: true } }
                    }
                }
            },
            orderBy: { matchScore: 'desc' }
        });

        const formatted = matches.map(m => formatMatchForBroker(m, brokerId));

        return res.status(200).json({
            success: true,
            count: formatted.length,
            matches: formatted
        });
    } catch (error: any) {
        console.error('Error fetching listing matches:', error);
        return res.status(500).json({ error: 'Internal server error fetching listing matches.' });
    }
}
