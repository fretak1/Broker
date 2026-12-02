import express, { Router } from 'express';
import {
    verifyWebhook,
    verifyPayment,
    getBanks
} from '../controllers/paymentController.js';
import { authenticateBroker } from '../middleware/auth.js';

const router = Router();

// Public webhook route (Chapa calls this with HMAC-SHA256 signature)
router.post('/webhook', express.json(), verifyWebhook);

// Protected broker routes
router.get('/verify/:txRef', authenticateBroker, verifyPayment);
router.get('/banks', authenticateBroker, getBanks);

export default router;
