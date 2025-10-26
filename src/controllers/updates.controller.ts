import { Response } from 'express';
import { supabase } from '@/config/supabase';
import { AuthRequest } from '@/middleware/auth';
import { sendSuccess, sendError, sendPaginated } from '@/utils/responses';
import { createImpactUpdateSchema, paginationSchema } from '@/utils/validators';
import { notificationService } from '@/services/notification.service';
import { storageService } from '@/services/storage.service';

export const createImpactUpdate = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;

    // Parse body data
    const validatedData = createImpactUpdateSchema.parse({
      ...req.body,
    });

    // Check if user is the campaign creator
    const { data: campaign, error: campaignError } = await supabase
      .from('campaigns')
      .select('creator_id, title')
      .eq('id', validatedData.campaign_id)
      .single();

    if (campaignError || !campaign) {
      return sendError(res, 'Campaign not found', 404);
    }

    if (campaign.creator_id !== userId) {
      return sendError(res, 'Only campaign creator can post updates', 403);
    }

    let mediaUrl: string | undefined;
    let mediaType: 'image' | 'video' | undefined;

    // Handle media upload if file exists
    if (req.file) {
      const validation = storageService.validateFileType(req.file.mimetype);
      
      if (!validation.valid || !validation.type) {
        return sendError(res, 'Invalid file type', 400);
      }

      try {
        const uploadResult = await storageService.uploadUpdateMedia(
          req.file,
          validatedData.campaign_id
        );
        mediaUrl = uploadResult.url;
        mediaType = validation.type;
      } catch (uploadError: any) {
        console.error('Media upload error:', uploadError);
        return sendError(res, 'Failed to upload media', 500);
      }
    }

    // Create impact update
    const { data: update, error: updateError } = await supabase
      .from('impact_updates')
      .insert({
        campaign_id: validatedData.campaign_id,
        creator_id: userId,
        caption: validatedData.caption,
        media_url: mediaUrl || null,
        media_type: mediaType || null,
      })
      .select()
      .single();

    if (updateError) {
      return sendError(res, updateError.message, 400);
    }

    // Notify all sponsors
    await notificationService.notifyImpactUpdate(
      validatedData.campaign_id,
      campaign.title,
      update.id
    );

    return sendSuccess(res, update, 'Impact update created successfully', 201);
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return sendError(res, 'Validation failed', 400, error.errors);
    }
    console.error('Create impact update error:', error);
    return sendError(res, 'Failed to create impact update', 500);
  }
};

export const getCampaignUpdates = async (req: AuthRequest, res: Response) => {
  try {
    const { campaignId } = req.params;
    const { page, limit } = paginationSchema.parse(req.query);

    const from = (page - 1) * limit;
    const to = from + limit - 1;

    const { data, error, count } = await supabase
      .from('impact_updates')
      .select(
        `
        *,
        creator:profiles!impact_updates_creator_id_fkey(id, full_name, avatar_url)
      `,
        { count: 'exact' }
      )
      .eq('campaign_id', campaignId)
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
      'Impact updates retrieved successfully'
    );
  } catch (error) {
    console.error('Get campaign updates error:', error);
    return sendError(res, 'Failed to get updates', 500);
  }
};

export const deleteImpactUpdate = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    // Check ownership
    const { data: update, error } = await supabase
      .from('impact_updates')
      .select('creator_id')
      .eq('id', id)
      .single();

    if (error || !update) {
      return sendError(res, 'Update not found', 404);
    }

    if (update.creator_id !== userId && req.user!.role !== 'admin') {
      return sendError(res, 'Unauthorized to delete this update', 403);
    }

    // Delete update
    await supabase.from('impact_updates').delete().eq('id', id);

    return sendSuccess(res, null, 'Impact update deleted successfully');
  } catch (error) {
    console.error('Delete impact update error:', error);
    return sendError(res, 'Failed to delete update', 500);
  }
};