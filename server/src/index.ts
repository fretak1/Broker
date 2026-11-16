import './env.js'; // Must be first — loads dotenv before any other module reads process.env
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import morgan from 'morgan';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer } from 'http';
import { initSocket } from './socket.js';
import { initCronJobs } from './services/cronService.js';
import fs from 'fs';

// Initialize Cron Jobs
initCronJobs();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const httpServer = createServer(app);
initSocket(httpServer);

const PORT = process.env.PORT || 5000;
const allowedOrigins = (process.env.CORS_ORIGINS ||
    'https://home-car-1uua.vercel.app, http://localhost:3000, http://127.0.0.1:3000,http://localhost:58967,http://127.0.0.1:58967')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);

const isLoopbackOrigin = (origin?: string) => {
    if (!origin) return true;

    try {
        const parsed = new URL(origin);
        return ['localhost', '127.0.0.1', '10.0.2.2'].includes(parsed.hostname);
    } catch {
        return false;
    }
};

const isAllowedOrigin = (origin?: string) => {
    if (!origin) return true;
    return allowedOrigins.includes(origin) || isLoopbackOrigin(origin);
};

// Ensure uploads folder exists
const uploadDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

// Middleware
// Middleware
app.use(
    cors({
        origin: (origin, callback) => {
            callback(null, isAllowedOrigin(origin));
        },
        methods: ['GET', 'POST', 'DELETE', 'PUT', 'PATCH', 'OPTIONS'],
        allowedHeaders: [
            "Content-Type",
            "Authorization",
            "Cache-Control",
            "Expires",
            "Pragma"
        ],
        credentials: true
    })
);

// BetterAuth must be before express.json() to handle its own body parsing if needed
import authRouter from './routes/authRoutes.js';
app.use('/api/auth', authRouter);

app.use(express.json());
app.use(morgan('dev'));

// Static files
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

// Routes
import userRoutes from './routes/userRoutes.js';
import propertyRoutes from './routes/propertyRoutes.js';
import applicationRoutes from './routes/applicationRoutes.js';
import leaseRoutes from './routes/leaseRoutes.js';
import maintenanceRoutes from './routes/maintenanceRoutes.js';
import transactionRoutes from './routes/transactionRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import favoriteRoutes from './routes/favoriteRoutes.js';
import uploadRoutes from './routes/uploadRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import reviewRoutes from './routes/reviewRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import feedbackRoutes from './routes/feedbackRoutes.js';

app.use('/api/user', userRoutes);
app.use('/api/properties', propertyRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/leases', leaseRoutes);
app.use('/api/maintenance', maintenanceRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/chats', chatRoutes);
app.use('/api/favorites', favoriteRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/feedback', feedbackRoutes);

app.get('/health', (req: Request, res: Response) => {
    res.json({ status: 'OK', service: 'HomeCar Backend' });
});

// Global Error Handler
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
    console.error('SERVER ERROR:', err);
    res.status(err.status || 500).json({
        error: err.message || 'Internal Server Error',
        details: err
    });
});

httpServer.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});
