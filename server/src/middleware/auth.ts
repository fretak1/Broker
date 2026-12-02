import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { auth } from "../lib/auth.js";

const JWT_SECRET = process.env.JWT_SECRET || 'delalanetwork_default_secret_key_2026';

export interface AuthRequest extends Request {
    user?: {
        id: string;
        email?: string | null;
        role: string;
        name: string;
        phoneNumber?: string;
    };
    session?: any;
}

const hasBetterAuthCookie = (req: Request) => {
    const cookieHeader = req.headers.cookie;
    if (!cookieHeader) {
        return false;
    }

    return cookieHeader
        .split(';')
        .some(cookie => cookie.trim().startsWith('better-auth'));
};

/**
 * Universal Authenticate Middleware
 * Supports:
 * 1. Bearer JWT Token in Authorization header (Primary for Mobile, API, Telegram Sync)
 * 2. BetterAuth Session Cookie (for Next.js web sessions)
 */
export const authenticate = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
        // 1. Check for Bearer JWT token in Authorization header
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
            const token = authHeader.substring(7).trim();
            try {
                const decoded = jwt.verify(token, JWT_SECRET) as any;
                req.user = {
                    id: decoded.id,
                    email: decoded.email || null,
                    role: decoded.role || 'BROKER',
                    name: decoded.name || '',
                    phoneNumber: decoded.phoneNumber
                };
                return next();
            } catch (err) {
                return res.status(401).json({ error: 'Unauthorized: Invalid or expired access token' });
            }
        }

        // 2. Fallback to BetterAuth session cookie
        const session = await auth.api.getSession({
            headers: req.headers as any
        });

        if (!session) {
            return res.status(401).json({ error: 'Unauthorized: No active session or token provided' });
        }

        req.session = session.session;
        req.user = {
            id: session.user.id,
            email: session.user.email,
            role: (session.user.role as string) || 'BROKER',
            name: session.user.name,
            phoneNumber: (session.user as any).phoneNumber
        };
        next();
    } catch (error) {
        console.error("Auth middleware error:", error);
        return res.status(500).json({ error: 'Authentication internal error' });
    }
};

/**
 * Optional Authentication: Populates req.user if token is present, but doesn't block unauthenticated requests.
 */
export const optionalAuthenticate = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
            const token = authHeader.substring(7).trim();
            try {
                const decoded = jwt.verify(token, JWT_SECRET) as any;
                req.user = {
                    id: decoded.id,
                    email: decoded.email || null,
                    role: decoded.role || 'BROKER',
                    name: decoded.name || '',
                    phoneNumber: decoded.phoneNumber
                };
                return next();
            } catch {
                // If invalid token, proceed without user
                return next();
            }
        }

        if (hasBetterAuthCookie(req)) {
            const session = await auth.api.getSession({
                headers: req.headers as any
            });

            if (session) {
                req.session = session.session;
                req.user = {
                    id: session.user.id,
                    email: session.user.email,
                    role: session.user.role as string,
                    name: session.user.name,
                    phoneNumber: (session.user as any).phoneNumber
                };
            }
        }
        next();
    } catch {
        next();
    }
};

/**
 * Require Broker or Admin role
 */
export const authenticateBroker = async (req: AuthRequest, res: Response, next: NextFunction) => {
    await authenticate(req, res, () => {
        const role = req.user?.role?.toUpperCase();
        if (role !== 'BROKER' && role !== 'ADMIN') {
            return res.status(403).json({ error: 'Forbidden: Broker access required' });
        }
        next();
    });
};

/**
 * Require Admin role
 */
export const isAdmin = (req: AuthRequest, res: Response, next: NextFunction) => {
    if (req.user?.role?.toUpperCase() !== 'ADMIN') {
        return res.status(403).json({ error: 'Forbidden: Admin access only' });
    }
    next();
};
