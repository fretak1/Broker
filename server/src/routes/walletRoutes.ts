import express from 'express';
import { getMyWallet, subscribeVipPass, depositToWallet } from '../controllers/walletController.js';
import { authenticateBroker } from '../middleware/auth.js';

const walletRouter = express.Router();

// Get authenticated broker's wallet, VIP pass & transaction ledger
walletRouter.get('/', authenticateBroker, getMyWallet);

// Initiate Chapa / Telebirr wallet top-up checkout
walletRouter.post('/deposit', authenticateBroker, express.json(), depositToWallet);

// Subscribe to 30-day VIP Monthly Pass from wallet balance
walletRouter.post('/subscribe-vip', authenticateBroker, subscribeVipPass);

export default walletRouter;
