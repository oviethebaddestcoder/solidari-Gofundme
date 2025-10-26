import { Router } from 'express';
import * as adminController from '@/controllers/admin.controller';
import { authenticate, authorize } from '@/middleware/auth';

const router = Router();

// All routes require admin role
router.use(authenticate, authorize('admin'));

// Campaign management
router.get('/campaigns', adminController.getAllCampaigns);
router.patch('/campaigns/:id/approve', adminController.approveCampaign);
router.patch('/campaigns/:id/reject', adminController.rejectCampaign);
router.patch('/campaigns/:id/pause', adminController.pauseCampaign);

// User management
router.get('/users', adminController.getAllUsers);
router.patch('/users/:id/ban', adminController.banUser);
router.patch('/users/:id/unban', adminController.unbanUser);
router.patch('/users/:id/verify', adminController.verifyUser);

// Analytics
router.get('/analytics', adminController.getAnalytics);
router.get('/analytics/campaigns', adminController.getCampaignAnalytics);
router.get('/analytics/revenue', adminController.getRevenueAnalytics);

// Withdrawals
router.get('/withdrawals', adminController.getAllWithdrawals);
router.patch('/withdrawals/:id/process', adminController.processWithdrawal);

export default router;