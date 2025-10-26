import { Router } from 'express';
import * as sponsorshipController from '@/controllers/sponsorships.controller';
import { authenticate } from '@/middleware/auth';

const router = Router();

// Protected routes
router.post('/', authenticate, sponsorshipController.createSponsorship);
router.get('/my-sponsorships', authenticate, sponsorshipController.getMySponsorships);
router.get('/:id', authenticate, sponsorshipController.getSponsorshipById);

export default router;