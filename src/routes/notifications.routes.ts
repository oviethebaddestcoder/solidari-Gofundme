import { Router } from 'express';
import * as notificationController from '@/controllers/notifications.controller';
import { authenticate } from '@/middleware/auth';

const router = Router();

// All routes are protected
router.get('/', authenticate, notificationController.getMyNotifications);
router.get('/unread-count', authenticate, notificationController.getUnreadCount);
router.patch('/:id/read', authenticate, notificationController.markAsRead);
router.patch('/read-all', authenticate, notificationController.markAllAsRead);
router.delete('/:id', authenticate, notificationController.deleteNotification);

export default router;