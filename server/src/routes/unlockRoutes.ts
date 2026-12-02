import express from 'express';
import { getUnlockHistory, postUnlockFeedback } from '../controllers/unlockController.js';
import { authenticateBroker } from '../middleware/auth.js';

const unlockRouter = express.Router();

// Get authenticated broker's unlocked contacts ("My Call History")
unlockRouter.get('/history', authenticateBroker, getUnlockHistory);

// Submit post-call feedback & trigger trust score / auto-refund logic
unlockRouter.post('/:id/feedback', authenticateBroker, express.json(), postUnlockFeedback);

export default unlockRouter;
