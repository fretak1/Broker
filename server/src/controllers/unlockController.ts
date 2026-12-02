import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.js';
import {
    unlockListingContact,
    getBrokerUnlockHistory,
    submitUnlockFeedback,
    UnlockError
} from '../services/unlockService.js';

/**
 * Unlock counterpart broker's contact info ('ስልክ ቁጥር አግኝ')
 * POST /api/listings/:id/unlock
 */
export async function unlockListing(req: AuthRequest, res: Response) {
    try {
        const brokerId = req.user?.id;
        if (!brokerId) {
            return res.status(401).json({ error: 'Unauthorized: Broker authentication required.' });
        }

        const listingId = req.params.id;
        if (!listingId) {
            return res.status(400).json({ error: 'Listing ID is required.' });
        }

        const result = await unlockListingContact(brokerId, listingId);

        const status = result.alreadyUnlocked ? 200 : 201;
        return res.status(status).json({
            success: true,
            message: result.alreadyUnlocked
                ? 'Contact details retrieved.'
                : 'Contact unlocked successfully.',
            ...result
        });
    } catch (error: any) {
        if (error instanceof UnlockError) {
            return res.status(error.statusCode).json({ error: error.message });
        }
        console.error('Error unlocking listing contact:', error);
        return res.status(500).json({ error: 'Internal server error while unlocking contact.' });
    }
}

/**
 * Get authenticated broker's unlocked contact history ("My Connections / Call History")
 * GET /api/unlocks/history
 */
export async function getUnlockHistory(req: AuthRequest, res: Response) {
    try {
        const brokerId = req.user?.id;
        if (!brokerId) {
            return res.status(401).json({ error: 'Unauthorized: Broker authentication required.' });
        }

        const history = await getBrokerUnlockHistory(brokerId);

        return res.status(200).json({
            success: true,
            count: history.length,
            history
        });
    } catch (error: any) {
        console.error('Error fetching unlock history:', error);
        return res.status(500).json({ error: 'Internal server error fetching unlock history.' });
    }
}

/**
 * Submit post-call feedback for an unlocked contact
 * POST /api/unlocks/:id/feedback
 */
export async function postUnlockFeedback(req: AuthRequest, res: Response) {
    try {
        const brokerId = req.user?.id;
        if (!brokerId) {
            return res.status(401).json({ error: 'Unauthorized: Broker authentication required.' });
        }

        const unlockId = req.params.id;
        if (!unlockId) {
            return res.status(400).json({ error: 'Unlock ID is required.' });
        }

        const { rating, comment } = req.body;
        if (!rating) {
            return res.status(400).json({ error: 'Feedback rating is required (VERIFIED_LEAD, FAKE_OR_STALE, or NO_ANSWER).' });
        }

        const result = await submitUnlockFeedback(unlockId, brokerId, rating, comment);

        return res.status(200).json({
            success: true,
            message: result.refundedAmountETB > 0
                ? `Feedback recorded and ${result.refundedAmountETB} ETB refunded to your wallet.`
                : 'Feedback submitted successfully.',
            ...result
        });
    } catch (error: any) {
        if (error instanceof UnlockError) {
            return res.status(error.statusCode).json({ error: error.message });
        }
        console.error('Error submitting unlock feedback:', error);
        return res.status(500).json({ error: 'Internal server error while submitting feedback.' });
    }
}
