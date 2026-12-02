import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import prisma from '../src/lib/prisma.js';
import { normalizeEthiopianPhone } from '../src/utils/phoneUtils.js';
import { calculateMatchScore, findAndStoreMatchesForListing } from '../src/services/matchService.js';

async function main() {
    console.log('🔄 Day 8: Verifying Algorithmic Matchmaking Engine (0 - 100%)...\n');

    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            await runTest();
            return;
        } catch (err: any) {
            const isTransient = err?.code === 'ECONNRESET' || err?.code === 'ENOTFOUND' || String(err).includes('socket hang up');
            if (isTransient && attempt < 3) {
                console.log(`⚠️ Neon database cold-start / wake-up in progress. Retrying in 2 seconds (Attempt ${attempt + 1}/3)...`);
                await new Promise(r => setTimeout(r, 2000));
            } else {
                throw err;
            }
        }
    }
}

async function runTest() {
    // 1. Setup 2 Test Brokers
    console.log('1️⃣ Setting up 2 Test Brokers in Addis Ababa...');
    const dawitPhone = normalizeEthiopianPhone('0911556677')!;
    const asterPhone = normalizeEthiopianPhone('0922667788')!;

    await prisma.user.deleteMany({
        where: { phoneNumber: { in: [dawitPhone, asterPhone] } }
    });

    const dawit = await prisma.user.create({
        data: {
            name: 'Dawit Delala (Supply Broker)',
            phoneNumber: dawitPhone,
            role: 'BROKER',
            operatingCity: 'ADDIS_ABABA',
            operatingZones: ['Bole']
        }
    });

    const aster = await prisma.user.create({
        data: {
            name: 'Aster Delala (Demand Broker)',
            phoneNumber: asterPhone,
            role: 'BROKER',
            operatingCity: 'ADDIS_ABABA',
            operatingZones: ['Bole']
        }
    });

    console.log(`   ✅ Supply Broker: ${dawit.name} (${dawit.phoneNumber})`);
    console.log(`   ✅ Demand Broker: ${aster.name} (${aster.phoneNumber})`);

    // 2. Create Listings
    console.log('\n2️⃣ Creating Sample Supply & Demand Listings...');
    const expiresAt = new Date(Date.now() + 14 * 86400000);

    // Dawit has 3BR apartment in Bole Atlas for 45,000 ETB
    const dawitApartment = await prisma.listing.create({
        data: {
            brokerId: dawit.id,
            type: 'SUPPLY',
            category: 'RESIDENTIAL',
            dealType: 'FOR_RENT',
            title: 'Modern 3BR Furnished Apartment in Bole Atlas',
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

    // Aster has NGO buyer looking for 3BR in Bole Atlas, budget 40k-50k ETB
    const asterDemandMatch = await prisma.listing.create({
        data: {
            brokerId: aster.id,
            type: 'DEMAND',
            category: 'RESIDENTIAL',
            dealType: 'FOR_RENT',
            title: 'NGO Client searching for 3BR in Bole Atlas area',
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

    // Aster also has an incompatible demand: Commercial Office in Bahir Dar for 120,000 ETB
    const asterDemandNoMatch = await prisma.listing.create({
        data: {
            brokerId: aster.id,
            type: 'DEMAND',
            category: 'COMMERCIAL',
            dealType: 'FOR_RENT',
            title: 'Looking for Office space in Bahir Dar',
            city: 'BAHIR_DAR',
            subcity: 'Kebele 14',
            priceMin: 100000,
            priceMax: 130000,
            commissionSplit: 'FIFTY_FIFTY',
            status: 'ACTIVE',
            expiresAt
        }
    });

    console.log(`   ✅ Dawit Supply: "3BR in Bole Atlas" (45,000 ETB)`);
    console.log(`   ✅ Aster Demand 1 (Compatible): "3BR in Bole Atlas" (Budget 40k-50k ETB)`);
    console.log(`   ✅ Aster Demand 2 (Incompatible): "Office in Bahir Dar" (Different city & category)`);

    // 3. Test Pure Algorithm Calculation
    console.log('\n3️⃣ Testing Match Scoring Algorithm Directly...');
    const scoreCompatible = calculateMatchScore(dawitApartment as any, asterDemandMatch as any);
    console.log(`   🎯 Compatible Deal Match Score: ${scoreCompatible}% (Expected: 100%)`);
    if (scoreCompatible < 85) {
        throw new Error(`Match scoring failed! Expected >= 85%, got ${scoreCompatible}%`);
    }

    const scoreIncompatible = calculateMatchScore(dawitApartment as any, asterDemandNoMatch as any);
    console.log(`   🎯 Incompatible Deal Match Score: ${scoreIncompatible}% (Expected: 0%)`);
    if (scoreIncompatible !== 0) {
        throw new Error(`Gatekeeper filter failed! Expected 0%, got ${scoreIncompatible}%`);
    }

    // 4. Test Automated Match Scanning & Database Persistence
    console.log('\n4️⃣ Testing Background Match Scan & Database Persistence...');
    const storedMatches = await findAndStoreMatchesForListing(dawitApartment.id);
    console.log(`   ✅ Match Engine scanned database and found ${storedMatches.length} high-confidence match(es).`);

    const dbMatch = await prisma.match.findUnique({
        where: {
            supplyId_demandId: {
                supplyId: dawitApartment.id,
                demandId: asterDemandMatch.id
            }
        }
    });

    if (!dbMatch) {
        throw new Error('Database Match record was not created!');
    }
    console.log(`   ✅ Database Match Record Verified: ID ${dbMatch.id}`);
    console.log(`   ✅ Supply ID: ${dbMatch.supplyId}`);
    console.log(`   ✅ Demand ID: ${dbMatch.demandId}`);
    console.log(`   ✅ Confidence Score: ${dbMatch.matchScore}%`);
    console.log(`   ✅ Status: ${dbMatch.status}`);

    // 5. Clean up test records
    console.log('\n5️⃣ Cleaning up test records...');
    await prisma.match.deleteMany({
        where: { OR: [{ supplyId: dawitApartment.id }, { demandId: asterDemandMatch.id }] }
    });
    await prisma.listing.deleteMany({
        where: { id: { in: [dawitApartment.id, asterDemandMatch.id, asterDemandNoMatch.id] } }
    });
    await prisma.user.deleteMany({
        where: { id: { in: [dawit.id, aster.id] } }
    });
    console.log('   ✅ Test records cleaned up.');

    console.log('\n🎉 DAY 8 VERIFICATION COMPLETE: Algorithmic Matchmaking Engine is 100% Operational!\n');
}

main()
    .catch((e) => {
        console.error('❌ Day 8 verification failed:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
