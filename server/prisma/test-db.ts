import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import prisma from '../src/lib/prisma.js';

async function main() {
    console.log('🔄 Day 2: Verifying Neon Database Connection and B2B Tables...\n');

    // 1. Verify or Initialize System Configuration
    console.log('1️⃣ Checking System Configuration...');
    const config = await prisma.systemConfig.upsert({
        where: { id: 'default' },
        update: {},
        create: {
            id: 'default',
            isMonetizationActive: false, // Free launch mode
            unlockCostETB: 50.0,
            monthlySubCostETB: 400.0,
            freeTrialUnlocks: 5,
            listingDurationDays: 14
        }
    });
    console.log(`   ✅ SystemConfig Active. Monetization Mode: ${config.isMonetizationActive ? 'PAID' : 'FREE LAUNCH'}`);

    // 2. Create / Upsert a Test Broker
    console.log('\n2️⃣ Creating Test Broker Profile...');
    const brokerPhone = '+251911000001';
    const broker = await prisma.user.upsert({
        where: { phoneNumber: brokerPhone },
        update: {},
        create: {
            phoneNumber: brokerPhone,
            name: 'Abebe (Test Broker)',
            email: 'abebe.broker@example.com',
            role: 'BROKER',
            operatingCity: 'ADDIS_ABABA',
            operatingZones: ['Bole', 'Kazanchis'],
            sectors: ['RESIDENTIAL'],
            trustScore: 50,
            wallet: {
                create: {
                    balance: 0,
                    freeUnlocksRemaining: 5
                }
            }
        },
        include: { wallet: true }
    });
    console.log(`   ✅ Broker created: ${broker.name} (${broker.phoneNumber})`);
    console.log(`   ✅ City: ${broker.operatingCity}, Wallet Free Unlocks: ${broker.wallet?.freeUnlocksRemaining}`);

    // 3. Create a Test B2B Supply Listing ('አለኝ')
    console.log('\n3️⃣ Creating Sample B2B Supply Listing ("አለኝ")...');
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 14);

    const listing = await prisma.listing.create({
        data: {
            brokerId: broker.id,
            type: 'SUPPLY',
            category: 'RESIDENTIAL',
            dealType: 'FOR_RENT',
            title: 'Modern 3-Bedroom Apartment in Bole Brass',
            description: 'Fully furnished, high floor with generator and security.',
            city: 'ADDIS_ABABA',
            subcity: 'Bole',
            zone: 'Bole Brass',
            priceMin: 45000,
            commissionSplit: 'FIFTY_FIFTY',
            bedrooms: 3,
            bathrooms: 2,
            areaSqM: 140,
            expiresAt
        }
    });
    console.log(`   ✅ Listing Created: "${listing.title}"`);
    console.log(`   ✅ Type: ${listing.type} | Deal: ${listing.dealType} | Price: ${listing.priceMin} ETB | Split: ${listing.commissionSplit}`);
    console.log(`   ✅ Auto-expires on: ${listing.expiresAt.toDateString()}`);

    // 4. Clean up test listing
    console.log('\n4️⃣ Cleaning up test listing...');
    await prisma.listing.delete({ where: { id: listing.id } });
    console.log('   ✅ Test listing cleaned up successfully.');

    console.log('\n🎉 DAY 2 VERIFICATION COMPLETE: Neon Database is 100% ready with the new B2B Broker Schema!\n');
}

main()
    .catch((e) => {
        console.error('❌ Database verification failed:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
