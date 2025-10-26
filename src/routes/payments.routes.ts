import { Router } from 'express';
import * as paymentController from '@/controllers/payments.controller';
import { authenticate } from '@/middleware/auth';
import { paymentLimiter } from '@/middleware/rateLimit';

const router = Router();

// Protected routes
router.post('/initialize', authenticate, paymentLimiter, paymentController.initializePayment);
router.get('/verify/:reference', authenticate, paymentController.verifyPayment);
router.get('/banks', authenticate, paymentController.getBankList);
router.post('/resolve-account', authenticate, paymentController.resolveAccountNumber);

// Webhook (no auth - secured by Paystack signature)
router.post('/webhook', paymentController.paystackWebhook);

export default router;