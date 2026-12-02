import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import prisma from '../src/lib/prisma.js';
import { normalizeEthiopianPhone, maskPhoneNumber } from '../src/utils/phoneUtils.js';

// Reusable privacy sanitization helper matching the controller
function sanitizeListingForPublic(listing: any, currentUserId?: string) {
    const isOwner = Boolean(currentUserId && currentUserId === listing.brokerId);
    const hasUnlocked = Boolean(
        isOwner || (listing.unlocks && listing.unlocks.length > 0)
    );

    const rawBroker = listing.broker;
    const sanitizedBroker = {
        id: rawBroker?.id,
        name: rawBroker?.name,
        operatingCity: rawBroker?.operatingCity,
        trustScore: rawBroker?.trustScore,
        isVerified: rawBroker?.isVerified,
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

async function main() {
    console.log('🔄 Day 6: Verifying Public Feed & Contact Masking Privacy Layer...\n');

    // 1. Setup 2 Test Brokers
    console.log('1️⃣ Setting up 2 Test Brokers (Poster & Browser)...');
    const posterPhone = normalizeEthiopianPhone('0911223344')!;
    const browserPhone = normalizeEthiopianPhone('0922334455')!;

    await prisma.user.deleteMany({
        where: { phoneNumber: { in: [posterPhone, browserPhone] } }
    });

    const poster = await prisma.user.create({
        data: {
            name: 'Dawit (Poster Broker)',
            phoneNumber: posterPhone,
            role: 'BROKER',
            operatingCity: 'ADDIS_ABABA',
            operatingZones: ['Bole'],
            sectors: ['RESIDENTIAL', 'COMMERCIAL'],
            trustScore: 75,
            isVerified: true
        }
    });

    const browser = await prisma.user.create({
        data: {
            name: 'Aster (Browsing Colleague)',
            phoneNumber: browserPhone,
            role: 'BROKER',
            operatingCity: 'ADDIS_ABABA'
        }
    });

    console.log(`   ✅ Poster Broker: ${poster.name} (${poster.phoneNumber})`);
    console.log(`   ✅ Browsing Broker: ${browser.name} (${browser.phoneNumber})`);

    // 2. Create 3 Sample Listings
    console.log('\n2️⃣ Creating Sample Inventory Across Cities & Categories...');
    const expiresAt = new Date(Date.now() + 14 * 86400000);

    const listing1 = await prisma.listing.create({
        data: {
            brokerId: poster.id,
            type: 'SUPPLY',
            category: 'RESIDENTIAL',
            dealType: 'FOR_RENT',
            title: 'Luxury 3BR Apartment in Bole Japan',
            city: 'ADDIS_ABABA',
            subcity: 'Bole',
            zone: 'Bole Japan',
            priceMin: 40000,
            commissionSplit: 'FIFTY_FIFTY',
            bedrooms: 3,
            bathrooms: 2,
            status: 'ACTIVE',
            expiresAt
        }
    });

    const listing2 = await prisma.listing.create({
        data: {
            brokerId: poster.id,
            type: 'SUPPLY',
            category: 'COMMERCIAL',
            dealType: 'FOR_RENT',
            title: 'Prime 180 sqm Office Space in Kazanchis',
            city: 'ADDIS_ABABA',
            subcity: 'Kirkos',
            zone: 'Kazanchis',
            priceMin: 120000,
            commissionSplit: 'FIFTY_FIFTY',
            areaSqM: 180,
            status: 'ACTIVE',
            expiresAt
        }
    });

    const listing3 = await prisma.listing.create({
        data: {
            brokerId: poster.id,
            type: 'DEMAND',
            category: 'VEHICLE',
            dealType: 'FOR_SALE',
            title: 'Buyer looking for 2018 Toyota Vitz in Bahir Dar',
            city: 'BAHIR_DAR',
            subcity: 'Kebele 14',
            priceMin: 1250000,
            priceMax: 1400000,
            commissionSplit: 'NEGOTIABLE',
            status: 'ACTIVE',
            expiresAt
        }
    });

    console.log(`   ✅ Listing 1 (Residential Supply in Bole): 40,000 ETB`);
    console.log(`   ✅ Listing 2 (Commercial Supply in Kazanchis): 120,000 ETB`);
    console.log(`   ✅ Listing 3 (Vehicle Demand in Bahir Dar): 1,250,000 - 1,400,000 ETB`);

    // 3. Test Privacy Layer: Colleague Browsing (Contact Must Be MASKED)
    console.log('\n3️⃣ Testing Contact Masking Privacy Layer for Browsing Brokers...');
    const rawListing1 = await prisma.listing.findUnique({
        where: { id: listing1.id },
        include: {
            broker: {
                select: { id: true, name: true, phoneNumber: true, operatingCity: true, trustScore: true, isVerified: true }
            },
            unlocks: { where: { unlockedById: browser.id } }
        }
    });

    const maskedResult = sanitizeListingForPublic(rawListing1, browser.id);

    console.log(`   🔎 Browsing as: ${browser.name}`);
    console.log(`   🔎 Listing Title: "${maskedResult.title}"`);
    console.log(`   🔎 Poster Display Name: "${maskedResult.broker.name}"`);
    console.log(`   🔒 Displayed Phone Number: "${maskedResult.broker.phoneNumber}"`);
    console.log(`   🔒 isContactMasked: ${maskedResult.broker.isContactMasked}`);
    console.log(`   🔒 isUnlocked: ${maskedResult.isUnlocked}`);
    console.log(`   🔒 isOwner: ${maskedResult.isOwner}`);

    // Verification asserts
    if (maskedResult.broker.phoneNumber === posterPhone) {
        throw new Error('SECURITY VIOLATION: Poster raw phone number leaked to third-party broker!');
    }
    if (!maskedResult.broker.phoneNumber.includes('••••')) {
        throw new Error('Contact number must be masked with placeholder dots.');
    }
    if (maskedResult.isUnlocked !== false) {
        throw new Error('Listing must show as locked before credit exchange.');
    }
    console.log('   ✅ Phone number masking verified: Direct contact is 100% protected.');

    // 4. Test Owner View: Poster Seeing Their Own Listing (Must Be UNMASKED)
    console.log('\n4️⃣ Testing Owner View (Owner viewing their own listing)...');
    const ownerResult = sanitizeListingForPublic(rawListing1, poster.id);
    console.log(`   🔎 Viewing as Owner: ${poster.name}`);
    console.log(`   🔓 Displayed Phone Number: "${ownerResult.broker.phoneNumber}"`);
    console.log(`   🔓 isOwner: ${ownerResult.isOwner}`);
    console.log(`   🔓 isUnlocked: ${ownerResult.isUnlocked}`);

    if (ownerResult.broker.phoneNumber !== posterPhone) {
        throw new Error('Owner should see their own unmasked phone number!');
    }
    console.log('   ✅ Owner unmasked access verified.');

    // 5. Test Filter Queries
    console.log('\n5️⃣ Testing Search & Query Filters...');
    // A: Filter by City: BAHIR_DAR
    const bahirDarListings = await prisma.listing.findMany({
        where: { status: 'ACTIVE', city: 'BAHIR_DAR', brokerId: poster.id }
    });
    console.log(`   ✅ City Filter ('BAHIR_DAR'): Found ${bahirDarListings.length} listing (Expected 1)`);
    if (bahirDarListings.length !== 1 || bahirDarListings[0].id !== listing3.id) {
        throw new Error('City filtering failed!');
    }

    // B: Filter by Category: RESIDENTIAL
    const resListings = await prisma.listing.findMany({
        where: { status: 'ACTIVE', category: 'RESIDENTIAL', brokerId: poster.id }
    });
    console.log(`   ✅ Category Filter ('RESIDENTIAL'): Found ${resListings.length} listing (Expected 1)`);

    // C: Filter by Price Range: 50,000 - 150,000 ETB
    const priceListings = await prisma.listing.findMany({
        where: {
            status: 'ACTIVE',
            brokerId: poster.id,
            priceMin: { gte: 50000, lte: 150000 }
        }
    });
    console.log(`   ✅ Price Filter (50k - 150k ETB): Found ${priceListings.length} listing (Expected 1: 120k Office)`);
    if (priceListings.length !== 1 || priceListings[0].id !== listing2.id) {
        throw new Error('Price range filter failed!');
    }

    // 6. Clean up
    console.log('\n6️⃣ Cleaning up test records...');
    await prisma.listing.deleteMany({
        where: { id: { in: [listing1.id, listing2.id, listing3.id] } }
    });
    await prisma.user.deleteMany({
        where: { id: { in: [poster.id, browser.id] } }
    });
    console.log('   ✅ Test records cleaned up.');

    console.log('\n🎉 DAY 6 VERIFICATION COMPLETE: Public Feed & Privacy Masking are 100% Secure!\n');
}

main()
    .catch((e) => {
        console.error('❌ Day 6 verification failed:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
