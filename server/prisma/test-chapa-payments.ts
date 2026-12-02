import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import prisma from '../src/lib/prisma.js';
import { normalizeEthiopianPhone } from '../src/utils/phoneUtils.js';
import {
    verifyChapaSignature,
    createPendingDepositIntent,
    completeWalletDeposit,
    PaymentError
} from '../src/services/paymentService.js';

async function main() {
    console.log('🔄 Day 13: Verifying Chapa / Telebirr Payment Webhooks & Signature Security...\n');

    for (let attempt = 1; attempt <= 4; attempt++) {
        try {
            await runTest();
            return;
        } catch (err: any) {
            if (attempt < 4 && !(err instanceof PaymentError)) {
                console.log(`⚠️ Network / Database connection attempt ${attempt} failed. Retrying in 2 seconds (Attempt ${attempt + 1}/4)...`);
                await new Promise(r => setTimeout(r, 2000));
            } else {
                throw err;
            }
        }
    }
}

async function cleanupTestBroker(phone: string) {
    const existing = await prisma.user.findUnique({
        where: { phoneNumber: phone },
        select: { id: true }
    });
    if (existing) {
        await prisma.verification.deleteMany({
            where: { identifier: { startsWith: `PENDING_DEPOSIT:${existing.id}` } }
        });
        await prisma.notification.deleteMany({ where: { userId: existing.id } });
        await prisma.walletTransaction.deleteMany({ where: { wallet: { userId: existing.id } } });
        await prisma.wallet.deleteMany({ where: { userId: existing.id } });
        await prisma.user.delete({ where: { id: existing.id } });
    }
}

async function runTest() {
    const dawitPhone = normalizeEthiopianPhone('0911667788')!;
    await cleanupTestBroker(dawitPhone);

    try {
        // 1. Test HMAC-SHA256 Webhook Signature Verification
        console.log('1️⃣ Testing HMAC-SHA256 Webhook Signature Verification...');
        const secret = process.env.CHAPA_WEBHOOK_SECRET || process.env.CHAPA_SECRET_KEY || '';
        const sampleWebhookBody = {
            tx_ref: 'B2B-DEP-TEST1234',
            status: 'success',
            amount: '500',
            currency: 'ETB',
            reference: 'CHAPA-998877'
        };

        const validSig = crypto
            .createHmac('sha256', secret)
            .update(JSON.stringify(sampleWebhookBody))
            .digest('hex');

        const isValid = verifyChapaSignature(sampleWebhookBody, validSig);
        const isForgedValid = verifyChapaSignature(sampleWebhookBody, 'forged_bad_signature_00000000');
        const isTamperedBodyValid = verifyChapaSignature({ ...sampleWebhookBody, amount: '50000' }, validSig);

        console.log(`   🔐 Valid HMAC Signature Accepted: ${isValid} (Expected: true)`);
        console.log(`   🔐 Forged Signature Rejected: ${!isForgedValid} (Expected: true)`);
        console.log(`   🔐 Tampered Amount Payload Rejected: ${!isTamperedBodyValid} (Expected: true)`);

        if (!isValid || isForgedValid || isTamperedBodyValid) {
            throw new Error('Webhook cryptographic signature validation failed!');
        }

        // 2. Setup Broker & Pending Deposit Intent
        console.log('\n2️⃣ Creating Broker & Pending Deposit Intent (500 ETB)...');
        const dawit = await prisma.user.create({
            data: {
                name: 'Dawit (Payment Test Broker)',
                phoneNumber: dawitPhone,
                role: 'BROKER',
                operatingCity: 'ADDIS_ABABA',
                wallet: { create: { balance: 0, freeUnlocksRemaining: 5 } }
            }
        });

        const intent = await createPendingDepositIntent(dawit.id, 500);
        console.log(`   ✅ Pending Deposit Intent Stored: txRef=${intent.txRef} | Amount=${intent.amountETB} ETB`);

        // 3. Simulate Chapa Webhook Settlement
        console.log('\n3️⃣ Simulating Verified Chapa Webhook Settlement...');
        const settlement1 = await completeWalletDeposit(intent.txRef, 500, 'CHAPA-REF-999');
        console.log(`   💰 Credited: +${settlement1.creditedETB} ETB | New Balance: ${settlement1.newBalanceETB} ETB`);
        console.log(`   🧾 Ledger Entry Created: ${settlement1.transaction?.type} | Ref: ${settlement1.transaction?.reference}`);

        if (settlement1.alreadyProcessed || settlement1.creditedETB !== 500 || settlement1.newBalanceETB !== 500) {
            throw new Error('Deposit settlement failed to credit 500 ETB accurately.');
        }

        const depositNotifs = await prisma.notification.findMany({
            where: { userId: dawit.id, type: 'SYSTEM' }
        });
        console.log(`   🔔 Notification Sent: "${depositNotifs[0]?.title}"`);
        if (depositNotifs.length !== 1) throw new Error('Expected deposit confirmation notification.');

        // 4. Test Double-Credit Idempotency (Duplicate Webhook + Verify Redirect)
        console.log('\n4️⃣ Testing Double-Credit Idempotency (Duplicate Webhook Replay)...');
        const settlement2 = await completeWalletDeposit(intent.txRef, 500, 'CHAPA-REF-999');
        console.log(`   🛡️ Duplicate Call Safe: alreadyProcessed=${settlement2.alreadyProcessed} | Balance=${settlement2.newBalanceETB} ETB (Expected: 500 ETB)`);

        if (!settlement2.alreadyProcessed || settlement2.newBalanceETB !== 500) {
            throw new Error('SECURITY FAILURE: Duplicate webhook double-credited the wallet!');
        }

        // 5. Test Tampered / Short-Paid Amount Rejection
        console.log('\n5️⃣ Testing Underpaid / Tampered Amount Rejection...');
        const intent2 = await createPendingDepositIntent(dawit.id, 400);
        let underpaidBlocked = false;
        try {
            await completeWalletDeposit(intent2.txRef, 10, 'CHAPA-TAMPERED');
        } catch (err: any) {
            if (err instanceof PaymentError && err.statusCode === 400) {
                underpaidBlocked = true;
                console.log(`   ✅ Tampered payment cleanly rejected: "${err.message}"`);
            } else {
                throw err;
            }
        }
        if (!underpaidBlocked) throw new Error('Underpaid deposit should have been rejected!');

        console.log('\n🎉 DAY 13 VERIFICATION COMPLETE: Chapa Webhooks, HMAC Verification & Wallet Deposits are 100% Secure!\n');
    } finally {
        console.log('6️⃣ Cleaning up test records...');
        await cleanupTestBroker(dawitPhone);
        console.log('   ✅ Cleanup complete.');
    }
}

main()
    .catch((e) => {
        console.error('❌ Day 13 verification failed:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
