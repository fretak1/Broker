import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.js';
import {
    getBrokerWalletSummary,
    activateVipMonthlyPass,
    WalletError
} from '../services/walletService.js';
import { initiateWalletDeposit, PaymentError } from '../services/paymentService.js';

/**
 * Get authenticated broker's wallet balance, free credits, active VIP pass, & transactions
 * GET /api/wallet
 */
export async function getMyWallet(req: AuthRequest, res: Response) {
    try {
        const brokerId = req.user?.id;
        if (!brokerId) {
            return res.status(401).json({ error: 'Unauthorized: Broker authentication required.' });
        }

        const summary = await getBrokerWalletSummary(brokerId);

        return res.status(200).json({
            success: true,
            wallet: summary
        });
    } catch (error: any) {
        console.error('Error fetching broker wallet:', error);
        return res.status(500).json({ error: 'Internal server error fetching wallet.' });
    }
}

/**
 * Subscribe to the 30-day VIP Monthly Unlimited Pass using wallet balance
 * POST /api/wallet/subscribe-vip
 */
export async function subscribeVipPass(req: AuthRequest, res: Response) {
    try {
        const brokerId = req.user?.id;
        if (!brokerId) {
            return res.status(401).json({ error: 'Unauthorized: Broker authentication required.' });
        }

        const result = await activateVipMonthlyPass(brokerId);

        return res.status(201).json({
            success: true,
            message: 'VIP Monthly Unlimited Pass activated for 30 days.',
            ...result
        });
    } catch (error: any) {
        if (error instanceof WalletError) {
            return res.status(error.statusCode).json({ error: error.message });
        }
        console.error('Error activating VIP subscription:', error);
        return res.status(500).json({ error: 'Internal server error activating VIP subscription.' });
    }
}

/**
 * Initialize a Chapa / Telebirr Wallet Top-Up Deposit
 * POST /api/wallet/deposit
 */
export async function depositToWallet(req: AuthRequest, res: Response) {
    try {
        const brokerId = req.user?.id;
        if (!brokerId) {
            return res.status(401).json({ error: 'Unauthorized: Broker authentication required.' });
        }

        const { amountETB, returnUrl, callbackUrl } = req.body;
        if (!amountETB) {
            return res.status(400).json({ error: 'amountETB is required.' });
        }

        const checkout = await initiateWalletDeposit(brokerId, Number(amountETB), returnUrl, callbackUrl);

        return res.status(200).json({
            success: true,
            message: 'Deposit checkout initialized.',
            ...checkout
        });
    } catch (error: any) {
        if (error instanceof PaymentError) {
            return res.status(error.statusCode).json({ error: error.message });
        }
        console.error('Error initializing wallet deposit:', error.response?.data || error.message);
        return res.status(500).json({ error: 'Internal server error initializing deposit.' });
    }
}
