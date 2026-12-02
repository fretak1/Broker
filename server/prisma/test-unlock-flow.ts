import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import prisma from '../src/lib/prisma.js';
import { normalizeEthiopianPhone } from '../src/utils/phoneUtils.js';
import {
    unlockListingContact,
    getBrokerUnlockHistory,
    UnlockError
} from '../src/services/unlockService.js';

async function main() {
    console.log('🔄 Day 10: Verifying Contact Unlock Flow ("ስልክ ቁጥር አግኝ")...\n');

    for (let attempt = 1; attempt <= 4; attempt++) {
        try {
            await runTest();
            return;
        } catch (err: any) {
            if (attempt < 4 && !(err instanceof UnlockError)) {
                console.log(`⚠️ Network / Database connection attempt ${attempt} failed. Retrying in 2 seconds (Attempt ${attempt + 1}/4)...`);
                await new Promise(r => setTimeout(r, 2000));
            } else {
                throw err;
            }
        }
    }
}

async function cleanupTestUsers(phones: string[]) {
    const existingUsers = await prisma.user.findMany({
        where: { phoneNumber: { in: phones } },
        select: { id: true }
    });
    if (existingUsers.length > 0) {
        const ids = existingUsers.map(u => u.id);
        await prisma.notification.deleteMany({ where: { userId: { in: ids } } });
        await prisma.contactUnlock.deleteMany({
            where: { OR: [{ unlockedById: { in: ids } }, { targetBrokerId: { in: ids } }] }
        });
        await prisma.listing.deleteMany({ where: { brokerId: { in: ids } } });
        await prisma.walletTransaction.deleteMany({ where: { wallet: { userId: { in: ids } } } });
        await prisma.wallet.deleteMany({ where: { userId: { in: ids } } });
        await prisma.user.deleteMany({ where: { id: { in: ids } } });
    }
}

async function runTest() {
    const dawitPhone = normalizeEthiopianPhone('0911334455')!;
    const asterPhone = normalizeEthiopianPhone('0922445566')!;
    const thirdPhone = normalizeEthiopianPhone('0933556677')!;

    await cleanupTestUsers([dawitPhone, asterPhone, thirdPhone]);

    // Ensure SystemConfig exists in Free Launch Mode for Day 10
    await prisma.systemConfig.upsert({
        where: { id: 'default' },
        update: { isMonetizationActive: false },
        create: {
            id: 'default',
            isMonetizationActive: false,
            unlockCostETB: 50.0,
            monthlySubCostETB: 400.0,
            freeTrialUnlocks: 5,
            listingDurationDays: 14
        }
    });

    // 1. Setup Brokers
    console.log('1️⃣ Setting up Test Brokers (Dawit = Poster, Aster = Colleague, Bereket = Late Browser)...');
    const dawit = await prisma.user.create({
        data: {
            name: 'Dawit (Supply Broker)',
            phoneNumber: dawitPhone,
            telegramUsername: 'dawit_addis',
            role: 'BROKER',
            operatingCity: 'ADDIS_ABABA',
            trustScore: 80,
            isVerified: true,
            wallet: { create: { balance: 0, freeUnlocksRemaining: 5 } }
        }
    });

    const aster = await prisma.user.create({
        data: {
            name: 'Aster (Demand Broker)',
            phoneNumber: asterPhone,
            role: 'BROKER',
            operatingCity: 'ADDIS_ABABA',
            trustScore: 65,
            wallet: { create: { balance: 0, freeUnlocksRemaining: 5 } }
        }
    });

    const bereket = await prisma.user.create({
        data: {
            name: 'Bereket (Colleague)',
            phoneNumber: thirdPhone,
            role: 'BROKER',
            operatingCity: 'ADDIS_ABABA',
            wallet: { create: { balance: 0, freeUnlocksRemaining: 5 } }
        }
    });

    // 2. Dawit Posts an Active Supply Listing
    console.log('\n2️⃣ Dawit posts an Active Listing...');
    const listing = await prisma.listing.create({
        data: {
            brokerId: dawit.id,
            type: 'SUPPLY',
            category: 'RESIDENTIAL',
            dealType: 'FOR_RENT',
            title: '3-Bedroom Apartment in Bole Rwanda',
            city: 'ADDIS_ABABA',
            subcity: 'Bole',
            zone: 'Bole Rwanda',
            priceMin: 55000,
            commissionSplit: 'FIFTY_FIFTY',
            status: 'ACTIVE',
            expiresAt: new Date(Date.now() + 14 * 86400000)
        }
    });
    console.log(`   ✅ Listing Created: "${listing.title}" | Unlocks Count: ${listing.unlocksCount}`);

    // 3. Aster Unlocks Dawit's Contact (Free Launch Mode)
    console.log('\n3️⃣ Aster clicks "Unlock Contact" (Free Launch Mode)...');
    const unlockResult = await unlockListingContact(aster.id, listing.id);

    console.log(`   🔓 Payment Source: ${unlockResult.paymentSource}`);
    console.log(`   💰 Cost Charged: ${unlockResult.costETB} ETB`);
    console.log(`   📞 Unmasked Name: ${unlockResult.contact.name}`);
    console.log(`   📞 Unmasked Phone: ${unlockResult.contact.phoneNumber}`);
    console.log(`   📱 Telegram Handle: @${unlockResult.contact.telegramUsername}`);

    if (unlockResult.alreadyUnlocked !== false) throw new Error('Expected alreadyUnlocked to be false on first unlock.');
    if (unlockResult.costETB !== 0 || unlockResult.paymentSource !== 'FREE_LAUNCH_MODE') {
        throw new Error('Expected FREE_LAUNCH_MODE with 0 ETB cost.');
    }
    if (unlockResult.contact.phoneNumber !== dawitPhone) {
        throw new Error(`Expected unmasked phone ${dawitPhone}, got ${unlockResult.contact.phoneNumber}`);
    }

    const updatedListing = await prisma.listing.findUnique({ where: { id: listing.id } });
    const asterWallet = await prisma.wallet.findUnique({ where: { userId: aster.id } });
    const dawitNotifs = await prisma.notification.findMany({ where: { userId: dawit.id, type: 'CONTACT_UNLOCKED' } });

    console.log(`   📊 Listing unlocksCount: ${updatedListing?.unlocksCount} (Expected: 1)`);
    console.log(`   💳 Aster free trial unlocks preserved during Free Launch: ${asterWallet?.freeUnlocksRemaining} (Expected: 5)`);
    console.log(`   🔔 Dawit received CONTACT_UNLOCKED notification: ${dawitNotifs.length === 1}`);

    if (updatedListing?.unlocksCount !== 1) throw new Error('Listing unlocksCount did not increment to 1.');
    if (asterWallet?.freeUnlocksRemaining !== 5) throw new Error('Free trial unlocks should not be consumed while Free Launch Mode is active.');
    if (dawitNotifs.length !== 1) throw new Error('Poster should receive CONTACT_UNLOCKED notification.');

    // 4. Test Idempotency (Second Tap Must Not Duplicate or Double-Charge)
    console.log('\n4️⃣ Testing Idempotency (Aster taps Unlock a 2nd time)...');
    const secondTap = await unlockListingContact(aster.id, listing.id);
    console.log(`   ✅ alreadyUnlocked: ${secondTap.alreadyUnlocked} | paymentSource: ${secondTap.paymentSource}`);
    if (!secondTap.alreadyUnlocked || secondTap.paymentSource !== 'ALREADY_UNLOCKED') {
        throw new Error('Second unlock tap should be idempotent!');
    }

    // 5. Test Owner Bypass
    console.log('\n5️⃣ Testing Owner Bypass (Dawit unlocks his own listing)...');
    const ownerTap = await unlockListingContact(dawit.id, listing.id);
    console.log(`   ✅ isOwner: ${ownerTap.isOwner} | paymentSource: ${ownerTap.paymentSource}`);
    if (!ownerTap.isOwner || ownerTap.paymentSource !== 'OWNER') {
        throw new Error('Owner bypass failed.');
    }

    // 6. Test Unlock History ("My Call History")
    console.log('\n6️⃣ Testing Broker Call History (GET /api/unlocks/history)...');
    const history = await getBrokerUnlockHistory(aster.id);
    console.log(`   📜 History Count for Aster: ${history.length} (Expected: 1)`);
    console.log(`   📜 Unlocked Listing: "${history[0].listing.title}" -> ${history[0].contact.phoneNumber}`);
    if (history.length !== 1 || history[0].contact.phoneNumber !== dawitPhone) {
        throw new Error('Unlock history did not record properly!');
    }

    // 7. Test Closed Listing Rule
    console.log('\n7️⃣ Testing Closed Listing Unlock Protection...');
    await prisma.listing.update({ where: { id: listing.id }, data: { status: 'CLOSED' } });

    let closedBlocked = false;
    try {
        await unlockListingContact(bereket.id, listing.id);
    } catch (err: any) {
        if (err instanceof UnlockError && err.statusCode === 400) {
            closedBlocked = true;
            console.log(`   ✅ Bereket blocked from unlocking CLOSED listing: "${err.message}"`);
        } else {
            throw err;
        }
    }
    if (!closedBlocked) throw new Error('Should not allow new unlocks on CLOSED listings!');

    // Verify Aster can STILL see her existing unlocked contact even after closing
    const asterAfterClose = await unlockListingContact(aster.id, listing.id);
    if (asterAfterClose.contact.phoneNumber !== dawitPhone) {
        throw new Error('Previously unlocked contact should remain accessible in history even after listing closes.');
    }
    console.log('   ✅ Aster retains access to previously unlocked contact after listing closes.');

    // 8. Clean up
    console.log('\n8️⃣ Cleaning up test records...');
    await cleanupTestUsers([dawitPhone, asterPhone, thirdPhone]);
    console.log('   ✅ Test records cleaned up.');

    console.log('\n🎉 DAY 10 VERIFICATION COMPLETE: Contact Unlock Flow & Privacy Exchange are 100% Operational!\n');
}

main()
    .catch((e) => {
        console.error('❌ Day 10 verification failed:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
