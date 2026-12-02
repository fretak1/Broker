import express from 'express';
import {
    getPlatformSettings,
    updatePlatformSettings,
    adjustBrokerWallet,
    getMarketplaceMetrics,
    broadcastAnnouncement
} from '../controllers/adminController.js';
import { authenticate, isAdmin } from '../middleware/auth.js';

const router = express.Router();

// B2B Marketplace Metrics, Broadcast & Monetization Master Switch
router.get('/metrics', authenticate, isAdmin, getMarketplaceMetrics);
router.post('/broadcast', authenticate, isAdmin, express.json(), broadcastAnnouncement);
router.get('/settings', authenticate, isAdmin, getPlatformSettings);
router.patch('/settings', authenticate, isAdmin, express.json(), updatePlatformSettings);
router.post('/wallets/:brokerId/adjust', authenticate, isAdmin, express.json(), adjustBrokerWallet);

export default router;
