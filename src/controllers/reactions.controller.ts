import { Response } from 'express';
import { supabase } from '@/config/supabase';
import { AuthRequest } from '@/middleware/auth';
import { sendSuccess, sendError } from '@/utils/responses';
import { createReactionSchema } from '@/utils/validators';

export const toggleReaction = async (req: AuthRequest, res: Response) => {
  try {
    const validatedData = createReactionSchema.parse(req.body);
    const userId = req.user!.id;

    const { campaign_id, update_id, comment_id, reaction_type } = validatedData;

    // Build query to check if reaction exists
    let query = supabase
      .from('reactions')
      .select('id')
      .eq('user_id', userId)
      .eq('reaction_type', reaction_type);

    if (campaign_id) query = query.eq('campaign_id', campaign_id);
    if (update_id) query = query.eq('update_id', update_id);
    if (comment_id) query = query.eq('comment_id', comment_id);

    const { data: existing, error: checkError } = await query.maybeSingle();

    if (checkError) {
      return sendError(res, checkError.message, 400);
    }

    // If reaction exists, remove it (toggle off)
    if (existing) {
      await supabase.from('reactions').delete().eq('id', existing.id);

      return sendSuccess(res, { action: 'removed' }, 'Reaction removed');
    }

    // Otherwise, add reaction (toggle on)
    const { data: reaction, error: createError } = await supabase
      .from('reactions')
      .insert({
        user_id: userId,
        campaign_id: campaign_id || null,
        update_id: update_id || null,
        comment_id: comment_id || null,
        reaction_type,
      })
      .select()
      .single();

    if (createError) {
      return sendError(res, createError.message, 400);
    }

    return sendSuccess(res, { action: 'added', reaction }, 'Reaction added', 201);
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return sendError(res, 'Validation failed', 400, error.errors);
    }
    console.error('Toggle reaction error:', error);
    return sendError(res, 'Failed to toggle reaction', 500);
  }
};

export const getCampaignReactions = async (req: AuthRequest, res: Response) => {
  try {
    const { campaignId } = req.params;

    const { data, error } = await supabase
      .from('reactions')
      .select('reaction_type, user_id, user:profiles!reactions_user_id_fkey(full_name, avatar_url)')
      .eq('campaign_id', campaignId);

    if (error) {
      return sendError(res, error.message, 400);
    }

    // Group reactions by type
    const grouped = (data || []).reduce((acc: any, reaction) => {
      if (!acc[reaction.reaction_type]) {
        acc[reaction.reaction_type] = [];
      }
      acc[reaction.reaction_type].push(reaction.user);
      return acc;
    }, {});

    // Calculate counts
    const summary = Object.keys(grouped).map((type) => ({
      type,
      count: grouped[type].length,
      users: grouped[type].slice(0, 5), // Return first 5 users who reacted
    }));

    return sendSuccess(res, summary, 'Reactions retrieved successfully');
  } catch (error) {
    console.error('Get campaign reactions error:', error);
    return sendError(res, 'Failed to get reactions', 500);
  }
};