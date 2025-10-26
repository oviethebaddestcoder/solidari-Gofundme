import { Response } from 'express';
import { supabase } from '@/config/supabase';
import { AuthRequest } from '@/middleware/auth';
import { sendSuccess, sendError, sendPaginated } from '@/utils/responses';
import { createCampaignSchema, updateCampaignSchema, campaignFilterSchema, paginationSchema } from '@/utils/validators';
import { storageService } from '@/services/storage.service';


export const createCampaign = async (req: AuthRequest, res: Response) => {
  try {
    // Check if file was uploaded
    let mediaUrl: string | undefined;
    let mediaType: 'image' | 'video' | undefined;

    if (req.file) {
      const validation = storageService.validateFileType(req.file.mimetype);
      
      if (!validation.valid || !validation.type) {
        return sendError(res, 'Invalid file type', 400);
      }

      // For now, we'll create the campaign first, then upload
      // We need the campaign ID for the upload path
      mediaType = validation.type;
    }

    // Parse and validate request body
    const validatedData = createCampaignSchema.parse({
      ...req.body,
      goal_amount: parseFloat(req.body.goal_amount),
      challenge: req.body.challenge ? JSON.parse(req.body.challenge) : undefined,
    });

    // Create campaign
    const { data: campaign, error: campaignError } = await supabase
      .from('campaigns')
      .insert({
        creator_id: req.user!.id,
        ...validatedData,
        status: 'pending', // Admin approval required
      })
      .select()
      .single();

    if (campaignError) {
      return sendError(res, campaignError.message, 400);
    }

    // Upload media if file exists
    if (req.file && campaign) {
      try {
        const uploadResult = await storageService.uploadCampaignMedia(req.file, campaign.id);
        mediaUrl = uploadResult.url;

        // Update campaign with media URL
        await supabase
          .from('campaigns')
          .update({
            media_url: mediaUrl,
            media_type: mediaType,
          })
          .eq('id', campaign.id);

        campaign.media_url = mediaUrl;
        campaign.media_type = mediaType!;
      } catch (uploadError: any) {
        console.error('Media upload error:', uploadError);
        // Campaign is created but media upload failed
        // You can decide to delete campaign or continue
      }
    }

    // Create challenge if provided
    if (validatedData.challenge && campaign) {
      const { error: challengeError } = await supabase
        .from('challenges')
        .insert({
          campaign_id: campaign.id,
          ...validatedData.challenge,
        });

      if (challengeError) {
        console.error('Challenge creation error:', challengeError);
      }
    }

    return sendSuccess(res, campaign, 'Campaign created successfully', 201);
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return sendError(res, 'Validation failed', 400, error.errors);
    }
    console.error('Create campaign error:', error);
    return sendError(res, 'Failed to create campaign', 500);
  }
};

export const updateCampaign = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    
    // Check ownership
    const { data: campaign } = await supabase
      .from('campaigns')
      .select('creator_id, media_url')
      .eq('id', id)
      .single();

    if (!campaign) {
      return sendError(res, 'Campaign not found', 404);
    }

    if (campaign.creator_id !== req.user!.id && req.user!.role !== 'admin') {
      return sendError(res, 'Unauthorized to update this campaign', 403);
    }

    const validatedData = updateCampaignSchema.parse(req.body);

    // Handle media upload if new file provided
    if (req.file) {
      const validation = storageService.validateFileType(req.file.mimetype);
      
      if (!validation.valid || !validation.type) {
        return sendError(res, 'Invalid file type', 400);
      }

      try {
        // Delete old media if exists
        if (campaign.media_url) {
          // Extract path from URL (assuming Supabase URL structure)
          const oldPath = campaign.media_url.split('/').slice(-2).join('/');
          await storageService.deleteCampaignMedia(oldPath);
        }

        // Upload new media
        const uploadResult = await storageService.uploadCampaignMedia(req.file, id);
        validatedData.media_url = uploadResult.url;
      } catch (uploadError: any) {
        console.error('Media upload error:', uploadError);
        return sendError(res, 'Failed to upload media', 500);
      }
    }

    // Update campaign
    const { data, error } = await supabase
      .from('campaigns')
      .update(validatedData)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return sendError(res, error.message, 400);
    }

    return sendSuccess(res, data, 'Campaign updated successfully');
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return sendError(res, 'Validation failed', 400, error.errors);
    }
    console.error('Update campaign error:', error);
    return sendError(res, 'Failed to update campaign', 500);
  }
};

export const deleteCampaign = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    // Check ownership
    const { data: campaign } = await supabase
      .from('campaigns')
      .select('creator_id, current_amount')
      .eq('id', id)
      .single();

    if (!campaign) {
      return sendError(res, 'Campaign not found', 404);
    }

    if (campaign.creator_id !== req.user!.id && req.user!.role !== 'admin') {
      return sendError(res, 'Unauthorized to delete this campaign', 403);
    }

    if (campaign.current_amount > 0) {
      return sendError(res, 'Cannot delete campaign with existing sponsorships', 400);
    }

    const { error } = await supabase
      .from('campaigns')
      .delete()
      .eq('id', id);

    if (error) {
      return sendError(res, error.message, 400);
    }

    return sendSuccess(res, null, 'Campaign deleted successfully');
  } catch (error) {
    console.error('Delete campaign error:', error);
    return sendError(res, 'Failed to delete campaign', 500);
  }
};

export const getCampaignSponsors = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { page, limit } = paginationSchema.parse(req.query);

    const from = (page - 1) * limit;
    const to = from + limit - 1;

    const { data, error, count } = await supabase
      .from('sponsorships')
      .select(`
        *,
        sponsor:profiles!sponsorships_sponsor_id_fkey(id, full_name, avatar_url)
      `, { count: 'exact' })
      .eq('campaign_id', id)
      .eq('payment_status', 'completed')
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      return sendError(res, error.message, 400);
    }

    // Filter out anonymous sponsors
    const sponsors = (data || []).map((s: any) => ({
      ...s,
      sponsor: s.is_anonymous ? null : s.sponsor,
    }));

    return sendPaginated(res, sponsors, page, limit, count || 0, 'Sponsors retrieved successfully');
  } catch (error) {
    console.error('Get campaign sponsors error:', error);
    return sendError(res, 'Failed to get sponsors', 500);
  }
};

export const getCampaignStats = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const { data: campaign, error } = await supabase
      .from('campaigns')
      .select('goal_amount, current_amount, sponsor_count, views_count, shares_count, created_at')
      .eq('id', id)
      .single();

    if (error || !campaign) {
      return sendError(res, 'Campaign not found', 404);
    }

    const progress = (campaign.current_amount / campaign.goal_amount) * 100;
    const daysActive = Math.floor(
      (Date.now() - new Date(campaign.created_at).getTime()) / (1000 * 60 * 60 * 24)
    );

    return sendSuccess(res, {
      ...campaign,
      progress_percentage: Math.min(progress, 100).toFixed(2),
      days_active: daysActive,
      average_sponsorship: campaign.sponsor_count > 0 
        ? (campaign.current_amount / campaign.sponsor_count).toFixed(2)
        : 0,
    }, 'Campaign stats retrieved successfully');
  } catch (error) {
    console.error('Get campaign stats error:', error);
    return sendError(res, 'Failed to get stats', 500);
  }
};

export const incrementShareCount = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const { data, error } = await supabase
      .from('campaigns')
      .select('shares_count')
      .eq('id', id)
      .single();

    if (error || !data) {
      return sendError(res, 'Campaign not found', 404);
    }

    await supabase
      .from('campaigns')
      .update({ shares_count: data.shares_count + 1 })
      .eq('id', id);

    return sendSuccess(res, null, 'Share count incremented');
  } catch (error) {
    console.error('Increment share count error:', error);
    return sendError(res, 'Failed to increment share count', 500);
  }
};


export const getCampaigns = async (req: AuthRequest, res: Response) => {
  try {
    const { page, limit } = paginationSchema.parse(req.query);
    const filters = campaignFilterSchema.parse(req.query) as any;

    const from = (page - 1) * limit;
    const to = from + limit - 1;

    let query = supabase
      .from('campaigns')
      .select(`
        *,
        creator:profiles!campaigns_creator_id_fkey(id, full_name, avatar_url),
        challenges(*)
      `, { count: 'exact' });

    // Apply filters
    if (filters.status) {
      query = query.eq('status', filters.status);
    }

    if (filters.category) {
      query = query.eq('category', filters.category);
    }

    if (filters.creator_id) {
      query = query.eq('creator_id', filters.creator_id);
    }

    if (filters.search) {
      query = query.or(`title.ilike.%${filters.search}%,description.ilike.%${filters.search}%`);
    }

    if (filters.min_amount) {
      query = query.gte('goal_amount', filters.min_amount);
    }

    if (filters.max_amount) {
      query = query.lte('goal_amount', filters.max_amount);
    }

    // Sorting
    const sortBy = filters.sort_by || 'created_at';
    const sortOrder = filters.sort_order || 'desc';
    query = query.order(sortBy, { ascending: sortOrder === 'asc' });

    // Pagination
    query = query.range(from, to);

    const { data, error, count } = await query;

    if (error) {
      return sendError(res, error.message, 400);
    }

    return sendPaginated(res, data || [], page, limit, count || 0, 'Campaigns retrieved successfully');
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return sendError(res, 'Validation failed', 400, error.errors);
    }
    console.error('Get campaigns error:', error);
    return sendError(res, 'Failed to get campaigns', 500);
  }
};

export const getCampaignById = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const { data: campaign, error } = await supabase
      .from('campaigns')
      .select(`
        *,
        creator:profiles!campaigns_creator_id_fkey(id, full_name, avatar_url, bio),
        challenges(*)
      `)
      .eq('id', id)
      .single();

    if (error || !campaign) {
      return sendError(res, 'Campaign not found', 404);
    }

    // Increment view count (optional - only if user is not the creator)
    if (!req.user || req.user.id !== campaign.creator_id) {
      await supabase
        .from('campaigns')
        .update({ views_count: (campaign.views_count || 0) + 1 })
        .eq('id', id);
    }

    // Calculate additional stats
    const progress = (campaign.current_amount / campaign.goal_amount) * 100;
    const daysActive = Math.floor(
      (Date.now() - new Date(campaign.created_at).getTime()) / (1000 * 60 * 60 * 24)
    );

    return sendSuccess(res, {
      ...campaign,
      progress_percentage: Math.min(progress, 100).toFixed(2),
      days_active: daysActive,
    }, 'Campaign retrieved successfully');
  } catch (error) {
    console.error('Get campaign by ID error:', error);
    return sendError(res, 'Failed to get campaign', 500);
  }
};