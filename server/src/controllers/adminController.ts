import { Request, Response } from 'express';
import {
    getSystemMonetizationConfig,
    updateSystemMonetizationConfig,
    adminAdjustWallet,
    WalletError
} from '../services/walletService.js';
import {
    getAdminMarketplaceMetrics,
    broadcastAdminAnnouncement,
    AdminError
} from '../services/adminMetricsService.js';

/**
 * Get Global Platform Settings (Monetization Toggle & Pricing)
 * GET /api/admin/settings
 */
export const getPlatformSettings = async (req: Request, res: Response) => {
    try {
        const config = await getSystemMonetizationConfig();
        return res.status(200).json({ success: true, settings: config });
    } catch (error: any) {
        console.error('Error fetching platform settings:', error);
        return res.status(500).json({ error: 'Internal server error fetching platform settings.' });
    }
};

/**
 * Update Global Platform Settings (Toggle Free Launch vs Paid Mode, Adjust Pricing)
 * PATCH /api/admin/settings
 */
export const updatePlatformSettings = async (req: Request, res: Response) => {
    try {
        const {
            isMonetizationActive,
            unlockCostETB,
            monthlySubCostETB,
            freeTrialUnlocks,
            listingDurationDays
        } = req.body;

        const settings = await updateSystemMonetizationConfig({
            isMonetizationActive,
            unlockCostETB,
            monthlySubCostETB,
            freeTrialUnlocks,
            listingDurationDays
        });

        return res.status(200).json({
            success: true,
            message: 'Platform settings updated successfully.',
            settings
        });
    } catch (error: any) {
        if (error instanceof WalletError) {
            return res.status(error.statusCode).json({ error: error.message });
        }
        console.error('Error updating platform settings:', error);
        return res.status(500).json({ error: 'Internal server error updating platform settings.' });
    }
};

/**
 * Admin Manual Wallet Adjustment (Promo Credits or Offline Deposit)
 * POST /api/admin/wallets/:brokerId/adjust
 */
export const adjustBrokerWallet = async (req: Request, res: Response) => {
    try {
        const { brokerId } = req.params;
        const { amountETB, description } = req.body;

        if (!brokerId) {
            return res.status(400).json({ error: 'brokerId is required.' });
        }

        const result = await adminAdjustWallet(brokerId, Number(amountETB), description);
        return res.status(200).json({
            success: true,
            message: 'Broker wallet adjusted successfully.',
            ...result
        });
    } catch (error: any) {
        if (error instanceof WalletError) {
            return res.status(error.statusCode).json({ error: error.message });
        }
        console.error('Error adjusting broker wallet:', error);
        return res.status(500).json({ error: 'Internal server error adjusting wallet.' });
    }
};

/**
 * Get Marketplace Metrics (Addis Ababa vs Bahir Dar, Matches, Unlocks, Revenue)
 * GET /api/admin/metrics
 */
export const getMarketplaceMetrics = async (req: Request, res: Response) => {
    try {
        const metrics = await getAdminMarketplaceMetrics();
        return res.status(200).json({ success: true, metrics });
    } catch (error: any) {
        console.error('Error computing marketplace metrics:', error);
        return res.status(500).json({ error: 'Internal server error computing marketplace metrics.' });
    }
};

/**
 * Broadcast Platform Announcement by City / Sector
 * POST /api/admin/broadcast
 */
export const broadcastAnnouncement = async (req: Request, res: Response) => {
    try {
        const { title, message, city, sector } = req.body;
        const result = await broadcastAdminAnnouncement({ title, message, city, sector });

        return res.status(200).json({
            success: true,
            message: `Announcement sent to ${result.recipientCount} broker(s).`,
            ...result
        });
    } catch (error: any) {
        if (error instanceof AdminError) {
            return res.status(error.statusCode).json({ error: error.message });
        }
        console.error('Error broadcasting announcement:', error);
        return res.status(500).json({ error: 'Internal server error broadcasting announcement.' });
    }
};
