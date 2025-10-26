import { Router } from 'express';
import * as reactionController from '@/controllers/reactions.controller';
import { authenticate } from '@/middleware/auth';

const router = Router();

// Protected routes
router.post('/', authenticate, reactionController.toggleReaction);
router.get('/campaign/:campaignId', reactionController.getCampaignReactions);

export default router;