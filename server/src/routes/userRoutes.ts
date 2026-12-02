import { Router } from 'express';
import {
    checkEmail,
    getUsers,
    getUserById,
    getCurrentUser,
    updateCurrentUser,
    verifyUser
} from '../controllers/userController.js';
import { authenticate, isAdmin } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';

const router = Router();

router.get('/check-email', checkEmail);
router.get('/', authenticate, isAdmin, getUsers);
router.get('/me', authenticate, getCurrentUser);
router.patch('/me', authenticate, upload.single('profileImage'), updateCurrentUser);
router.get('/:id', authenticate, getUserById);
router.patch('/:id/verify', authenticate, isAdmin, verifyUser);

export default router;
