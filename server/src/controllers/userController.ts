import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../lib/prisma.js';
import { AuthRequest } from '../middleware/auth.js';
import { normalizeEthiopianPhone } from '../utils/phoneUtils.js';

const VALID_CITIES = ['ADDIS_ABABA', 'BAHIR_DAR'] as const;
const VALID_SECTORS = ['RESIDENTIAL', 'COMMERCIAL', 'LAND', 'VEHICLE'] as const;

function sanitizeUser(user: any) {
    const { passwordHash, ...rest } = user;
    return rest;
}

export const checkEmail = async (req: Request, res: Response) => {
    try {
        const { email } = req.query;
        if (!email) {
            return res.status(400).json({ error: 'Email is required' });
        }

        const user = await prisma.user.findUnique({
            where: { email: String(email).trim().toLowerCase() },
            select: { id: true }
        });

        return res.json({ exists: Boolean(user) });
    } catch (error: any) {
        console.error('Check email error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

export const getUsers = async (req: Request, res: Response) => {
    try {
        const users = await prisma.user.findMany({
            orderBy: { createdAt: 'desc' },
            include: {
                wallet: {
                    select: { balance: true, freeUnlocksRemaining: true }
                }
            }
        });

        return res.json(users.map(sanitizeUser));
    } catch (error: any) {
        console.error('Error fetching users:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * Returns a broker's privacy-safe public profile badge (hides raw phone/email).
 * GET /api/user/:id
 */
export const getUserById = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const broker = await prisma.user.findUnique({
            where: { id },
            select: {
                id: true,
                name: true,
                role: true,
                operatingCity: true,
                operatingZones: true,
                sectors: true,
                trustScore: true,
                isVerified: true,
                profileImage: true,
                aboutMe: true,
                createdAt: true,
                _count: {
                    select: {
                        listings: { where: { status: 'ACTIVE' } },
                        unlockedByOthers: true
                    }
                }
            }
        });

        if (!broker) {
            return res.status(404).json({ error: 'Broker not found' });
        }

        return res.json(broker);
    } catch (error: any) {
        console.error('Error fetching broker profile:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

export const getCurrentUser = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.id;
        if (!userId) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const user = await prisma.user.findUnique({
            where: { id: userId },
            include: {
                wallet: true,
                _count: {
                    select: {
                        listings: { where: { status: 'ACTIVE' } },
                        unlockedContacts: true,
                        unlockedByOthers: true
                    }
                }
            }
        });

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        return res.json(sanitizeUser(user));
    } catch (error: any) {
        console.error('Error fetching current user:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

export const updateCurrentUser = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.id;
        if (!userId) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const {
            name,
            profileImage,
            email,
            phoneNumber,
            operatingCity,
            operatingZones,
            sectors,
            aboutMe,
            currentPassword,
            newPassword
        } = req.body;

        const updateData: any = {};

        if (name && typeof name === 'string' && name.trim().length >= 2) {
            updateData.name = name.trim();
        }
        if (profileImage !== undefined && profileImage !== '[object Object]') {
            updateData.profileImage = profileImage;
        }
        if ((req as any).file) {
            updateData.profileImage = (req as any).file.path;
        }
        if (email !== undefined) {
            updateData.email = email ? String(email).trim().toLowerCase() : null;
        }
        if (aboutMe !== undefined) {
            updateData.aboutMe = aboutMe ? String(aboutMe).trim() : null;
        }

        if (phoneNumber !== undefined) {
            const normalized = normalizeEthiopianPhone(phoneNumber);
            if (!normalized) {
                return res.status(400).json({ error: 'Invalid Ethiopian phone number format.' });
            }
            updateData.phoneNumber = normalized;
        }

        if (operatingCity !== undefined) {
            const normalizedCity = String(operatingCity).toUpperCase();
            if (!(VALID_CITIES as readonly string[]).includes(normalizedCity)) {
                return res.status(400).json({ error: 'operatingCity must be ADDIS_ABABA or BAHIR_DAR.' });
            }
            updateData.operatingCity = normalizedCity;
        }

        if (Array.isArray(operatingZones)) {
            updateData.operatingZones = operatingZones.map(z => String(z).trim()).filter(Boolean);
        }

        if (Array.isArray(sectors)) {
            const validSectors = sectors
                .map(s => String(s).toUpperCase())
                .filter(s => (VALID_SECTORS as readonly string[]).includes(s));
            updateData.sectors = validSectors;
        }

        if (newPassword) {
            if (!currentPassword) {
                return res.status(400).json({ error: 'Current password is required to set a new password.' });
            }

            const userRecord = await prisma.user.findUnique({ where: { id: userId } });
            if (!userRecord || !userRecord.passwordHash) {
                return res.status(404).json({ error: 'User not found.' });
            }

            const isPasswordValid = await bcrypt.compare(currentPassword, userRecord.passwordHash);
            if (!isPasswordValid) {
                return res.status(401).json({ error: 'Current password is incorrect.' });
            }

            if (String(newPassword).length < 6) {
                return res.status(400).json({ error: 'New password must be at least 6 characters.' });
            }

            updateData.passwordHash = await bcrypt.hash(String(newPassword), 10);
        }

        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: updateData,
            include: { wallet: true }
        });

        return res.json(sanitizeUser(updatedUser));
    } catch (error: any) {
        console.error('Error updating current user:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

/**
 * Admin toggle broker verification badge (isVerified)
 * PATCH /api/user/:id/verify
 */
export const verifyUser = async (req: AuthRequest, res: Response) => {
    try {
        const { id } = req.params;
        const { isVerified } = req.body;

        const user = await prisma.user.update({
            where: { id },
            data: { isVerified: Boolean(isVerified) }
        });

        await prisma.notification.create({
            data: {
                userId: id,
                title: user.isVerified ? '✅ Broker Profile Verified' : '⚠️ Verification Status Updated',
                message: user.isVerified
                    ? 'Your broker profile has been verified by the administration team.'
                    : 'Your verified broker badge was revoked by an administrator.',
                type: 'SYSTEM',
                link: '/profile'
            }
        });

        return res.json(sanitizeUser(user));
    } catch (error: any) {
        console.error('Error verifying broker:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};
