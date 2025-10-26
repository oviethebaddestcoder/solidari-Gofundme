import { Router } from 'express';
import * as commentController from '@/controllers/comments.controller';
import { authenticate } from '@/middleware/auth';

const router = Router();

// Public routes
router.get('/campaign/:campaignId', commentController.getCampaignComments);

// Protected routes
router.post('/', authenticate, commentController.createComment);
router.patch('/:id', authenticate, commentController.updateComment);
router.delete('/:id', authenticate, commentController.deleteComment);

export default router;