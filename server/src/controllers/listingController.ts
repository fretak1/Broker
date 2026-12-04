import { Response } from 'express';
import prisma from '../lib/prisma.js';
import { AuthRequest } from '../middleware/auth.js';
import { maskPhoneNumber } from '../utils/phoneUtils.js';
import { findAndStoreMatchesForListing } from '../services/matchService.js';
import { getSystemMonetizationConfig } from '../services/walletService.js';

const VALID_TYPES = ['SUPPLY', 'DEMAND'];
const VALID_CATEGORIES = ['RESIDENTIAL', 'COMMERCIAL', 'LAND', 'VEHICLE'];
const VALID_DEAL_TYPES = ['FOR_SALE', 'FOR_RENT'];
const VALID_CITIES = ['ADDIS_ABABA', 'BAHIR_DAR'];
const VALID_COMMISSION_SPLITS = ['FIFTY_FIFTY', 'NEGOTIABLE'];

/**
 * Create a new B2B Listing ('አለኝ' Supply or 'እፈልጋለሁ' Demand)
 * POST /api/listings
 */
export async function createListing(req: AuthRequest, res: Response) {
    try {
        const brokerId = req.user?.id;
        if (!brokerId) {
            return res.status(401).json({ error: 'Unauthorized: Broker authentication required.' });
        }

        const {
            type,
            category,
            dealType,
            title,
            description,
            city,
            subcity,
            zone,
            priceMin,
            priceMax,
            commissionSplit = 'FIFTY_FIFTY',
            bedrooms,
            bathrooms,
            areaSqM,
            vehicleMake,
            vehicleModel,
            vehicleYear,
            transmission,
            images = []
        } = req.body;

        // 1. Mandatory Validations
        if (!type || !VALID_TYPES.includes(String(type).toUpperCase())) {
            return res.status(400).json({
                error: `Listing type must be either 'SUPPLY' ('አለኝ') or 'DEMAND' ('እፈልጋለሁ'). Received: ${type}`
            });
        }

        if (!category || !VALID_CATEGORIES.includes(String(category).toUpperCase())) {
            return res.status(400).json({
                error: `Category must be RESIDENTIAL, COMMERCIAL, LAND, or VEHICLE. Received: ${category}`
            });
        }

        if (!dealType || !VALID_DEAL_TYPES.includes(String(dealType).toUpperCase())) {
            return res.status(400).json({
                error: `Deal type must be FOR_SALE or FOR_RENT. Received: ${dealType}`
            });
        }

        if (!title || typeof title !== 'string' || title.trim().length < 3) {
            return res.status(400).json({ error: 'Title must be at least 3 characters long.' });
        }

        // City & Location
        const normalizedCity = city ? String(city).toUpperCase() : 'ADDIS_ABABA';
        if (!VALID_CITIES.includes(normalizedCity)) {
            return res.status(400).json({
                error: `City must be either 'ADDIS_ABABA' or 'BAHIR_DAR'. Received: ${city}`
            });
        }

        if (!subcity || typeof subcity !== 'string' || subcity.trim().length < 2) {
            return res.status(400).json({ error: 'Subcity is required (e.g. "Bole", "Yeka", "Kirkos", etc.).' });
        }

        // Pricing Validation
        const parsedPriceMin = parseFloat(priceMin);
        if (isNaN(parsedPriceMin) || parsedPriceMin <= 0) {
            return res.status(400).json({ error: 'priceMin must be a positive number in ETB.' });
        }

        let parsedPriceMax: number | null = null;
        if (priceMax !== undefined && priceMax !== null && priceMax !== '') {
            parsedPriceMax = parseFloat(priceMax);
            if (isNaN(parsedPriceMax) || parsedPriceMax < parsedPriceMin) {
                return res.status(400).json({ error: 'priceMax must be greater than or equal to priceMin.' });
            }
        }

        // Commission Split
        const normalizedSplit = commissionSplit ? String(commissionSplit).toUpperCase() : 'FIFTY_FIFTY';
        if (!VALID_COMMISSION_SPLITS.includes(normalizedSplit)) {
            return res.status(400).json({
                error: `commissionSplit must be 'FIFTY_FIFTY' (50/50) or 'NEGOTIABLE'. Received: ${commissionSplit}`
            });
        }

        // 2. Calculate 14-Day Expiry Date
        const config = await prisma.systemConfig.findUnique({ where: { id: 'default' } });
        const durationDays = config?.listingDurationDays ?? 14;
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + durationDays);

        // 3. Create Listing in Database
        const listing = await prisma.listing.create({
            data: {
                brokerId,
                type: String(type).toUpperCase() as any,
                category: String(category).toUpperCase() as any,
                dealType: String(dealType).toUpperCase() as any,
                title: title.trim(),
                description: description?.trim() || null,
                city: normalizedCity as any,
                subcity: subcity.trim(),
                zone: zone?.trim() || null,
                priceMin: parsedPriceMin,
                priceMax: parsedPriceMax,
                currency: 'ETB',
                commissionSplit: normalizedSplit as any,
                // Category-specific fields
                bedrooms: bedrooms ? parseInt(bedrooms, 10) : null,
                bathrooms: bathrooms ? parseInt(bathrooms, 10) : null,
                areaSqM: areaSqM ? parseFloat(areaSqM) : null,
                vehicleMake: vehicleMake?.trim() || null,
                vehicleModel: vehicleModel?.trim() || null,
                vehicleYear: vehicleYear ? parseInt(vehicleYear, 10) : null,
                transmission: transmission?.trim() || null,
                images: Array.isArray(images) ? images : [],
                status: 'ACTIVE',
                expiresAt
            },
            include: {
                broker: {
                    select: {
                        id: true,
                        name: true,
                        operatingCity: true,
                        trustScore: true,
                        isVerified: true
                    }
                }
            }
        });

        // 4. Run automated matchmaking so Post Step 4 immediately shows matches
        let matchesCount = 0;
        try {
            const matched = await findAndStoreMatchesForListing(listing.id);
            matchesCount = matched.length;
        } catch (err) {
            console.error('Match engine error on createListing:', err);
        }

        return res.status(201).json({
            success: true,
            message: 'Listing posted successfully.',
            matchesCount,
            listing
        });
    } catch (error: any) {
        console.error('Error creating listing:', error);
        return res.status(500).json({ error: 'Internal server error while creating listing.' });
    }
}

/**
 * Public Marketplace Config (Monetization Mode, Unlock Cost, Listing Duration)
 * GET /api/listings/config
 */
export async function getListingConfig(_req: AuthRequest, res: Response) {
    try {
        const config = await getSystemMonetizationConfig();
        return res.status(200).json({
            success: true,
            pricing: {
                isMonetizationActive: config.isMonetizationActive,
                unlockCostETB: config.unlockCostETB,
                monthlySubCostETB: config.monthlySubCostETB,
                freeTrialUnlocks: config.freeTrialUnlocks,
                listingDurationDays: config.listingDurationDays
            }
        });
    } catch (error: any) {
        console.error('Error fetching listing config:', error);
        return res.status(500).json({ error: 'Internal server error fetching platform config.' });
    }
}

/**
 * Upload Listing Images to Cloudinary
 * POST /api/listings/upload-images
 */
export async function uploadListingImages(req: any, res: Response) {
    try {
        if (!req.files || !Array.isArray(req.files) || req.files.length === 0) {
            return res.status(400).json({ error: 'No images provided for upload.' });
        }

        const imageUrls = req.files.map((file: any) => file.path || file.secure_url || file.url);

        return res.status(200).json({
            success: true,
            imageUrls
        });
    } catch (error: any) {
        console.error('Error uploading listing images:', error);
        return res.status(500).json({ error: 'Image upload failed.' });
    }
}

/**
 * Privacy Sanitization Helper:
 * Ensures the poster's phone number is masked UNLESS:
 * 1. The viewer is the owner of the listing.
 * 2. The viewer has explicitly unlocked the contact.
 */
function sanitizeListingForPublic(listing: any, currentUserId?: string) {
    const isOwner = Boolean(currentUserId && currentUserId === listing.brokerId);
    const hasUnlocked = Boolean(
        isOwner || (listing.unlocks && listing.unlocks.length > 0)
    );

    const rawBroker = listing.broker;
    const sanitizedBroker = {
        id: rawBroker?.id,
        name: hasUnlocked ? rawBroker?.name : null,
        operatingCity: rawBroker?.operatingCity,
        trustScore: rawBroker?.trustScore,
        isVerified: rawBroker?.isVerified,
        telegramUsername: hasUnlocked ? (rawBroker?.telegramUsername ?? null) : null,
        // STRICT PRIVACY: Unmasked phone ONLY if unlocked or owner
        phoneNumber: hasUnlocked ? rawBroker?.phoneNumber : maskPhoneNumber(rawBroker?.phoneNumber),
        isContactMasked: !hasUnlocked
    };

    const { unlocks, broker, ...rest } = listing;

    return {
        ...rest,
        isOwner,
        isUnlocked: hasUnlocked,
        broker: sanitizedBroker
    };
}

/**
 * Public Searchable Feed with Contact Masking
 * GET /api/listings
 */
export async function getListings(req: AuthRequest, res: Response) {
    try {
        const currentUserId = req.user?.id;
        const {
            type,
            category,
            dealType,
            city,
            subcity,
            zone,
            priceMin,
            priceMax,
            page = 1,
            limit = 20
        } = req.query;

        const take = Math.min(Math.max(parseInt(String(limit), 10) || 20, 1), 50);
        const skip = (Math.max(parseInt(String(page), 10) || 1, 1) - 1) * take;

        // Build Prisma where filter
        const where: any = {
            status: 'ACTIVE',
            expiresAt: { gt: new Date() } // Only active, non-expired listings
        };

        if (type && VALID_TYPES.includes(String(type).toUpperCase())) {
            where.type = String(type).toUpperCase();
        }

        if (category && VALID_CATEGORIES.includes(String(category).toUpperCase())) {
            where.category = String(category).toUpperCase();
        }

        if (dealType && VALID_DEAL_TYPES.includes(String(dealType).toUpperCase())) {
            where.dealType = String(dealType).toUpperCase();
        }

        if (city && VALID_CITIES.includes(String(city).toUpperCase())) {
            where.city = String(city).toUpperCase();
        }

        if (subcity && typeof subcity === 'string' && subcity.trim()) {
            where.subcity = { contains: subcity.trim(), mode: 'insensitive' };
        }

        if (zone && typeof zone === 'string' && zone.trim()) {
            where.zone = { contains: zone.trim(), mode: 'insensitive' };
        }

        if (priceMin || priceMax) {
            where.priceMin = {};
            if (priceMin && !isNaN(parseFloat(String(priceMin)))) {
                where.priceMin.gte = parseFloat(String(priceMin));
            }
            if (priceMax && !isNaN(parseFloat(String(priceMax)))) {
                where.priceMin.lte = parseFloat(String(priceMax));
            }
        }

        const [total, listings] = await Promise.all([
            prisma.listing.count({ where }),
            prisma.listing.findMany({
                where,
                skip,
                take,
                orderBy: { createdAt: 'desc' },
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
                    },
                    // Check if current user has unlocked
                    ...(currentUserId ? {
                        unlocks: {
                            where: { unlockedById: currentUserId },
                            select: { id: true }
                        }
                    } : {})
                }
            })
        ]);

        const sanitizedListings = listings.map(l => sanitizeListingForPublic(l, currentUserId));

        return res.status(200).json({
            success: true,
            total,
            page: Math.max(parseInt(String(page), 10) || 1, 1),
            totalPages: Math.ceil(total / take),
            count: sanitizedListings.length,
            listings: sanitizedListings
        });
    } catch (error: any) {
        console.error('Error fetching listings feed:', error);
        return res.status(500).json({ error: 'Internal server error fetching feed.' });
    }
}

/**
 * Get Single Listing Details by ID
 * GET /api/listings/:id
 */
export async function getListingById(req: AuthRequest, res: Response) {
    try {
        const { id } = req.params;
        const currentUserId = req.user?.id;

        if (!id) {
            return res.status(400).json({ error: 'Listing ID is required.' });
        }

        const listing = await prisma.listing.findUnique({
            where: { id },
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
                },
                ...(currentUserId ? {
                    unlocks: {
                        where: { unlockedById: currentUserId },
                        select: { id: true }
                    }
                } : {})
            }
        });

        if (!listing) {
            return res.status(404).json({ error: 'Listing not found.' });
        }

        // Increment views count asynchronously
        prisma.listing.update({
            where: { id },
            data: { viewsCount: { increment: 1 } }
        }).catch(() => {});

        const sanitized = sanitizeListingForPublic(listing, currentUserId);

        return res.status(200).json({
            success: true,
            listing: sanitized
        });
    } catch (error: any) {
        console.error('Error fetching listing details:', error);
        return res.status(500).json({ error: 'Internal server error fetching listing.' });
    }
}

/**
 * Get Broker's Own Listings with Performance Analytics
 * GET /api/listings/my-listings
 */
export async function getMyListings(req: AuthRequest, res: Response) {
    try {
        const brokerId = req.user?.id;
        if (!brokerId) {
            return res.status(401).json({ error: 'Unauthorized: Broker authentication required.' });
        }

        const { status, type } = req.query;
        const now = new Date();

        const where: any = { brokerId };
        if (status && String(status).toUpperCase() !== 'ALL') {
            where.status = String(status).toUpperCase();
        }
        if (type && VALID_TYPES.includes(String(type).toUpperCase())) {
            where.type = String(type).toUpperCase();
        }

        const listings = await prisma.listing.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            include: {
                _count: {
                    select: {
                        unlocks: true,
                        supplyMatches: true,
                        demandMatches: true
                    }
                }
            }
        });

        const enrichedListings = listings.map(listing => {
            const daysRemaining = Math.max(0, Math.ceil((listing.expiresAt.getTime() - now.getTime()) / 86400000));
            const isExpired = listing.expiresAt.getTime() < now.getTime() || listing.status === 'EXPIRED';
            const totalMatches = (listing._count.supplyMatches || 0) + (listing._count.demandMatches || 0);

            return {
                ...listing,
                daysRemaining,
                isExpired,
                unlocksCount: listing._count.unlocks,
                matchesCount: totalMatches
            };
        });

        return res.status(200).json({
            success: true,
            count: enrichedListings.length,
            listings: enrichedListings
        });
    } catch (error: any) {
        console.error('Error fetching broker listings:', error);
        return res.status(500).json({ error: 'Internal server error fetching your listings.' });
    }
}

/**
 * Update an Existing Listing (Ownership Protected)
 * PATCH /api/listings/:id
 */
export async function updateListing(req: AuthRequest, res: Response) {
    try {
        const { id } = req.params;
        const brokerId = req.user?.id;

        if (!id) {
            return res.status(400).json({ error: 'Listing ID is required.' });
        }

        const listing = await prisma.listing.findUnique({ where: { id } });
        if (!listing) {
            return res.status(404).json({ error: 'Listing not found.' });
        }

        if (listing.brokerId !== brokerId) {
            return res.status(403).json({ error: 'Forbidden: You can only edit your own listings.' });
        }

        const {
            title,
            description,
            priceMin,
            priceMax,
            commissionSplit,
            subcity,
            zone,
            bedrooms,
            bathrooms,
            areaSqM,
            images
        } = req.body;

        const updateData: any = {};
        if (title && typeof title === 'string' && title.trim().length >= 3) {
            updateData.title = title.trim();
        }
        if (description !== undefined) {
            updateData.description = description ? description.trim() : null;
        }
        if (priceMin !== undefined && !isNaN(parseFloat(priceMin))) {
            updateData.priceMin = parseFloat(priceMin);
        }
        if (priceMax !== undefined) {
            updateData.priceMax = (priceMax !== null && priceMax !== '') ? parseFloat(priceMax) : null;
        }
        if (commissionSplit && VALID_COMMISSION_SPLITS.includes(String(commissionSplit).toUpperCase())) {
            updateData.commissionSplit = String(commissionSplit).toUpperCase();
        }
        if (subcity) updateData.subcity = subcity.trim();
        if (zone !== undefined) updateData.zone = zone ? zone.trim() : null;
        if (bedrooms !== undefined) updateData.bedrooms = bedrooms ? parseInt(bedrooms, 10) : null;
        if (bathrooms !== undefined) updateData.bathrooms = bathrooms ? parseInt(bathrooms, 10) : null;
        if (areaSqM !== undefined) updateData.areaSqM = areaSqM ? parseFloat(areaSqM) : null;
        if (images && Array.isArray(images)) updateData.images = images;

        const updated = await prisma.listing.update({
            where: { id },
            data: updateData
        });

        return res.status(200).json({
            success: true,
            message: 'Listing updated successfully.',
            listing: updated
        });
    } catch (error: any) {
        console.error('Error updating listing:', error);
        return res.status(500).json({ error: 'Internal server error updating listing.' });
    }
}

/**
 * 1-Tap 14-Day Expiry Extension
 * POST /api/listings/:id/renew
 */
export async function renewListing(req: AuthRequest, res: Response) {
    try {
        const { id } = req.params;
        const brokerId = req.user?.id;

        if (!id) {
            return res.status(400).json({ error: 'Listing ID is required.' });
        }

        const listing = await prisma.listing.findUnique({ where: { id } });
        if (!listing) {
            return res.status(404).json({ error: 'Listing not found.' });
        }

        if (listing.brokerId !== brokerId) {
            return res.status(403).json({ error: 'Forbidden: You can only renew your own listings.' });
        }

        // Fetch duration days from SystemConfig (default 14)
        const config = await prisma.systemConfig.findUnique({ where: { id: 'default' } });
        const durationDays = config?.listingDurationDays ?? 14;

        const now = new Date();
        const baseDate = (listing.expiresAt.getTime() > now.getTime()) ? listing.expiresAt : now;
        const newExpiresAt = new Date(baseDate.getTime() + durationDays * 86400000);

        const renewed = await prisma.listing.update({
            where: { id },
            data: {
                status: 'ACTIVE',
                expiresAt: newExpiresAt
            }
        });

        return res.status(200).json({
            success: true,
            message: `Listing renewed successfully for +${durationDays} days.`,
            listing: renewed
        });
    } catch (error: any) {
        console.error('Error renewing listing:', error);
        return res.status(500).json({ error: 'Internal server error renewing listing.' });
    }
}

/**
 * Mark Deal as Closed / Sold / Unavailable
 * POST /api/listings/:id/close
 */
export async function closeListing(req: AuthRequest, res: Response) {
    try {
        const { id } = req.params;
        const brokerId = req.user?.id;

        if (!id) {
            return res.status(400).json({ error: 'Listing ID is required.' });
        }

        const listing = await prisma.listing.findUnique({ where: { id } });
        if (!listing) {
            return res.status(404).json({ error: 'Listing not found.' });
        }

        if (listing.brokerId !== brokerId) {
            return res.status(403).json({ error: 'Forbidden: You can only close your own listings.' });
        }

        const closed = await prisma.listing.update({
            where: { id },
            data: { status: 'CLOSED' }
        });

        return res.status(200).json({
            success: true,
            message: 'Listing marked as closed. It will no longer appear in public searches.',
            listing: closed
        });
    } catch (error: any) {
        console.error('Error closing listing:', error);
        return res.status(500).json({ error: 'Internal server error closing listing.' });
    }
}

/**
 * Delete Listing
 * DELETE /api/listings/:id
 */
export async function deleteListing(req: AuthRequest, res: Response) {
    try {
        const { id } = req.params;
        const brokerId = req.user?.id;
        const isAdmin = req.user?.role?.toUpperCase() === 'ADMIN';

        if (!id) {
            return res.status(400).json({ error: 'Listing ID is required.' });
        }

        const listing = await prisma.listing.findUnique({ where: { id } });
        if (!listing) {
            return res.status(404).json({ error: 'Listing not found.' });
        }

        if (listing.brokerId !== brokerId && !isAdmin) {
            return res.status(403).json({ error: 'Forbidden: You can only delete your own listings.' });
        }

        await prisma.listing.delete({ where: { id } });

        return res.status(200).json({
            success: true,
            message: 'Listing deleted successfully.'
        });
    } catch (error: any) {
        console.error('Error deleting listing:', error);
        return res.status(500).json({ error: 'Internal server error deleting listing.' });
    }
}
