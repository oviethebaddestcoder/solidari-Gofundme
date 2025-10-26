import { Router } from 'express';
import * as updateController from '@/controllers/updates.controller';
import { authenticate } from '@/middleware/auth';
import { uploadSingle } from '@/config/multer';

const router = Router();

// Public routes
router.get('/campaign/:campaignId', updateController.getCampaignUpdates);

// Protected routes (WITH FILE UPLOAD)
router.post('/', authenticate, uploadSingle('media'), updateController.createImpactUpdate);
router.delete('/:id', authenticate, updateController.deleteImpactUpdate);

export default router;