import { Response } from 'express';
import { supabase } from '@/config/supabase';
import { AuthRequest } from '@/middleware/auth';
import { sendSuccess, sendError, sendPaginated } from '@/utils/responses';
import { createCommentSchema, paginationSchema } from '@/utils/validators';

export const createComment = async (req: AuthRequest, res: Response) => {
  try {
    const validatedData = createCommentSchema.parse(req.body);
    const userId = req.user!.id;

    // Check if campaign exists
    const { data: campaign, error: campaignError } = await supabase
      .from('campaigns')
      .select('id')
      .eq('id', validatedData.campaign_id)
      .single();

    if (campaignError || !campaign) {
      return sendError(res, 'Campaign not found', 404);
    }

    // If replying to a comment, verify parent exists
    if (validatedData.parent_id) {
      const { data: parent, error: parentError } = await supabase
        .from('comments')
        .select('id')
        .eq('id', validatedData.parent_id)
        .single();

      if (parentError || !parent) {
        return sendError(res, 'Parent comment not found', 404);
      }
    }

    // Create comment
    const { data: comment, error: commentError } = await supabase
      .from('comments')
      .insert({
        campaign_id: validatedData.campaign_id,
        user_id: userId,
        parent_id: validatedData.parent_id || null,
        content: validatedData.content,
      })
      .select(
        `
        *,
        user:profiles!comments_user_id_fkey(id, full_name, avatar_url)
      `
      )
      .single();

    if (commentError) {
      return sendError(res, commentError.message, 400);
    }

    return sendSuccess(res, comment, 'Comment created successfully', 201);
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return sendError(res, 'Validation failed', 400, error.errors);
    }
    console.error('Create comment error:', error);
    return sendError(res, 'Failed to create comment', 500);
  }
};

export const getCampaignComments = async (req: AuthRequest, res: Response) => {
  try {
    const { campaignId } = req.params;
    const { page, limit } = paginationSchema.parse(req.query);

    const from = (page - 1) * limit;
    const to = from + limit - 1;

    // Get top-level comments (no parent)
    const { data, error, count } = await supabase
      .from('comments')
      .select(
        `
        *,
        user:profiles!comments_user_id_fkey(id, full_name, avatar_url)
      `,
        { count: 'exact' }
      )
      .eq('campaign_id', campaignId)
      .is('parent_id', null)
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      return sendError(res, error.message, 400);
    }

    // For each top-level comment, get replies
    const commentsWithReplies = await Promise.all(
      (data || []).map(async (comment) => {
        const { data: replies } = await supabase
          .from('comments')
          .select(
            `
            *,
            user:profiles!comments_user_id_fkey(id, full_name, avatar_url)
          `
          )
          .eq('parent_id', comment.id)
          .order('created_at', { ascending: true });

        return {
          ...comment,
          replies: replies || [],
        };
      })
    );

    return sendPaginated(
      res,
      commentsWithReplies,
      page,
      limit,
      count || 0,
      'Comments retrieved successfully'
    );
  } catch (error) {
    console.error('Get campaign comments error:', error);
    return sendError(res, 'Failed to get comments', 500);
  }
};

export const updateComment = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { content } = req.body;
    const userId = req.user!.id;

    if (!content || content.trim().length === 0) {
      return sendError(res, 'Comment content is required', 400);
    }

    // Check ownership
    const { data: comment, error } = await supabase
      .from('comments')
      .select('user_id')
      .eq('id', id)
      .single();

    if (error || !comment) {
      return sendError(res, 'Comment not found', 404);
    }

    if (comment.user_id !== userId) {
      return sendError(res, 'Unauthorized to update this comment', 403);
    }

    // Update comment
    const { data: updated, error: updateError } = await supabase
      .from('comments')
      .update({ content })
      .eq('id', id)
      .select(
        `
        *,
        user:profiles!comments_user_id_fkey(id, full_name, avatar_url)
      `
      )
      .single();

    if (updateError) {
      return sendError(res, updateError.message, 400);
    }

    return sendSuccess(res, updated, 'Comment updated successfully');
  } catch (error) {
    console.error('Update comment error:', error);
    return sendError(res, 'Failed to update comment', 500);
  }
};

export const deleteComment = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    // Check ownership
    const { data: comment, error } = await supabase
      .from('comments')
      .select('user_id')
      .eq('id', id)
      .single();

    if (error || !comment) {
      return sendError(res, 'Comment not found', 404);
    }

    if (comment.user_id !== userId && req.user!.role !== 'admin') {
      return sendError(res, 'Unauthorized to delete this comment', 403);
    }

    // Delete comment (replies will cascade delete)
    await supabase.from('comments').delete().eq('id', id);

    return sendSuccess(res, null, 'Comment deleted successfully');
  } catch (error) {
    console.error('Delete comment error:', error);
    return sendError(res, 'Failed to delete comment', 500);
  }
};