import { Response } from 'express';
import { supabase } from '@/config/supabase';
import { AuthRequest } from '@/middleware/auth';
import { sendSuccess, sendError, sendPaginated } from '@/utils/responses';
import { createSponsorshipSchema, paginationSchema } from '@/utils/validators';

export const createSponsorship = async (req: AuthRequest, res: Response) => {
  try {
    const validatedData = createSponsorshipSchema.parse(req.body);
    const userId = req.user!.id;

    // Check if campaign exists and is active
    const { data: campaign, error: campaignError } = await supabase
      .from('campaigns')
      .select('id, status, creator_id, goal_amount, current_amount')
      .eq('id', validatedData.campaign_id)
      .single();

    if (campaignError || !campaign) {
      return sendError(res, 'Campaign not found', 404);
    }

    if (campaign.status !== 'active') {
      return sendError(res, 'Campaign is not active', 400);
    }

    // Prevent self-sponsorship
    if (campaign.creator_id === userId) {
      return sendError(res, 'You cannot sponsor your own campaign', 400);
    }

    // Check if campaign is already fully funded
    if (campaign.current_amount >= campaign.goal_amount) {
      return sendError(res, 'Campaign is already fully funded', 400);
    }

    // Create sponsorship record (pending payment)
    const { data: sponsorship, error: sponsorshipError } = await supabase
      .from('sponsorships')
      .insert({
        campaign_id: validatedData.campaign_id,
        sponsor_id: userId,
        amount: validatedData.amount,
        message: validatedData.message || null,
        is_anonymous: validatedData.is_anonymous || false,
        payment_status: 'pending',
      })
      .select()
      .single();

    if (sponsorshipError) {
      return sendError(res, sponsorshipError.message, 400);
    }

    return sendSuccess(
      res,
      sponsorship,
      'Sponsorship created. Proceed to payment.',
      201
    );
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return sendError(res, 'Validation failed', 400, error.errors);
    }
    console.error('Create sponsorship error:', error);
    return sendError(res, 'Failed to create sponsorship', 500);
  }
};

export const getMySponsorships = async (req: AuthRequest, res: Response) => {
  try {
    const { page, limit } = paginationSchema.parse(req.query);
    const userId = req.user!.id;

    const from = (page - 1) * limit;
    const to = from + limit - 1;

    const { data, error, count } = await supabase
      .from('sponsorships')
      .select(
        `
        *,
        campaign:campaigns(id, title, media_url, creator:profiles!campaigns_creator_id_fkey(id, full_name, avatar_url))
      `,
        { count: 'exact' }
      )
      .eq('sponsor_id', userId)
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
      'Sponsorships retrieved successfully'
    );
  } catch (error) {
    console.error('Get my sponsorships error:', error);
    return sendError(res, 'Failed to get sponsorships', 500);
  }
};

export const getSponsorshipById = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    const { data, error } = await supabase
      .from('sponsorships')
      .select(
        `
        *,
        campaign:campaigns(id, title, media_url, creator_id),
        sponsor:profiles!sponsorships_sponsor_id_fkey(id, full_name, avatar_url, email)
      `
      )
      .eq('id', id)
      .single();

    if (error || !data) {
      return sendError(res, 'Sponsorship not found', 404);
    }

    // Check if user has access to this sponsorship
    const isSponsor = data.sponsor_id === userId;
    const isCreator = (data.campaign as any).creator_id === userId;
    const isAdmin = req.user!.role === 'admin';

    if (!isSponsor && !isCreator && !isAdmin) {
      return sendError(res, 'Unauthorized to view this sponsorship', 403);
    }

    // Hide sponsor details if anonymous and viewer is not the sponsor
    if (data.is_anonymous && !isSponsor && !isAdmin) {
      (data as any).sponsor = null;
    }

    return sendSuccess(res, data, 'Sponsorship retrieved successfully');
  } catch (error) {
    console.error('Get sponsorship error:', error);
    return sendError(res, 'Failed to get sponsorship', 500);
  }
};