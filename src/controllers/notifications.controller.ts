import { Response } from 'express';
import { supabase } from '@/config/supabase';
import { AuthRequest } from '@/middleware/auth';
import { sendSuccess, sendError, sendPaginated } from '@/utils/responses';
import { paginationSchema } from '@/utils/validators';

export const getMyNotifications = async (req: AuthRequest, res: Response) => {
  try {
    const { page, limit } = paginationSchema.parse(req.query);
    const userId = req.user!.id;

    const from = (page - 1) * limit;
    const to = from + limit - 1;

    const { data, error, count } = await supabase
      .from('notifications')
      .select('*', { count: 'exact' })
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      return sendError(res, error.message, 400);
    }

    return sendPaginated(
      res,
      data || [],
      page,
      limit,
      count || 0,
      'Notifications retrieved successfully'
    );
  } catch (error) {
    console.error('Get my notifications error:', error);
    return sendError(res, 'Failed to get notifications', 500);
  }
};

export const getUnreadCount = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;

    const { count, error } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('is_read', false);

    if (error) {
      return sendError(res, error.message, 400);
    }

    return sendSuccess(res, { unread_count: count || 0 }, 'Unread count retrieved');
  } catch (error) {
    console.error('Get unread count error:', error);
    return sendError(res, 'Failed to get unread count', 500);
  }
};

export const markAsRead = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    // Verify ownership
    const { data: notification, error: checkError } = await supabase
      .from('notifications')
      .select('user_id')
      .eq('id', id)
      .single();

    if (checkError || !notification) {
      return sendError(res, 'Notification not found', 404);
    }

    if (notification.user_id !== userId) {
      return sendError(res, 'Unauthorized', 403);
    }

    // Mark as read
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', id);

    if (error) {
      return sendError(res, error.message, 400);
    }

    return sendSuccess(res, null, 'Notification marked as read');
  } catch (error) {
    console.error('Mark as read error:', error);
    return sendError(res, 'Failed to mark notification as read', 500);
  }
};

export const markAllAsRead = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;

    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', userId)
      .eq('is_read', false);

    if (error) {
      return sendError(res, error.message, 400);
    }

    return sendSuccess(res, null, 'All notifications marked as read');
  } catch (error) {
    console.error('Mark all as read error:', error);
    return sendError(res, 'Failed to mark all notifications as read', 500);
  }
};

export const deleteNotification = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    // Verify ownership
    const { data: notification, error: checkError } = await supabase
      .from('notifications')
      .select('user_id')
      .eq('id', id)
      .single();

    if (checkError || !notification) {
      return sendError(res, 'Notification not found', 404);
    }

    if (notification.user_id !== userId) {
      return sendError(res, 'Unauthorized', 403);
    }

    // Delete notification
    const { error } = await supabase.from('notifications').delete().eq('id', id);

    if (error) {
      return sendError(res, error.message, 400);
    }

    return sendSuccess(res, null, 'Notification deleted successfully');
  } catch (error) {
    console.error('Delete notification error:', error);
    return sendError(res, 'Failed to delete notification', 500);
  }
};