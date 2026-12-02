import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import prisma from '../src/lib/prisma.js';
import { normalizeEthiopianPhone, maskPhoneNumber } from '../src/utils/phoneUtils.js';
import { findAndStoreMatchesForListing } from '../src/services/matchService.js';
import { unlockListingContact, submitUnlockFeedback } from '../src/services/unlockService.js';
import {
    getSystemMonetizationConfig,
    updateSystemMonetizationConfig
} from '../src/services/walletService.js';
import {
    verifyChapaSignature,
    createPendingDepositIntent,
    completeWalletDeposit
} from '../src/services/paymentService.js';
import { getAdminMarketplaceMetrics } from '../src/services/adminMetricsService.js';

const JWT_SECRET = process.env.JWT_SECRET || 'delalanetwork_default_secret_key_2026';

async function main() {
    console.log('🚀 Day 15: Running Full End-to-End B2B Broker Platform Integration Test...\n');

    for (let attempt = 1; attempt <= 4; attempt++) {
        try {
            await runE2E();
            return;
        } catch (err: any) {
            const isNetwork = err?.code === 'ENOTFOUND' || err?.code === 'ECONNRESET' || err?.[Symbol.for('kType')] === 'error';
            if (attempt < 4 && (isNetwork || String(err).includes('ErrorEvent'))) {
                console.log(`⚠️ Transient connection attempt ${attempt} failed. Retrying in 2s...`);
                await new Promise(r => setTimeout(r, 2000));
            } else {
                throw err;
            }
        }
    }
}

async function cleanupE2E(phones: string[], chatIds: string[]) {
    const users = await prisma.user.findMany({
        where: { OR: [{ phoneNumber: { in: phones } }, { telegramChatId: { in: chatIds } }] },
        select: { id: true }
    });
    if (users.length > 0) {
        const ids = users.map(u => u.id);
        await prisma.verification.deleteMany({
            where: { OR: ids.map(id => ({ identifier: `PENDING_DEPOSIT:${id}` })) }
        });
        await prisma.notification.deleteMany({ where: { userId: { in: ids } } });
        await prisma.contactUnlock.deleteMany({
            where: { OR: [{ unlockedById: { in: ids } }, { targetBrokerId: { in: ids } }] }
        });
        await prisma.match.deleteMany({
            where: { OR: [{ supply: { brokerId: { in: ids } } }, { demand: { brokerId: { in: ids } } }] }
        });
        await prisma.subscription.deleteMany({ where: { userId: { in: ids } } });
        await prisma.listing.deleteMany({ where: { brokerId: { in: ids } } });
        await prisma.walletTransaction.deleteMany({ where: { wallet: { userId: { in: ids } } } });
        await prisma.wallet.deleteMany({ where: { userId: { in: ids } } });
        await prisma.user.deleteMany({ where: { id: { in: ids } } });
    }
}

async function runE2E() {
    const dawitPhone = normalizeEthiopianPhone('0911001122')!;
    const asterPhone = normalizeEthiopianPhone('0922002233')!;
    const asterChatId = 'e2e_tg_999';

    await cleanupE2E([dawitPhone, asterPhone], [asterChatId]);
    const prevConfig = await getSystemMonetizationConfig();

    try {
        // STAGE 1: Onboarding & Authentication
        console.log('1️⃣ Stage 1: Broker Phone Registration, Login (Option B) & Telegram Sync...');
        const passwordHash = await bcrypt.hash('BrokerPass2026!', 10);
        const dawit = await prisma.user.create({
            data: {
                name: 'Dawit (E2E Addis Broker)',
                phoneNumber: dawitPhone,
                passwordHash,
                role: 'BROKER',
                operatingCity: 'ADDIS_ABABA',
                operatingZones: ['Bole'],
                sectors: ['RESIDENTIAL'],
                trustScore: 50,
                wallet: { create: { balance: 0, freeUnlocksRemaining: 5 } }
            }
        });
        const validPw = await bcrypt.compare('BrokerPass2026!', dawit.passwordHash!);
        if (!validPw) throw new Error('Password verification failed!');
        const dawitToken = jwt.sign({ id: dawit.id, role: dawit.role, phoneNumber: dawit.phoneNumber }, JWT_SECRET, { expiresIn: '30d' });
        if (!jwt.verify(dawitToken, JWT_SECRET)) throw new Error('JWT verification failed!');

        const aster = await prisma.user.create({
            data: {
                name: 'Aster (E2E Telegram Broker)',
                phoneNumber: asterPhone,
                telegramChatId: asterChatId,
                telegramUsername: 'aster_delala',
                role: 'BROKER',
                operatingCity: 'ADDIS_ABABA',
                operatingZones: ['Bole'],
                sectors: ['RESIDENTIAL'],
                trustScore: 50,
                wallet: { create: { balance: 0, freeUnlocksRemaining: 0 } } // 0 trial credits to test wallet deduction
            }
        });
        console.log(`   ✅ Dawit (Web JWT) & Aster (Telegram @${aster.telegramUsername}) onboarded.`);

        // STAGE 2: Create Supply & Demand Listings
        console.log('\n2️⃣ Stage 2: Posting Supply ("አለኝ") & Demand ("እፈልጋለሁ")...');
        const expiresAt = new Date(Date.now() + 14 * 86400000);
        const supply = await prisma.listing.create({
            data: {
                brokerId: dawit.id,
                type: 'SUPPLY',
                category: 'RESIDENTIAL',
                dealType: 'FOR_RENT',
                title: 'E2E 3BR Furnished Apartment in Bole Atlas',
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

        const demand = await prisma.listing.create({
            data: {
                brokerId: aster.id,
                type: 'DEMAND',
                category: 'RESIDENTIAL',
                dealType: 'FOR_RENT',
                title: 'E2E NGO Client seeking 3BR in Bole Atlas',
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
        console.log(`   ✅ Supply (${supply.priceMin} ETB) & Demand (${demand.priceMin}-${demand.priceMax} ETB) posted.`);

        // STAGE 3: Algorithmic Matchmaking & Notifications
        console.log('\n3️⃣ Stage 3: Matchmaking Engine & Notifications...');
        const matches = await findAndStoreMatchesForListing(demand.id);
        if (matches.length !== 1 || matches[0].matchScore !== 100) {
            throw new Error(`Expected 1 match at 100%, got ${matches.length} (${matches[0]?.matchScore}%)`);
        }
        const notifsCount = await prisma.notification.count({
            where: { userId: { in: [dawit.id, aster.id] }, type: 'MATCH_FOUND' }
        });
        if (notifsCount !== 2) throw new Error(`Expected 2 MATCH_FOUND notifications, got ${notifsCount}`);
        console.log(`   🎯 100% Match detected & both brokers notified!`);

        // STAGE 4: Privacy Contact Masking Check
        console.log('\n4️⃣ Stage 4: Verifying Contact Masking...');
        const masked = maskPhoneNumber(dawit.phoneNumber);
        if (masked === dawit.phoneNumber || !masked.includes('••••')) {
            throw new Error('Phone masking failed!');
        }
        console.log(`   🔒 Public phone safely masked: ${masked}`);

        // STAGE 5: Chapa Deposit + Paid Contact Unlock
        console.log('\n5️⃣ Stage 5: Chapa Wallet Deposit & Paid Contact Unlock...');
        await updateSystemMonetizationConfig({ isMonetizationActive: true, unlockCostETB: 50 });

        const intent = await createPendingDepositIntent(aster.id, 500);
        const webhookPayload = { tx_ref: intent.txRef, status: 'success', amount: '500', currency: 'ETB' };
        const secret = process.env.CHAPA_WEBHOOK_SECRET || process.env.CHAPA_SECRET_KEY || '';
        const hmac = crypto.createHmac('sha256', secret).update(JSON.stringify(webhookPayload)).digest('hex');
        if (!verifyChapaSignature(webhookPayload, hmac)) throw new Error('HMAC signature failed!');

        const deposit1 = await completeWalletDeposit(intent.txRef, 500, 'E2E-CHAPA-1');
        const deposit2 = await completeWalletDeposit(intent.txRef, 500, 'E2E-CHAPA-1'); // Idempotency test
        if (deposit1.newBalanceETB !== 500 || !deposit2.alreadyProcessed) {
            throw new Error('Deposit settlement or idempotency failed!');
        }

        const unlock1 = await unlockListingContact(aster.id, supply.id);
        const unlock2 = await unlockListingContact(aster.id, supply.id); // Idempotency test
        if (unlock1.costETB !== 50 || unlock1.paymentSource !== 'WALLET_BALANCE') {
            throw new Error(`Expected 50 ETB WALLET_BALANCE unlock, got ${unlock1.paymentSource}`);
        }
        if (unlock1.contact.phoneNumber !== dawitPhone || !unlock2.alreadyUnlocked) {
            throw new Error('Unmasked phone reveal or unlock idempotency failed!');
        }
        const asterWallet = await prisma.wallet.findUnique({ where: { userId: aster.id } });
        if (asterWallet?.balance !== 450) {
            throw new Error(`Expected 450 ETB remaining balance, got ${asterWallet?.balance}`);
        }
        console.log(`   💳 Deposited 500 ETB -> Unlocked Contact (-50 ETB) -> Unmasked: ${unlock1.contact.phoneNumber} | Balance: 450 ETB`);

        // STAGE 6: Post-Call Trust Rating
        console.log('\n6️⃣ Stage 6: Post-Call Feedback & Trust Score Boost...');
        const fb = await submitUnlockFeedback(unlock1.unlock!.id, aster.id, 'VERIFIED_LEAD', 'Deal agreed!');
        if (fb.newTargetTrustScore !== 55 || fb.trustScoreChange !== 5) {
            throw new Error(`Expected trust score 55 (+5), got ${fb.newTargetTrustScore}`);
        }
        console.log(`   ⭐ Dawit Trust Score boosted: 50 -> ${fb.newTargetTrustScore}`);

        // STAGE 7: Deal Closure & Admin Marketplace Metrics
        console.log('\n7️⃣ Stage 7: Deal Closure & Live Admin Marketplace Metrics...');
        await prisma.listing.update({ where: { id: supply.id }, data: { status: 'CLOSED' } });
        const metrics = await getAdminMarketplaceMetrics();
        console.log(`   📊 Live Metrics Snapshot: Brokers=${metrics.brokers.total}, Matches=${metrics.matchmaking.totalMatches}, Unlocks=${metrics.contactExchange.totalUnlocks}, Deposits=${metrics.revenue.totalDepositsETB} ETB`);

        console.log('\n🎉 DAY 15 FULL END-TO-END E2E VERIFICATION PASSED! Backend is 100% Ready!\n');
    } finally {
        console.log('8️⃣ Restoring SystemConfig & cleaning up E2E test records...');
        await updateSystemMonetizationConfig({
            isMonetizationActive: prevConfig.isMonetizationActive,
            unlockCostETB: prevConfig.unlockCostETB,
            monthlySubCostETB: prevConfig.monthlySubCostETB,
            freeTrialUnlocks: prevConfig.freeTrialUnlocks,
            listingDurationDays: prevConfig.listingDurationDays
        }).catch(() => {});
        await cleanupE2E([dawitPhone, asterPhone], [asterChatId]);
        console.log('   ✅ Cleanup complete.');
    }
}

main()
    .catch((e) => {
        console.error('❌ Day 15 E2E verification failed:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
