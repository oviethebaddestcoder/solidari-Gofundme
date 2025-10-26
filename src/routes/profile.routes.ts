import { Router } from 'express';
import * as profileController from '@/controllers/profile.controller';
import { authenticate } from '@/middleware/auth';
import { uploadSingle } from '@/config/multer';

const router = Router();

// Public routes
router.get('/:id', profileController.getProfile);

// Protected routes
router.patch(
  '/me',
  authenticate,
  uploadSingle('avatar'),
  profileController.updateProfile
);

router.post(
  '/me/avatar',
  authenticate,
  uploadSingle('avatar'),
  profileController.uploadAvatar
);

export default router;