import { Router } from 'express';
import * as withdrawalController from '@/controllers/withdrawals.controller';
import { authenticate } from '@/middleware/auth';

const router = Router();

// Protected routes
router.post('/', authenticate, withdrawalController.createWithdrawal);
router.get('/', authenticate, withdrawalController.getMyWithdrawals);
router.get('/:id', authenticate, withdrawalController.getWithdrawalById);

export default router;