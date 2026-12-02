import { Request, Response } from 'express';
import axios from 'axios';
import {
    verifyChapaSignature,
    completeWalletDeposit,
    verifyAndSettleChapaTransaction,
    PaymentError
} from '../services/paymentService.js';

const CHAPA_SECRET_KEY = process.env.CHAPA_SECRET_KEY || '';
const CHAPA_BASE_URL = process.env.CHAPA_BASE_URL || 'https://api.chapa.co/v1';

/**
 * Webhook handler for Chapa / Telebirr payment confirmations.
 * Validates HMAC-SHA256 signature and idempotently credits the broker's wallet.
 * POST /api/payments/webhook
 */
export const verifyWebhook = async (req: Request, res: Response) => {
    try {
        const signatureHeader =
            (req.headers['chapa-signature'] as string | undefined) ||
            (req.headers['x-chapa-signature'] as string | undefined);

        if (!verifyChapaSignature(req.body, signatureHeader)) {
            return res.status(401).json({ error: 'Invalid webhook signature.' });
        }

        const { tx_ref, status, amount, reference } = req.body || {};

        if (!tx_ref) {
            return res.status(400).json({ error: 'Missing tx_ref in webhook payload.' });
        }

        if (status !== 'success') {
            return res.status(200).json({ received: true, settled: false, status });
        }

        let result;
        if (amount !== undefined && !isNaN(Number(amount))) {
            result = await completeWalletDeposit(String(tx_ref), Number(amount), reference ? String(reference) : undefined);
        } else {
            // Fallback to server-to-server Chapa verification if amount was omitted
            result = await verifyAndSettleChapaTransaction(String(tx_ref));
        }

        return res.status(200).json({
            received: true,
            settled: true,
            ...result
        });
    } catch (error: any) {
        if (error instanceof PaymentError) {
            return res.status(error.statusCode).json({ error: error.message });
        }
        console.error('Error processing payment webhook:', error);
        return res.status(500).json({ error: 'Webhook processing failed.' });
    }
};

/**
 * Verifies a deposit transaction directly with Chapa API (for frontend/mobile return URL).
 * GET /api/payments/verify/:txRef
 */
export const verifyPayment = async (req: Request, res: Response) => {
    try {
        const { txRef } = req.params;
        if (!txRef) {
            return res.status(400).json({ error: 'Missing transaction reference.' });
        }

        const result = await verifyAndSettleChapaTransaction(txRef);

        return res.status(200).json({
            success: true,
            message: result.alreadyProcessed
                ? 'Deposit already settled in wallet.'
                : `Wallet credited with ${result.creditedETB} ETB.`,
            ...result
        });
    } catch (error: any) {
        if (error instanceof PaymentError) {
            return res.status(error.statusCode).json({ error: error.message });
        }
        console.error('Verify payment error:', error.response?.data || error.message);
        return res.status(500).json({
            error: 'Error verifying payment',
            details: error.response?.data || error.message
        });
    }
};

/**
 * Fetches the list of supported Ethiopian banks & mobile wallets from Chapa.
 * GET /api/payments/banks
 */
export const getBanks = async (req: Request, res: Response) => {
    try {
        const response = await axios.get(`${CHAPA_BASE_URL}/banks`, {
            headers: {
                Authorization: `Bearer ${CHAPA_SECRET_KEY}`
            },
            timeout: 10000
        });
        return res.json(response.data);
    } catch (error: any) {
        return res.status(500).json({ error: 'Failed to fetch banks from Chapa.' });
    }
};
