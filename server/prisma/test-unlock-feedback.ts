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
    submitUnlockFeedback,
    UnlockError
} from '../src/services/unlockService.js';

async function main() {
    console.log('🔄 Day 11: Verifying Post-Call Feedback, Trust Scoring & 2-Hour Auto-Refund...\n');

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
    const dawitPhone = normalizeEthiopianPhone('0911112233')!;
    const asterPhone = normalizeEthiopianPhone('0922223344')!;
    const kassahunPhone = normalizeEthiopianPhone('0933334455')!;

    await cleanupTestUsers([dawitPhone, asterPhone, kassahunPhone]);

    const prevConfig = await prisma.systemConfig.findUnique({ where: { id: 'default' } });
    const prevMonetization = prevConfig?.isMonetizationActive ?? false;

    try {
        await prisma.systemConfig.upsert({
            where: { id: 'default' },
            update: { isMonetizationActive: false, unlockCostETB: 50.0 },
            create: {
                id: 'default',
                isMonetizationActive: false,
                unlockCostETB: 50.0,
                monthlySubCostETB: 400.0,
                freeTrialUnlocks: 5,
                listingDurationDays: 14
            }
        });

        // 1. Setup 3 Test Brokers
        console.log('1️⃣ Setting up Test Brokers (Dawit Trust=50, Aster, Kassahun Wallet=200 ETB)...');
        const dawit = await prisma.user.create({
            data: {
                name: 'Dawit (Poster Broker)',
                phoneNumber: dawitPhone,
                role: 'BROKER',
                operatingCity: 'ADDIS_ABABA',
                trustScore: 50,
                wallet: { create: { balance: 0, freeUnlocksRemaining: 5 } }
            }
        });

        const aster = await prisma.user.create({
            data: {
                name: 'Aster (Colleague 1)',
                phoneNumber: asterPhone,
                role: 'BROKER',
                operatingCity: 'ADDIS_ABABA',
                wallet: { create: { balance: 0, freeUnlocksRemaining: 5 } }
            }
        });

        const kassahun = await prisma.user.create({
            data: {
                name: 'Kassahun (Colleague 2)',
                phoneNumber: kassahunPhone,
                role: 'BROKER',
                operatingCity: 'ADDIS_ABABA',
                wallet: { create: { balance: 200, freeUnlocksRemaining: 0 } }
            }
        });

        const expiresAt = new Date(Date.now() + 14 * 86400000);
        const listing1 = await prisma.listing.create({
            data: {
                brokerId: dawit.id,
                type: 'SUPPLY',
                category: 'RESIDENTIAL',
                dealType: 'FOR_RENT',
                title: 'Verified 2BR Apartment in CMC',
                city: 'ADDIS_ABABA',
                subcity: 'Bole',
                priceMin: 32000,
                commissionSplit: 'FIFTY_FIFTY',
                status: 'ACTIVE',
                expiresAt
            }
        });

        const listing2 = await prisma.listing.create({
            data: {
                brokerId: dawit.id,
                type: 'SUPPLY',
                category: 'COMMERCIAL',
                dealType: 'FOR_RENT',
                title: 'Stale Shop Space in Piazza',
                city: 'ADDIS_ABABA',
                subcity: 'Arada',
                priceMin: 60000,
                commissionSplit: 'FIFTY_FIFTY',
                status: 'ACTIVE',
                expiresAt
            }
        });

        // 2. Aster unlocks Listing 1 (Free Mode) and submits VERIFIED_LEAD
        console.log('\n2️⃣ Testing VERIFIED_LEAD Feedback (+5 Trust Score)...');
        const unlock1Res = await unlockListingContact(aster.id, listing1.id);
        const fb1 = await submitUnlockFeedback(
            unlock1Res.unlock!.id,
            aster.id,
            'VERIFIED_LEAD',
            'Owner answered immediately, viewing scheduled!'
        );
        console.log(`   ✅ Feedback Recorded: ${fb1.unlock.feedbackRating}`);
        console.log(`   📈 Dawit Trust Score: 50 -> ${fb1.newTargetTrustScore} (Delta: +${fb1.trustScoreChange})`);
        if (fb1.trustScoreChange !== 5 || fb1.newTargetTrustScore !== 55) {
            throw new Error(`Expected trust score 55 (+5), got ${fb1.newTargetTrustScore}`);
        }

        // 3. Test Authorization & Duplicate Feedback Guards
        console.log('\n3️⃣ Testing Authorization & Duplicate Feedback Protection...');
        let blockedUnauthorized = false;
        try {
            await submitUnlockFeedback(unlock1Res.unlock!.id, kassahun.id, 'FAKE_OR_STALE');
        } catch (err: any) {
            if (err instanceof UnlockError && err.statusCode === 403) {
                blockedUnauthorized = true;
                console.log('   ✅ Unauthorized broker blocked from rating someone else\'s unlock (403 Forbidden).');
            } else {
                throw err;
            }
        }
        if (!blockedUnauthorized) throw new Error('Unauthorized rating should have been blocked!');

        let blockedDuplicate = false;
        try {
            await submitUnlockFeedback(unlock1Res.unlock!.id, aster.id, 'VERIFIED_LEAD');
        } catch (err: any) {
            if (err instanceof UnlockError && err.statusCode === 400) {
                blockedDuplicate = true;
                console.log('   ✅ Duplicate feedback blocked (400 Bad Request).');
            } else {
                throw err;
            }
        }
        if (!blockedDuplicate) throw new Error('Duplicate rating should have been blocked!');

        // 4. Test Paid Unlock + FAKE_OR_STALE within 2 hours -> Trust Penalty & Auto-Refund
        console.log('\n4️⃣ Testing Paid Unlock + FAKE_OR_STALE Feedback (-15 Trust & Auto-Refund)...');
        await prisma.systemConfig.update({
            where: { id: 'default' },
            data: { isMonetizationActive: true, unlockCostETB: 50.0 }
        });

        const unlock2Res = await unlockListingContact(kassahun.id, listing2.id);
        console.log(`   💳 Kassahun Paid Unlock: Cost=${unlock2Res.costETB} ETB | Source=${unlock2Res.paymentSource}`);
        if (unlock2Res.costETB !== 50 || unlock2Res.paymentSource !== 'WALLET_BALANCE') {
            throw new Error('Expected paid unlock of 50 ETB from WALLET_BALANCE.');
        }

        const walletAfterSpend = await prisma.wallet.findUnique({ where: { userId: kassahun.id } });
        console.log(`   💰 Kassahun Wallet Balance after Unlock: ${walletAfterSpend?.balance} ETB (Expected: 150 ETB)`);
        if (walletAfterSpend?.balance !== 150) {
            throw new Error(`Expected 150 ETB balance after unlock, got ${walletAfterSpend?.balance}`);
        }

        const fb2 = await submitUnlockFeedback(
            unlock2Res.unlock!.id,
            kassahun.id,
            'FAKE_OR_STALE',
            'Shop was already rented 2 weeks ago.'
        );
        console.log(`   ⚠️ Feedback Recorded: ${fb2.unlock.feedbackRating}`);
        console.log(`   📉 Dawit Trust Score: 55 -> ${fb2.newTargetTrustScore} (Delta: ${fb2.trustScoreChange})`);
        console.log(`   💸 Auto-Refund Issued: ${fb2.refundedAmountETB} ETB | isRefunded=${fb2.unlock.isRefunded}`);

        const walletAfterRefund = await prisma.wallet.findUnique({
            where: { userId: kassahun.id },
            include: { transactions: { orderBy: { createdAt: 'asc' } } }
        });
        console.log(`   💰 Kassahun Wallet Balance after Auto-Refund: ${walletAfterRefund?.balance} ETB (Expected: 200 ETB)`);
        console.log(`   🧾 Ledger Transactions: ${walletAfterRefund?.transactions.map(t => `${t.type} (${t.amount} ETB)`).join(', ')}`);

        if (fb2.trustScoreChange !== -15 || fb2.newTargetTrustScore !== 40) {
            throw new Error(`Expected Dawit trust score 40 (-15), got ${fb2.newTargetTrustScore}`);
        }
        if (fb2.refundedAmountETB !== 50 || !fb2.unlock.isRefunded) {
            throw new Error('Expected 50 ETB auto-refund!');
        }
        if (walletAfterRefund?.balance !== 200) {
            throw new Error(`Expected wallet balance restored to 200 ETB, got ${walletAfterRefund?.balance}`);
        }

        const warningNotifs = await prisma.notification.findMany({
            where: { userId: dawit.id, type: 'SYSTEM' }
        });
        console.log(`   🔔 Dawit received Lead Quality Warning notification: ${warningNotifs.length === 1}`);
        if (warningNotifs.length !== 1) throw new Error('Expected Lead Quality Warning notification for poster.');

        console.log('\n🎉 DAY 11 VERIFICATION COMPLETE: Post-Call Feedback, Trust Scoring & Auto-Refunds are 100% Operational!\n');
    } finally {
        console.log('5️⃣ Restoring config & cleaning up test records...');
        await prisma.systemConfig.update({
            where: { id: 'default' },
            data: { isMonetizationActive: prevMonetization }
        }).catch(() => {});
        await cleanupTestUsers([dawitPhone, asterPhone, kassahunPhone]);
        console.log('   ✅ Cleanup complete.');
    }
}

main()
    .catch((e) => {
        console.error('❌ Day 11 verification failed:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
