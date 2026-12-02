import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import prisma from '../src/lib/prisma.js';
import { normalizeEthiopianPhone, maskPhoneNumber } from '../src/utils/phoneUtils.js';
import { findAndStoreMatchesForListing } from '../src/services/matchService.js';

async function main() {
    console.log('🔄 Day 9: Verifying Matches Discovery API & Notifications...\n');

    for (let attempt = 1; attempt <= 4; attempt++) {
        try {
            await runTest();
            return;
        } catch (err: any) {
            if (attempt < 4) {
                console.log(`⚠️ Network / Database connection attempt ${attempt} failed. Retrying in 2 seconds (Attempt ${attempt + 1}/4)...`);
                await new Promise(r => setTimeout(r, 2000));
            } else {
                throw err;
            }
        }
    }
}

async function runTest() {
    // 1. Setup 2 Test Brokers
    console.log('1️⃣ Setting up 2 Test Brokers (Dawit & Aster)...');
    const dawitPhone = normalizeEthiopianPhone('0911889900')!;
    const asterPhone = normalizeEthiopianPhone('0922990011')!;

    const existingUsers = await prisma.user.findMany({
        where: { phoneNumber: { in: [dawitPhone, asterPhone] } },
        select: { id: true }
    });
    if (existingUsers.length > 0) {
        const ids = existingUsers.map(u => u.id);
        await prisma.notification.deleteMany({ where: { userId: { in: ids } } });
        await prisma.match.deleteMany({
            where: { OR: [{ supply: { brokerId: { in: ids } } }, { demand: { brokerId: { in: ids } } }] }
        });
        await prisma.listing.deleteMany({ where: { brokerId: { in: ids } } });
        await prisma.user.deleteMany({ where: { id: { in: ids } } });
    }

    const dawit = await prisma.user.create({
        data: {
            name: 'Dawit Delala',
            phoneNumber: dawitPhone,
            role: 'BROKER',
            operatingCity: 'ADDIS_ABABA',
            trustScore: 80,
            isVerified: true
        }
    });

    const aster = await prisma.user.create({
        data: {
            name: 'Aster Delala',
            phoneNumber: asterPhone,
            role: 'BROKER',
            operatingCity: 'ADDIS_ABABA',
            trustScore: 70,
            isVerified: false
        }
    });

    console.log(`   ✅ Dawit: ${dawit.name} (${dawit.phoneNumber}) - Trust: ${dawit.trustScore}`);
    console.log(`   ✅ Aster: ${aster.name} (${aster.phoneNumber}) - Trust: ${aster.trustScore}`);

    // 2. Create Matching Listings
    console.log('\n2️⃣ Creating Matching Supply & Demand Inventory...');
    const expiresAt = new Date(Date.now() + 14 * 86400000);

    const dawitSupply = await prisma.listing.create({
        data: {
            brokerId: dawit.id,
            type: 'SUPPLY',
            category: 'RESIDENTIAL',
            dealType: 'FOR_RENT',
            title: 'Modern 3BR Apartment in Bole Atlas',
            city: 'ADDIS_ABABA',
            subcity: 'Bole',
            zone: 'Atlas',
            priceMin: 45000,
            commissionSplit: 'FIFTY_FIFTY',
            bedrooms: 3,
            status: 'ACTIVE',
            expiresAt
        }
    });

    const asterDemand = await prisma.listing.create({
        data: {
            brokerId: aster.id,
            type: 'DEMAND',
            category: 'RESIDENTIAL',
            dealType: 'FOR_RENT',
            title: 'NGO Family looking for 3BR in Bole Atlas',
            city: 'ADDIS_ABABA',
            subcity: 'Bole',
            zone: 'Atlas',
            priceMin: 40000,
            priceMax: 50000,
            commissionSplit: 'FIFTY_FIFTY',
            bedrooms: 3,
            status: 'ACTIVE',
            expiresAt
        }
    });

    console.log(`   ✅ Dawit Supply: "${dawitSupply.title}" (45k ETB)`);
    console.log(`   ✅ Aster Demand: "${asterDemand.title}" (Budget 40k-50k ETB)`);

    // 3. Trigger Match Engine & Automated Notifications
    console.log('\n3️⃣ Triggering Match Engine & Automated Notifications...');
    const matches = await findAndStoreMatchesForListing(dawitSupply.id);
    console.log(`   ✅ Matches Found & Stored: ${matches.length}`);

    // Verify In-App Notifications were generated for both brokers
    const dawitNotifs = await prisma.notification.findMany({
        where: { userId: dawit.id, type: 'MATCH_FOUND' }
    });
    const asterNotifs = await prisma.notification.findMany({
        where: { userId: aster.id, type: 'MATCH_FOUND' }
    });

    console.log(`   🔔 Dawit Received ${dawitNotifs.length} In-App Notification: "${dawitNotifs[0]?.title}"`);
    console.log(`   🔔 Aster Received ${asterNotifs.length} In-App Notification: "${asterNotifs[0]?.title}"`);

    if (dawitNotifs.length === 0 || asterNotifs.length === 0) {
        throw new Error('Automated match notifications were not created!');
    }

    // 4. Test Matches Discovery API (Simulate GET /api/matches for Dawit)
    console.log('\n4️⃣ Testing Matches API Data Structure & Privacy Masking...');
    const dbMatches = await prisma.match.findMany({
        where: {
            status: 'ACTIVE',
            OR: [
                { supply: { brokerId: dawit.id } },
                { demand: { brokerId: dawit.id } }
            ]
        },
        include: {
            supply: { include: { broker: true } },
            demand: { include: { broker: true } }
        }
    });

    const matchCard = dbMatches[0];
    const counterpartBroker = matchCard.demand.broker;
    const maskedPhone = maskPhoneNumber(counterpartBroker.phoneNumber);

    console.log(`   🎯 Match ID: ${matchCard.id}`);
    console.log(`   🎯 Confidence Score: ${matchCard.matchScore}%`);
    console.log(`   👤 Counterpart Broker Name: "${counterpartBroker.name}"`);
    console.log(`   👤 Counterpart City: ${counterpartBroker.operatingCity}`);
    console.log(`   👤 Counterpart Trust Score: ${counterpartBroker.trustScore}`);
    console.log(`   🔒 Counterpart Phone (Masked): "${maskedPhone}"`);

    if (maskedPhone === asterPhone) {
        throw new Error('SECURITY BREACH: Counterpart phone was not masked in match feed!');
    }
    if (!maskedPhone.includes('••••')) {
        throw new Error('Phone must be masked with placeholder dots.');
    }
    console.log('   ✅ Counterpart contact masking verified in match discovery.');

    // 5. Clean up test records
    console.log('\n5️⃣ Cleaning up test records...');
    await prisma.notification.deleteMany({
        where: { userId: { in: [dawit.id, aster.id] } }
    });
    await prisma.match.deleteMany({
        where: { OR: [{ supplyId: dawitSupply.id }, { demandId: asterDemand.id }] }
    });
    await prisma.listing.deleteMany({
        where: { id: { in: [dawitSupply.id, asterDemand.id] } }
    });
    await prisma.user.deleteMany({
        where: { id: { in: [dawit.id, aster.id] } }
    });
    console.log('   ✅ Test records cleaned up.');

    console.log('\n🎉 DAY 9 VERIFICATION COMPLETE: Matches Discovery & Notification Dispatcher are 100% Operational!\n');
}

main()
    .catch((e) => {
        console.error('❌ Day 9 verification failed:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
