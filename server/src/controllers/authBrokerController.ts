import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import prisma from '../lib/prisma.js';
import { normalizeEthiopianPhone } from '../utils/phoneUtils.js';

const JWT_SECRET = process.env.JWT_SECRET || 'delalanetwork_default_secret_key_2026';

// Helper to sanitize broker object (strip passwordHash)
function sanitizeBroker(user: any) {
    const { passwordHash, ...rest } = user;
    return rest;
}

/**
 * Register a new Ethiopian Broker
 * POST /api/auth/register-broker
 */
export async function registerBroker(req: Request, res: Response) {
    try {
        const {
            name,
            phoneNumber,
            password,
            operatingCity,
            operatingZones = [],
            sectors = [],
            email,
            aboutMe
        } = req.body;

        // 1. Validate required fields
        if (!name || typeof name !== 'string' || name.trim().length < 2) {
            return res.status(400).json({ error: 'Full name is required (minimum 2 characters).' });
        }

        if (!password || typeof password !== 'string' || password.length < 6) {
            return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
        }

        // 2. Validate & normalize Ethiopian phone number
        const normalizedPhone = normalizeEthiopianPhone(phoneNumber);
        if (!normalizedPhone) {
            return res.status(400).json({
                error: 'Invalid Ethiopian phone number. Must be valid Ethio Telecom (09...) or Safaricom (07...).'
            });
        }

        // 3. Validate operating city
        const validCities = ['ADDIS_ABABA', 'BAHIR_DAR'];
        const city = operatingCity ? operatingCity.toUpperCase() : 'ADDIS_ABABA';
        if (!validCities.includes(city)) {
            return res.status(400).json({
                error: `Operating city must be either 'ADDIS_ABABA' or 'BAHIR_DAR'. Received: ${operatingCity}`
            });
        }

        // 4. Check if phone number already exists
        const existing = await prisma.user.findUnique({
            where: { phoneNumber: normalizedPhone }
        });
        if (existing) {
            return res.status(400).json({
                error: 'A broker with this phone number is already registered. Please log in.'
            });
        }

        // 5. Check if email already exists (if provided)
        if (email && email.trim()) {
            const existingEmail = await prisma.user.findUnique({
                where: { email: email.trim().toLowerCase() }
            });
            if (existingEmail) {
                return res.status(400).json({ error: 'This email is already associated with another account.' });
            }
        }

        // 6. Hash password
        const passwordHash = await bcrypt.hash(password, 10);

        // 7. Get free trial unlocks from SystemConfig (default: 5)
        const config = await prisma.systemConfig.findUnique({ where: { id: 'default' } });
        const initialFreeUnlocks = config?.freeTrialUnlocks ?? 5;

        // 8. Create Broker & Wallet in a single transaction
        const newBroker = await prisma.user.create({
            data: {
                name: name.trim(),
                phoneNumber: normalizedPhone,
                passwordHash,
                email: email?.trim() ? email.trim().toLowerCase() : null,
                role: 'BROKER',
                operatingCity: city as any,
                operatingZones: Array.isArray(operatingZones) ? operatingZones : [],
                sectors: Array.isArray(sectors) ? sectors : [],
                aboutMe: aboutMe || null,
                trustScore: 50, // Starting baseline reputation
                wallet: {
                    create: {
                        balance: 0,
                        freeUnlocksRemaining: initialFreeUnlocks
                    }
                }
            },
            include: {
                wallet: true
            }
        });

        // 9. Return success without token (Option B: User logs in manually)
        return res.status(201).json({
            success: true,
            message: 'Broker registered successfully. Please log in with your phone number and password.',
            broker: sanitizeBroker(newBroker)
        });
    } catch (error: any) {
        console.error('Error registering broker:', error);
        return res.status(500).json({ error: 'Internal server error during broker registration.' });
    }
}

/**
 * Login with Phone Number + Password
 * POST /api/auth/login-broker
 */
export async function loginBroker(req: Request, res: Response) {
    try {
        const { phoneNumber, password } = req.body;

        if (!phoneNumber || !password) {
            return res.status(400).json({ error: 'Phone number and password are required.' });
        }

        // 1. Normalize phone
        const normalizedPhone = normalizeEthiopianPhone(phoneNumber);
        if (!normalizedPhone) {
            return res.status(400).json({ error: 'Invalid Ethiopian phone number format.' });
        }

        // 2. Find broker
        const broker = await prisma.user.findUnique({
            where: { phoneNumber: normalizedPhone },
            include: { wallet: true }
        });

        if (!broker || !broker.passwordHash) {
            return res.status(401).json({ error: 'Invalid phone number or password.' });
        }

        // 3. Verify password
        const isMatch = await bcrypt.compare(password, broker.passwordHash);
        if (!isMatch) {
            return res.status(401).json({ error: 'Invalid phone number or password.' });
        }

        // 4. Generate JWT
        const token = jwt.sign(
            {
                id: broker.id,
                role: broker.role,
                phoneNumber: broker.phoneNumber,
                name: broker.name
            },
            JWT_SECRET,
            { expiresIn: '30d' }
        );

        return res.status(200).json({
            success: true,
            message: 'Logged in successfully',
            token,
            broker: sanitizeBroker(broker)
        });
    } catch (error: any) {
        console.error('Error logging in broker:', error);
        return res.status(500).json({ error: 'Internal server error during login.' });
    }
}

/**
 * Get Current Authenticated Broker Profile & Stats
 * GET /api/auth/me
 */
export async function getMe(req: any, res: Response) {
    try {
        const brokerId = req.user?.id;
        if (!brokerId) {
            return res.status(401).json({ error: 'Unauthorized: No broker context.' });
        }

        const broker = await prisma.user.findUnique({
            where: { id: brokerId },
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

        if (!broker) {
            return res.status(404).json({ error: 'Broker account not found.' });
        }

        return res.status(200).json({
            success: true,
            broker: sanitizeBroker(broker)
        });
    } catch (error: any) {
        console.error('Error fetching broker profile:', error);
        return res.status(500).json({ error: 'Internal server error fetching profile.' });
    }
}

/**
 * Cross-Platform Sync for External Telegram Bot
 * POST /api/auth/telegram-sync
 * Header: X-Telegram-Bot-Secret
 */
export async function telegramSync(req: Request, res: Response) {
    try {
        const botSecret = req.headers['x-telegram-bot-secret'];
        const configuredSecret = process.env.TELEGRAM_BOT_SECRET || 'broker_platform_telegram_secret_2026';

        if (!botSecret || botSecret !== configuredSecret) {
            return res.status(401).json({ error: 'Unauthorized: Invalid or missing Telegram bot secret.' });
        }

        const {
            telegramChatId,
            phoneNumber,
            name,
            telegramUsername,
            operatingCity
        } = req.body;

        if (!telegramChatId) {
            return res.status(400).json({ error: 'telegramChatId is required.' });
        }

        if (!phoneNumber) {
            return res.status(400).json({ error: 'phoneNumber is required (shared via Telegram Contact).' });
        }

        // 1. Normalize phone number
        const normalizedPhone = normalizeEthiopianPhone(phoneNumber);
        if (!normalizedPhone) {
            return res.status(400).json({ error: 'Invalid Ethiopian phone number provided by Telegram.' });
        }

        const city = (operatingCity && ['ADDIS_ABABA', 'BAHIR_DAR'].includes(operatingCity.toUpperCase()))
            ? operatingCity.toUpperCase()
            : 'ADDIS_ABABA';

        const chatIdStr = String(telegramChatId).trim();

        // 2. Check if a broker already exists with this phone number
        const existingBroker = await prisma.user.findUnique({
            where: { phoneNumber: normalizedPhone },
            include: { wallet: true }
        });

        if (existingBroker) {
            // Broker already registered (e.g. on web or app) -> Link Telegram Chat ID
            const updatedBroker = await prisma.user.update({
                where: { id: existingBroker.id },
                data: {
                    telegramChatId: chatIdStr,
                    telegramUsername: telegramUsername ? String(telegramUsername).replace(/^@/, '') : existingBroker.telegramUsername
                },
                include: { wallet: true }
            });

            // Issue JWT for Telegram bot requests
            const token = jwt.sign(
                {
                    id: updatedBroker.id,
                    role: updatedBroker.role,
                    phoneNumber: updatedBroker.phoneNumber,
                    name: updatedBroker.name,
                    telegramChatId: updatedBroker.telegramChatId
                },
                JWT_SECRET,
                { expiresIn: '90d' }
            );

            return res.status(200).json({
                success: true,
                isNewUser: false,
                message: 'Existing broker account linked to Telegram successfully.',
                token,
                broker: sanitizeBroker(updatedBroker)
            });
        }

        // 3. Brand new broker joining from Telegram
        const config = await prisma.systemConfig.findUnique({ where: { id: 'default' } });
        const initialFreeUnlocks = config?.freeTrialUnlocks ?? 5;

        // Check if telegramChatId was previously assigned to another phone (edge case)
        const existingChatUser = await prisma.user.findUnique({
            where: { telegramChatId: chatIdStr }
        });
        if (existingChatUser) {
            // Unlink old reference to avoid unique constraint clash
            await prisma.user.update({
                where: { id: existingChatUser.id },
                data: { telegramChatId: null }
            });
        }

        const newBroker = await prisma.user.create({
            data: {
                name: (name && typeof name === 'string' && name.trim()) ? name.trim() : 'Telegram Broker',
                phoneNumber: normalizedPhone,
                telegramChatId: chatIdStr,
                telegramUsername: telegramUsername ? String(telegramUsername).replace(/^@/, '') : null,
                role: 'BROKER',
                operatingCity: city as any,
                trustScore: 50,
                wallet: {
                    create: {
                        balance: 0,
                        freeUnlocksRemaining: initialFreeUnlocks
                    }
                }
            },
            include: { wallet: true }
        });

        const token = jwt.sign(
            {
                id: newBroker.id,
                role: newBroker.role,
                phoneNumber: newBroker.phoneNumber,
                name: newBroker.name,
                telegramChatId: newBroker.telegramChatId
            },
            JWT_SECRET,
            { expiresIn: '90d' }
        );

        return res.status(201).json({
            success: true,
            isNewUser: true,
            message: 'New broker account created and verified via Telegram.',
            token,
            broker: sanitizeBroker(newBroker)
        });
    } catch (error: any) {
        console.error('Error during Telegram sync:', error);
        return res.status(500).json({ error: 'Internal server error during Telegram sync.' });
    }
}
