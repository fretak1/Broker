import express from 'express';
import {
    createListing,
    uploadListingImages,
    getListingConfig,
    getListings,
    getListingById,
    getMyListings,
    updateListing,
    renewListing,
    closeListing,
    deleteListing
} from '../controllers/listingController.js';
import { unlockListing } from '../controllers/unlockController.js';
import { authenticateBroker, optionalAuthenticate } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';

const listingRouter = express.Router();

// 0. Public Marketplace Monetization / Lifecycle Config (must be before /:id)
listingRouter.get('/config', getListingConfig);

// 1. Broker Private Dashboard (Must be before /:id)
listingRouter.get('/my-listings', authenticateBroker, getMyListings);

// 2. Public Feed (Searchable & Filterable with Contact Masking)
listingRouter.get('/', optionalAuthenticate, getListings);

// 3. Single Listing Details View
listingRouter.get('/:id', optionalAuthenticate, getListingById);

// 4. Create new B2B Listing ('አለኝ' Supply or 'እፈልጋለሁ' Demand)
listingRouter.post('/', authenticateBroker, express.json(), createListing);

// 5. Upload up to 5 images for a listing
listingRouter.post('/upload-images', authenticateBroker, upload.array('images', 5), uploadListingImages);

// 6. Edit Listing (Ownership Protected)
listingRouter.patch('/:id', authenticateBroker, express.json(), updateListing);

// 7. 1-Tap 14-Day Expiry Extension
listingRouter.post('/:id/renew', authenticateBroker, renewListing);

// 8. Mark Deal as Closed
listingRouter.post('/:id/close', authenticateBroker, closeListing);

// 9. Unlock Counterpart Broker Contact ('ስልክ ቁጥር አግኝ')
listingRouter.post('/:id/unlock', authenticateBroker, unlockListing);

// 10. Delete Listing
listingRouter.delete('/:id', authenticateBroker, deleteListing);

export default listingRouter;