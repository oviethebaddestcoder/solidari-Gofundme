import { Router } from 'express';
import * as campaignController from '@/controllers/campaigns.controller';
import { authenticate } from '@/middleware/auth';
import { uploadSingle } from '@/config/multer';

const router = Router();

// Public routes
router.get('/', campaignController.getCampaigns);
router.get('/:id', campaignController.getCampaignById);
router.get('/:id/sponsors', campaignController.getCampaignSponsors);
router.get('/:id/stats', campaignController.getCampaignStats);

// Protected routes (WITH FILE UPLOAD)
router.post('/', authenticate, uploadSingle('media'), campaignController.createCampaign);
router.patch('/:id', authenticate, uploadSingle('media'), campaignController.updateCampaign);
router.delete('/:id', authenticate, campaignController.deleteCampaign);
router.post('/:id/share', authenticate, campaignController.incrementShareCount);

export default router;