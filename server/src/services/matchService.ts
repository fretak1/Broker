import prisma from '../lib/prisma.js';
import { notifyMatchCounterparts } from './matchNotificationService.js';

export interface ScorableListing {
    id: string;
    brokerId: string;
    type: 'SUPPLY' | 'DEMAND';
    category: string;
    dealType: string;
    city: string;
    subcity: string;
    zone?: string | null;
    priceMin: number;
    priceMax?: number | null;
    commissionSplit: string;
    status: string;
    expiresAt: Date;
    bedrooms?: number | null;
    vehicleMake?: string | null;
    vehicleModel?: string | null;
}

export interface MatchScoreBreakdown {
    location: number;
    budget: number;
    commission: number;
    total: number;
}

/**
 * Calculates both the per-factor breakdown (Location 40 / Budget 40 / Commission 20)
 * and the combined match score (0 to 100%) between a Supply and Demand listing.
 */
export function calculateMatchBreakdown(supply: ScorableListing, demand: ScorableListing): MatchScoreBreakdown {
    // 1. Mandatory Gatekeeper Filters (Must be 100% compatible or Score = 0)
    if (supply.type !== 'SUPPLY' || demand.type !== 'DEMAND') {
        return { location: 0, budget: 0, commission: 0, total: 0 };
    }

    if (supply.category !== demand.category) {
        return { location: 0, budget: 0, commission: 0, total: 0 }; // e.g. Residential cannot match Vehicle
    }

    if (supply.dealType !== demand.dealType) {
        return { location: 0, budget: 0, commission: 0, total: 0 }; // e.g. For Rent cannot match For Sale
    }

    if (supply.city !== demand.city) {
        return { location: 0, budget: 0, commission: 0, total: 0 }; // e.g. Addis Ababa cannot match Bahir Dar
    }

    const now = new Date();
    if (supply.status !== 'ACTIVE' || demand.status !== 'ACTIVE') {
        return { location: 0, budget: 0, commission: 0, total: 0 };
    }

    if (supply.expiresAt.getTime() <= now.getTime() || demand.expiresAt.getTime() <= now.getTime()) {
        return { location: 0, budget: 0, commission: 0, total: 0 };
    }

    // 2. Factor 1: Location Proximity (Max 40 points)
    let locationScore = 0;
    const supplySubcity = supply.subcity.trim().toLowerCase();
    const demandSubcity = demand.subcity.trim().toLowerCase();

    if (supplySubcity === demandSubcity) {
        // Same subcity: 30 base points
        locationScore = 30;

        // Check zone precision match (+10 points)
        if (supply.zone && demand.zone) {
            const sZone = supply.zone.trim().toLowerCase();
            const dZone = demand.zone.trim().toLowerCase();
            if (sZone === dZone || sZone.includes(dZone) || dZone.includes(sZone)) {
                locationScore = 40;
            }
        }
    } else {
        // Different subcity, but same city: 15 points
        locationScore = 15;
    }

    // 3. Factor 2: Price & Budget Overlap (Max 40 points)
    let budgetScore = 0;
    const supplyPrice = supply.priceMin;
    const demandMin = demand.priceMin;
    const demandMax = demand.priceMax ?? demand.priceMin;

    if (supplyPrice >= demandMin && supplyPrice <= demandMax) {
        // Perfect fit: Supply asking price is within the buyer's budget window!
        budgetScore = 40;
    } else if (supplyPrice < demandMin) {
        // Supply asking price is cheaper than buyer's minimum expected budget (Great for buyer!)
        const diffRatio = (demandMin - supplyPrice) / demandMin;
        if (diffRatio <= 0.3) {
            budgetScore = 38; // Within 30% cheaper
        } else {
            budgetScore = 30;
        }
    } else {
        // Supply asking price is above buyer's maximum budget
        const overRatio = (supplyPrice - demandMax) / demandMax;
        if (overRatio <= 0.10) {
            // Within 10% room for Delala negotiation (e.g. asking 44k when budget is 40k)
            budgetScore = 25;
        } else if (overRatio <= 0.20) {
            // Within 20% negotiation stretch
            budgetScore = 15;
        } else {
            // Price gap is too large (>20%)
            budgetScore = 0;
        }
    }

    // 4. Factor 3: Commission Split Terms (Max 20 points)
    let commissionScore = 0;
    const sSplit = supply.commissionSplit?.toUpperCase();
    const dSplit = demand.commissionSplit?.toUpperCase();

    if (sSplit === 'FIFTY_FIFTY' && dSplit === 'FIFTY_FIFTY') {
        commissionScore = 20; // Perfect standard 50/50 Delala agreement
    } else if (sSplit === 'NEGOTIABLE' || dSplit === 'NEGOTIABLE') {
        commissionScore = 15; // Open to negotiation
    } else {
        commissionScore = 10;
    }

    // 5. Total Combined Score (0 to 100%)
    const total = Math.min(100, Math.max(0, Math.round(locationScore + budgetScore + commissionScore)));
    return {
        location: locationScore,
        budget: budgetScore,
        commission: commissionScore,
        total
    };
}

/**
 * Calculates a match score (0 to 100%) between a Supply ('አለኝ') and a Demand ('እፈልጋለሁ') listing.
 */
export function calculateMatchScore(supply: ScorableListing, demand: ScorableListing): number {
    return calculateMatchBreakdown(supply, demand).total;
}

/**
 * Scans active counterpart listings in the database for a newly posted listing.
 * Stores matches in the database when score >= 70%.
 */
export async function findAndStoreMatchesForListing(listingId: string) {
    const listing = await prisma.listing.findUnique({
        where: { id: listingId }
    });

    if (!listing || listing.status !== 'ACTIVE') {
        return [];
    }

    const now = new Date();
    if (listing.expiresAt.getTime() <= now.getTime()) {
        return [];
    }

    // Determine candidate opposite type
    const oppositeType = listing.type === 'SUPPLY' ? 'DEMAND' : 'SUPPLY';

    // Query active candidates with matching core attributes
    const candidates = await prisma.listing.findMany({
        where: {
            type: oppositeType,
            category: listing.category,
            dealType: listing.dealType,
            city: listing.city,
            status: 'ACTIVE',
            expiresAt: { gt: now },
            brokerId: { not: listing.brokerId } // Do not match broker with themselves
        }
    });

    const matchesCreated: any[] = [];

    for (const candidate of candidates) {
        const supply = listing.type === 'SUPPLY' ? listing : candidate;
        const demand = listing.type === 'DEMAND' ? listing : candidate;

        const score = calculateMatchScore(supply as any, demand as any);

        // Store matches with score >= 70%
        if (score >= 70) {
            const match = await prisma.match.upsert({
                where: {
                    supplyId_demandId: {
                        supplyId: supply.id,
                        demandId: demand.id
                    }
                },
                update: {
                    matchScore: score,
                    status: 'ACTIVE'
                },
                create: {
                    supplyId: supply.id,
                    demandId: demand.id,
                    matchScore: score,
                    status: 'ACTIVE'
                }
            });
            matchesCreated.push(match);

            // Notify counterparts if score >= 75%
            await notifyMatchCounterparts({
                matchId: match.id,
                supplyId: supply.id,
                demandId: demand.id,
                score
            }).catch(err => console.error('Notification dispatch error:', err));
        }
    }

    return matchesCreated;
}
