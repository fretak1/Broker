import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import prisma from '../src/lib/prisma.js';
import { normalizeEthiopianPhone } from '../src/utils/phoneUtils.js';
import {
    getSystemMonetizationConfig,
    updateSystemMonetizationConfig,
    getBrokerWalletSummary,
    activateVipMonthlyPass,
    adminAdjustWallet,
    WalletError
} from '../src/services/walletService.js';
import { unlockListingContact } from '../src/services/unlockService.js';

async function main() {
    console.log('🔄 Day 12: Verifying Wallet Ledger, VIP Subscriptions & Monetization Switch...\n');

    for (let attempt = 1; attempt <= 4; attempt++) {
        try {
            await runTest();
            return;
        } catch (err: any) {
            if (attempt < 4 && !(err instanceof WalletError)) {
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
        await prisma.subscription.deleteMany({ where: { userId: { in: ids } } });
        await prisma.listing.deleteMany({ where: { brokerId: { in: ids } } });
        await prisma.walletTransaction.deleteMany({ where: { wallet: { userId: { in: ids } } } });
        await prisma.wallet.deleteMany({ where: { userId: { in: ids } } });
        await prisma.user.deleteMany({ where: { id: { in: ids } } });
    }
}

async function runTest() {
    const dawitPhone = normalizeEthiopianPhone('0911445566')!;
    const asterPhone = normalizeEthiopianPhone('0922556677')!;

    await cleanupTestUsers([dawitPhone, asterPhone]);

    const prevConfig = await getSystemMonetizationConfig();

    try {
        // 1. Setup 2 Brokers
        console.log('1️⃣ Setting up Brokers (Dawit = Poster, Aster = VIP Buyer)...');
        const dawit = await prisma.user.create({
            data: {
                name: 'Dawit (Supply Broker)',
                phoneNumber: dawitPhone,
                role: 'BROKER',
                operatingCity: 'ADDIS_ABABA',
                wallet: { create: { balance: 0, freeUnlocksRemaining: 5 } }
            }
        });

        const aster = await prisma.user.create({
            data: {
                name: 'Aster (VIP Broker)',
                phoneNumber: asterPhone,
                role: 'BROKER',
                operatingCity: 'ADDIS_ABABA',
                wallet: { create: { balance: 0, freeUnlocksRemaining: 0 } }
            }
        });

        const listing = await prisma.listing.create({
            data: {
                brokerId: dawit.id,
                type: 'SUPPLY',
                category: 'RESIDENTIAL',
                dealType: 'FOR_SALE',
                title: 'G+2 Villa in CMC Michael',
                city: 'ADDIS_ABABA',
                subcity: 'Yeka',
                zone: 'CMC',
                priceMin: 28000000,
                commissionSplit: 'FIFTY_FIFTY',
                status: 'ACTIVE',
                expiresAt: new Date(Date.now() + 14 * 86400000)
            }
        });

        // 2. Test Admin Monetization Switch (Enable Paid Mode)
        console.log('\n2️⃣ Testing Admin Monetization Switch (Free Launch -> Paid Mode)...');
        const paidSettings = await updateSystemMonetizationConfig({
            isMonetizationActive: true,
            unlockCostETB: 50,
            monthlySubCostETB: 400
        });
        console.log(`   ⚙️ Monetization Active: ${paidSettings.isMonetizationActive}`);
        console.log(`   ⚙️ Unlock Cost: ${paidSettings.unlockCostETB} ETB | Monthly VIP Cost: ${paidSettings.monthlySubCostETB} ETB`);
        if (!paidSettings.isMonetizationActive || paidSettings.monthlySubCostETB !== 400) {
            throw new Error('Failed to update SystemConfig monetization settings.');
        }

        // 3. Test Admin Wallet Adjustment + Wallet Summary
        console.log('\n3️⃣ Crediting Aster Wallet (+500 ETB) & Checking Wallet Ledger...');
        await adminAdjustWallet(aster.id, 500, 'Promo launch deposit');
        const walletBefore = await getBrokerWalletSummary(aster.id);
        console.log(`   💰 Wallet Balance: ${walletBefore.balanceETB} ETB | Active VIP: ${walletBefore.activeSubscription ? 'Yes' : 'No'}`);
        if (walletBefore.balanceETB !== 500 || walletBefore.activeSubscription !== null) {
            throw new Error('Expected 500 ETB balance and no active subscription yet.');
        }

        // 4. Test VIP Monthly Pass Purchase
        console.log('\n4️⃣ Activating 30-Day VIP Monthly Pass (400 ETB)...');
        const vipRes = await activateVipMonthlyPass(aster.id);
        console.log(`   ⭐ Subscribed! Plan: ${vipRes.subscription.plan} | Charged: ${vipRes.chargedETB} ETB`);
        console.log(`   💰 Remaining Wallet Balance: ${vipRes.newBalanceETB} ETB (Expected: 100 ETB)`);
        if (vipRes.chargedETB !== 400 || vipRes.newBalanceETB !== 100) {
            throw new Error('VIP subscription charge mismatch.');
        }

        const walletAfterVip = await getBrokerWalletSummary(aster.id);
        console.log(`   📅 VIP Days Remaining: ${walletAfterVip.activeSubscription?.daysRemaining} days`);
        console.log(`   🧾 Ledger Entries: ${walletAfterVip.transactions.map(t => `${t.type} (${t.amount} ETB)`).join(', ')}`);
        if (!walletAfterVip.activeSubscription || walletAfterVip.transactions.length !== 2) {
            throw new Error('Expected active VIP subscription and 2 ledger entries.');
        }

        // 5. Prevent Duplicate VIP Subscription Purchase
        console.log('\n5️⃣ Verifying Duplicate VIP Pass Prevention...');
        let duplicateBlocked = false;
        try {
            await activateVipMonthlyPass(aster.id);
        } catch (err: any) {
            if (err instanceof WalletError && err.statusCode === 400) {
                duplicateBlocked = true;
                console.log(`   ✅ Duplicate subscription cleanly blocked: "${err.message}"`);
            } else {
                throw err;
            }
        }
        if (!duplicateBlocked) throw new Error('Duplicate VIP purchase should have been rejected!');

        // 6. Test Unlocking Contact Using Active VIP Pass in Paid Mode
        console.log('\n6️⃣ Testing Contact Unlock Under Paid Mode Using VIP Pass...');
        const unlockRes = await unlockListingContact(aster.id, listing.id);
        const walletFinal = await getBrokerWalletSummary(aster.id);

        console.log(`   🔓 Payment Source: ${unlockRes.paymentSource} (Expected: VIP_SUBSCRIPTION)`);
        console.log(`   💸 Extra Cost Charged: ${unlockRes.costETB} ETB (Expected: 0 ETB)`);
        console.log(`   📞 Unmasked Phone: ${unlockRes.contact.phoneNumber}`);
        console.log(`   💰 Wallet Balance Unchanged: ${walletFinal.balanceETB} ETB (Expected: 100 ETB)`);

        if (unlockRes.paymentSource !== 'VIP_SUBSCRIPTION' || unlockRes.costETB !== 0) {
            throw new Error(`Expected VIP_SUBSCRIPTION with 0 ETB cost, got ${unlockRes.paymentSource}`);
        }
        if (walletFinal.balanceETB !== 100) {
            throw new Error('VIP broker should not lose ETB wallet balance when unlocking contacts.');
        }

        console.log('\n🎉 DAY 12 VERIFICATION COMPLETE: Wallet Ledger, VIP Passes & Monetization Toggle are 100% Operational!\n');
    } finally {
        console.log('7️⃣ Restoring original SystemConfig & cleaning up test records...');
        await updateSystemMonetizationConfig({
            isMonetizationActive: prevConfig.isMonetizationActive,
            unlockCostETB: prevConfig.unlockCostETB,
            monthlySubCostETB: prevConfig.monthlySubCostETB,
            freeTrialUnlocks: prevConfig.freeTrialUnlocks,
            listingDurationDays: prevConfig.listingDurationDays
        }).catch(() => {});
        await cleanupTestUsers([dawitPhone, asterPhone]);
        console.log('   ✅ Cleanup complete.');
    }
}

main()
    .catch((e) => {
        console.error('❌ Day 12 verification failed:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
