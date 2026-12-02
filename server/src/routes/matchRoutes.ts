import express from 'express';
import { getMyMatches, getMatchesForListing } from '../controllers/matchController.js';
import { authenticateBroker } from '../middleware/auth.js';

const matchRouter = express.Router();

// Get all active matches for the authenticated broker (sorted by score desc)
matchRouter.get('/', authenticateBroker, getMyMatches);

// Get matches for a specific listing
matchRouter.get('/listing/:listingId', authenticateBroker, getMatchesForListing);

export default matchRouter;
