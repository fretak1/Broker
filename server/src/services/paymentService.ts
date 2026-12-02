import crypto from 'crypto';
import axios from 'axios';
import prisma from '../lib/prisma.js';

const PENDING_DEPOSIT_PREFIX = 'PENDING_DEPOSIT:';

export class PaymentError extends Error {
    statusCode: number;

    constructor(message: string, statusCode: number = 400) {
        super(message);
        this.name = 'PaymentError';
        this.statusCode = statusCode;
    }
}

function getChapaConfig() {
    return {
        baseUrl: process.env.CHAPA_BASE_URL || 'https://api.chapa.co/v1',
        secretKey: process.env.CHAPA_SECRET_KEY || '',
        webhookSecret: process.env.CHAPA_WEBHOOK_SECRET || process.env.CHAPA_SECRET_KEY || ''
    };
}

/**
 * Verifies Chapa webhook HMAC-SHA256 signature using constant-time comparison.
 */
export function verifyChapaSignature(payload: unknown, signatureHeader?: string): boolean {
    const { webhookSecret } = getChapaConfig();
    if (!webhookSecret || !signatureHeader || typeof payload === 'undefined') {
        return false;
    }

    const bodyStr = typeof payload === 'string' ? payload : JSON.stringify(payload);
    const expectedHex = crypto
        .createHmac('sha256', webhookSecret)
        .update(bodyStr)
        .digest('hex');

    const receivedBuf = Buffer.from(signatureHeader.trim().toLowerCase(), 'utf8');
    const expectedBuf = Buffer.from(expectedHex.toLowerCase(), 'utf8');

    if (receivedBuf.length !== expectedBuf.length) {
        return false;
    }

    return crypto.timingSafeEqual(receivedBuf, expectedBuf);
}

/**
 * Creates a verifiable pending deposit intent in the database before launching Chapa checkout.
 */
export async function createPendingDepositIntent(brokerId: string, amountETB: number) {
    const parsedAmount = Number(amountETB);
    if (isNaN(parsedAmount) || parsedAmount < 10 || parsedAmount > 100000) {
        throw new PaymentError('Deposit amount must be between 10 ETB and 100,000 ETB.', 400);
    }

    const broker = await prisma.user.findUnique({
        where: { id: brokerId },
        include: { wallet: true }
    });

    if (!broker) {
        throw new PaymentError('Broker account not found.', 404);
    }

    const config = await prisma.systemConfig.findUnique({ where: { id: 'default' } });
    const wallet = broker.wallet ?? (await prisma.wallet.create({
        data: {
            userId: broker.id,
            balance: 0,
            freeUnlocksRemaining: config?.freeTrialUnlocks ?? 5
        }
    }));

    const txRef = `B2B-DEP-${crypto.randomUUID().slice(0, 12).toUpperCase()}`;
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h checkout window

    await prisma.verification.create({
        data: {
            id: txRef,
            identifier: `${PENDING_DEPOSIT_PREFIX}${broker.id}`,
            value: JSON.stringify({
                brokerId: broker.id,
                walletId: wallet.id,
                amountETB: parsedAmount
            }),
            expiresAt
        }
    });

    return { txRef, broker, wallet, amountETB: parsedAmount };
}

/**
 * Initializes a Chapa checkout session for a broker wallet top-up.
 */
export async function initiateWalletDeposit(
    brokerId: string,
    amountETB: number,
    returnUrl?: string,
    callbackUrl?: string
) {
    const { baseUrl, secretKey } = getChapaConfig();
    if (!secretKey) {
        throw new PaymentError('Payment gateway is not configured on the server.', 500);
    }

    const { txRef, broker, amountETB: validAmount } = await createPendingDepositIntent(brokerId, amountETB);

    const nameParts = broker.name.trim().split(/\s+/);
    const firstName = nameParts[0] || 'Broker';
    const lastName = nameParts.slice(1).join(' ') || 'Delala';
    const safeEmail = broker.email && broker.email.includes('@')
        ? broker.email
        : `broker_${broker.phoneNumber.replace(/\D/g, '')}@delalanetwork.local`;

    const appBaseUrl = process.env.APP_BASE_URL || 'http://localhost:3000';
    const finalReturnUrl = returnUrl || `${appBaseUrl}/wallet?txRef=${txRef}`;

    const chapaPayload: Record<string, any> = {
        amount: validAmount.toString(),
        currency: 'ETB',
        email: safeEmail,
        first_name: firstName,
        last_name: lastName,
        phone_number: broker.phoneNumber,
        tx_ref: txRef,
        return_url: finalReturnUrl,
        'customization[title]': 'Broker Wallet Top-Up',
        'customization[description]': `Deposit ${validAmount} ETB to Broker Wallet`
    };

    if (callbackUrl) {
        chapaPayload.callback_url = callbackUrl;
    }

    const response = await axios.post(`${baseUrl}/transaction/initialize`, chapaPayload, {
        headers: {
            Authorization: `Bearer ${secretKey}`,
            'Content-Type': 'application/json'
        },
        timeout: 15000
    });

    if (response.data?.status !== 'success' || !response.data?.data?.checkout_url) {
        // Roll back pending intent if Chapa rejected initialization
        await prisma.verification.deleteMany({ where: { id: txRef } });
        throw new PaymentError('Failed to initialize Chapa payment checkout.', 502);
    }

    return {
        txRef,
        amountETB: validAmount,
        currency: 'ETB',
        checkoutUrl: response.data.data.checkout_url
    };
}

/**
 * Atomically and idempotently settles a confirmed deposit into the broker's wallet.
 */
export async function completeWalletDeposit(
    txRef: string,
    paidAmountETB: number,
    providerRef?: string
) {
    if (!txRef || isNaN(paidAmountETB) || paidAmountETB <= 0) {
        throw new PaymentError('Invalid transaction reference or paid amount.', 400);
    }

    return prisma.$transaction(async (tx) => {
        // 1. Idempotency check: prevent duplicate deposits on repeated webhooks
        const existingTx = await tx.walletTransaction.findFirst({
            where: { reference: txRef, type: 'DEPOSIT' }
        });

        if (existingTx) {
            const currentWallet = await tx.wallet.findUnique({ where: { id: existingTx.walletId } });
            return {
                alreadyProcessed: true,
                creditedETB: 0,
                newBalanceETB: currentWallet?.balance ?? 0,
                transaction: existingTx
            };
        }

        // 2. Locate pending deposit intent
        const pendingIntent = await tx.verification.findUnique({ where: { id: txRef } });
        if (!pendingIntent || !pendingIntent.identifier.startsWith(PENDING_DEPOSIT_PREFIX)) {
            throw new PaymentError(`Unknown or expired deposit reference: ${txRef}`, 404);
        }

        const meta = JSON.parse(pendingIntent.value) as {
            brokerId: string;
            walletId: string;
            amountETB: number;
        };

        if (paidAmountETB < meta.amountETB) {
            throw new PaymentError(
                `Paid amount (${paidAmountETB} ETB) is less than expected deposit (${meta.amountETB} ETB).`,
                400
            );
        }

        // 3. Atomically claim & delete pending intent so concurrent callbacks cannot double-credit
        const claimed = await tx.verification.deleteMany({
            where: { id: txRef, identifier: pendingIntent.identifier }
        });

        if (claimed.count !== 1) {
            const currentWallet = await tx.wallet.findUnique({ where: { id: meta.walletId } });
            return {
                alreadyProcessed: true,
                creditedETB: 0,
                newBalanceETB: currentWallet?.balance ?? 0,
                transaction: null
            };
        }

        // 4. Credit broker wallet & write ledger entry
        const updatedWallet = await tx.wallet.update({
            where: { id: meta.walletId },
            data: { balance: { increment: paidAmountETB } }
        });

        const walletTx = await tx.walletTransaction.create({
            data: {
                walletId: meta.walletId,
                amount: paidAmountETB,
                type: 'DEPOSIT',
                reference: txRef,
                description: providerRef
                    ? `Chapa Wallet Top-Up (Ref: ${providerRef})`
                    : 'Chapa Wallet Top-Up'
            }
        });

        // 5. Notify broker
        await tx.notification.create({
            data: {
                userId: meta.brokerId,
                title: `💰 Wallet Credited (+${paidAmountETB} ETB)`,
                message: `Your deposit of ${paidAmountETB} ETB succeeded. Current balance: ${updatedWallet.balance} ETB.`,
                type: 'SYSTEM',
                link: '/wallet'
            }
        });

        return {
            alreadyProcessed: false,
            creditedETB: paidAmountETB,
            newBalanceETB: updatedWallet.balance,
            transaction: walletTx
        };
    });
}

/**
 * Verifies a transaction directly with Chapa's API and credits the wallet idempotently.
 */
export async function verifyAndSettleChapaTransaction(txRef: string) {
    const { baseUrl, secretKey } = getChapaConfig();
    if (!secretKey) {
        throw new PaymentError('Payment gateway is not configured on the server.', 500);
    }

    const chapaRes = await axios.get(`${baseUrl}/transaction/verify/${encodeURIComponent(txRef)}`, {
        headers: { Authorization: `Bearer ${secretKey}` },
        timeout: 15000
    });

    const data = chapaRes.data;
    if (data?.status !== 'success' || data?.data?.status !== 'success') {
        throw new PaymentError('Payment has not completed on Chapa yet.', 400);
    }

    if (data.data.currency && String(data.data.currency).toUpperCase() !== 'ETB') {
        throw new PaymentError(`Unsupported payment currency: ${data.data.currency}`, 400);
    }

    const paidAmount = parseFloat(String(data.data.amount));
    return completeWalletDeposit(txRef, paidAmount, data.data.reference);
}
