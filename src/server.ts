import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import dotenv from 'dotenv';
import rateLimit from 'express-rate-limit';
import { errorHandler } from '@/middleware/errorHandler';

// Import routes
import authRoutes from '@/routes/auth.routes';
import campaignRoutes from '@/routes/campaigns.routes';
import sponsorshipRoutes from '@/routes/sponsorships.routes';
import paymentRoutes from '@/routes/payments.routes';
import withdrawalRoutes from '@/routes/withdrawals.routes';
import updateRoutes from '@/routes/updates.routes';
import commentRoutes from '@/routes/comments.routes';
import reactionRoutes from '@/routes/reactions.routes';
import notificationRoutes from '@/routes/notifications.routes';
import adminRoutes from '@/routes/admin.routes';
import profileRoutes from '@/routes/profile.routes';

dotenv.config();

const app: Application = express();
const PORT = process.env.PORT || 5000;

// MIDDLEWARE

// Security
app.use(helmet());

// CORS
app.use(
  cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true,
  })
);

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Logging
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Rate limiting
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000'), // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100'),
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api/', limiter);

// ROUTES

app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Solidari API is running',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
  });
});

app.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'Server is healthy',
    uptime: process.uptime(),
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/campaigns', campaignRoutes);
app.use('/api/sponsorships', sponsorshipRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/withdrawals', withdrawalRoutes);
app.use('/api/updates', updateRoutes);
app.use('/api/comments', commentRoutes);
app.use('/api/reactions', reactionRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/profiles', profileRoutes);

// ✅ FIXED: 404 Handler - Remove the '*' path parameter
app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found`,
  });
});

// Error Handler (must be last)
app.use(errorHandler);

// START SERVER

app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📝 Environment: ${process.env.NODE_ENV}`);
  console.log(`🌍 CORS enabled for: ${process.env.FRONTEND_URL}`);
});

export default app;