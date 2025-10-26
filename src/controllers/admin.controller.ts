import { Response } from 'express';
import { supabase } from '@/config/supabase';
import { AuthRequest } from '@/middleware/auth';
import { sendSuccess, sendError, sendPaginated } from '@/utils/responses';
import { paginationSchema } from '@/utils/validators';
import { notificationService } from '@/services/notification.service';

export const getAllCampaigns = async (req: AuthRequest, res: Response) => {
  try {
    const { page, limit } = paginationSchema.parse(req.query);
    const { status } = req.query;

    const from = (page - 1) * limit;
    const to = from + limit - 1;

    let query = supabase
      .from('campaigns')
      .select(
        `
        *,
        creator:profiles!campaigns_creator_id_fkey(id, full_name, email, avatar_url)
      `,
        { count: 'exact' }
      )
      .order('created_at', { ascending: false });

    if (status) {
      query = query.eq('status', status);
    }

    query = query.range(from, to);

    const { data, error, count } = await query;

    if (error) {
      return sendError(res, error.message, 400);
    }

    return sendPaginated(
      res,
      data || [],
      page,
      limit,
      count || 0,
      'Campaigns retrieved successfully'
    );
  } catch (error) {
    console.error('Get all campaigns error:', error);
    return sendError(res, 'Failed to get campaigns', 500);
  }
};

export const approveCampaign = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const { data: campaign, error } = await supabase
      .from('campaigns')
      .update({ status: 'active' })
      .eq('id', id)
      .select('title, creator_id')
      .single();

    if (error) {
      return sendError(res, error.message, 400);
    }

    // Notify creator
    await notificationService.notifyCampaignApproved(
      campaign.creator_id,
      id,
      campaign.title
    );

    return sendSuccess(res, campaign, 'Campaign approved successfully');
  } catch (error) {
    console.error('Approve campaign error:', error);
    return sendError(res, 'Failed to approve campaign', 500);
  }
};

export const rejectCampaign = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    const { data: campaign, error } = await supabase
      .from('campaigns')
      .update({ status: 'rejected' })
      .eq('id', id)
      .select('title, creator_id')
      .single();

    if (error) {
      return sendError(res, error.message, 400);
    }

    // Notify creator with reason
    await notificationService.createNotification({
      user_id: campaign.creator_id,
      type: 'campaign_approved', // Reuse type
      title: 'Campaign Rejected ❌',
      message: reason || 'Your campaign has been rejected. Please review our guidelines.',
      link: `/campaigns/${id}`,
    });

    return sendSuccess(res, campaign, 'Campaign rejected');
  } catch (error) {
    console.error('Reject campaign error:', error);
    return sendError(res, 'Failed to reject campaign', 500);
  }
};

export const pauseCampaign = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const { data, error } = await supabase
      .from('campaigns')
      .update({ status: 'paused' })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return sendError(res, error.message, 400);
    }

    return sendSuccess(res, data, 'Campaign paused');
  } catch (error) {
    console.error('Pause campaign error:', error);
    return sendError(res, 'Failed to pause campaign', 500);
  }
};

export const getAllUsers = async (req: AuthRequest, res: Response) => {
  try {
    const { page, limit } = paginationSchema.parse(req.query);

    const from = (page - 1) * limit;
    const to = from + limit - 1;

    const { data, error, count } = await supabase
      .from('profiles')
      .select('*', { count: 'exact' })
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
      'Users retrieved successfully'
    );
  } catch (error) {
    console.error('Get all users error:', error);
    return sendError(res, 'Failed to get users', 500);
  }
};

export const banUser = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const { data, error } = await supabase
      .from('profiles')
      .update({ is_banned: true })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return sendError(res, error.message, 400);
    }

    return sendSuccess(res, data, 'User banned successfully');
  } catch (error) {
    console.error('Ban user error:', error);
    return sendError(res, 'Failed to ban user', 500);
  }
};

export const unbanUser = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const { data, error } = await supabase
      .from('profiles')
      .update({ is_banned: false })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return sendError(res, error.message, 400);
    }

    return sendSuccess(res, data, 'User unbanned successfully');
  } catch (error) {
    console.error('Unban user error:', error);
    return sendError(res, 'Failed to unban user', 500);
  }
};

export const verifyUser = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const { data, error } = await supabase
      .from('profiles')
      .update({ is_verified: true })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return sendError(res, error.message, 400);
    }

    return sendSuccess(res, data, 'User verified successfully');
  } catch (error) {
    console.error('Verify user error:', error);
    return sendError(res, 'Failed to verify user', 500);
  }
};

export const getAnalytics = async (req: AuthRequest, res: Response) => {
  try {
    // Total users
    const { count: totalUsers } = await supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true });

    // Total campaigns
    const { count: totalCampaigns } = await supabase
      .from('campaigns')
      .select('id', { count: 'exact', head: true });

    // Active campaigns
    const { count: activeCampaigns } = await supabase
      .from('campaigns')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'active');

    // Total sponsorships
    const { count: totalSponsorships } = await supabase
      .from('sponsorships')
      .select('id', { count: 'exact', head: true })
      .eq('payment_status', 'completed');

    // Total revenue
    const { data: revenueData } = await supabase
      .from('sponsorships')
      .select('amount')
      .eq('payment_status', 'completed');

    const totalRevenue = (revenueData || []).reduce(
      (sum, s) => sum + Number(s.amount),
      0
    );

    // Pending withdrawals
    const { count: pendingWithdrawals } = await supabase
      .from('withdrawals')
      .select('id', { count: 'exact', head: true })
      .in('status', ['pending', 'processing']);

    return sendSuccess(
      res,
      {
        total_users: totalUsers || 0,
        total_campaigns: totalCampaigns || 0,
        active_campaigns: activeCampaigns || 0,
        total_sponsorships: totalSponsorships || 0,
        total_revenue: totalRevenue,
        pending_withdrawals: pendingWithdrawals || 0,
      },
      'Analytics retrieved successfully'
    );
  } catch (error) {
    console.error('Get analytics error:', error);
    return sendError(res, 'Failed to get analytics', 500);
  }
};

export const getCampaignAnalytics = async (req: AuthRequest, res: Response) => {
  try {
    // Campaigns by status
    const { data: byStatus } = await supabase
      .from('campaigns')
      .select('status');

    const statusCount = (byStatus || []).reduce((acc: any, c) => {
      acc[c.status] = (acc[c.status] || 0) + 1;
      return acc;
    }, {});

    // Campaigns by category
    const { data: byCategory } = await supabase
      .from('campaigns')
      .select('category');

    const categoryCount = (byCategory || []).reduce((acc: any, c) => {
      if (c.category) {
        acc[c.category] = (acc[c.category] || 0) + 1;
      }
      return acc;
    }, {});

    // Top campaigns by sponsorship
    const { data: topCampaigns } = await supabase
      .from('campaigns')
      .select('id, title, current_amount, sponsor_count')
      .eq('status', 'active')
      .order('current_amount', { ascending: false })
      .limit(10);

    return sendSuccess(
      res,
      {
        by_status: statusCount,
        by_category: categoryCount,
        top_campaigns: topCampaigns || [],
      },
      'Campaign analytics retrieved successfully'
    );
  } catch (error) {
    console.error('Get campaign analytics error:', error);
    return sendError(res, 'Failed to get campaign analytics', 500);
  }
};

export const getRevenueAnalytics = async (req: AuthRequest, res: Response) => {
  try {
    const { period } = req.query; // 'day', 'week', 'month', 'year'

    // This is a simplified version. In production, use PostgreSQL date functions
    const { data: sponsorships } = await supabase
      .from('sponsorships')
      .select('amount, created_at')
      .eq('payment_status', 'completed')
      .order('created_at', { ascending: false })
      .limit(1000);

    // Group by date (simplified - should be done in SQL)
    const revenue = (sponsorships || []).reduce((acc: any, s) => {
      const date = new Date(s.created_at).toISOString().split('T')[0];
      acc[date] = (acc[date] || 0) + Number(s.amount);
      return acc;
    }, {});

    return sendSuccess(res, revenue, 'Revenue analytics retrieved successfully');
  } catch (error) {
    console.error('Get revenue analytics error:', error);
    return sendError(res, 'Failed to get revenue analytics', 500);
  }
};

export const getAllWithdrawals = async (req: AuthRequest, res: Response) => {
  try {
    const { page, limit } = paginationSchema.parse(req.query);
    const { status } = req.query;

    const from = (page - 1) * limit;
    const to = from + limit - 1;

    let query = supabase
      .from('withdrawals')
      .select(
        `
        *,
        user:profiles!withdrawals_user_id_fkey(id, full_name, email)
      `,
        { count: 'exact' }
      )
      .order('created_at', { ascending: false });

    if (status) {
      query = query.eq('status', status);
    }

    query = query.range(from, to);

    const { data, error, count } = await query;

    if (error) {
      return sendError(res, error.message, 400);
    }

    return sendPaginated(
      res,
      data || [],
      page,
      limit,
      count || 0,
      'Withdrawals retrieved successfully'
    );
  } catch (error) {
    console.error('Get all withdrawals error:', error);
    return sendError(res, 'Failed to get withdrawals', 500);
  }
};

export const processWithdrawal = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { action } = req.body; // 'approve' or 'reject'

    if (!['approve', 'reject'].includes(action)) {
      return sendError(res, 'Invalid action. Use "approve" or "reject"', 400);
    }

    const { data: withdrawal, error } = await supabase
      .from('withdrawals')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !withdrawal) {
      return sendError(res, 'Withdrawal not found', 404);
    }

    if (withdrawal.status !== 'pending') {
      return sendError(res, 'Withdrawal already processed', 400);
    }

    if (action === 'reject') {
      // Refund to wallet
      await supabase
        .from('profiles')
        .update({
          wallet_balance: supabase.rpc('increment_wallet_balance', {
            user_id: withdrawal.user_id,
            amount: withdrawal.amount,
          }),
        })
        .eq('id', withdrawal.user_id);

      await supabase
        .from('withdrawals')
        .update({ status: 'failed', reason: 'Rejected by admin' })
        .eq('id', id);

      return sendSuccess(res, null, 'Withdrawal rejected and funds refunded');
    }

    // If approving, the withdrawal should have already been processed via Paystack
    // This is just to manually mark as completed if needed
    await supabase
      .from('withdrawals')
      .update({ status: 'completed', processed_at: new Date().toISOString() })
      .eq('id', id);

    return sendSuccess(res, null, 'Withdrawal approved');
  } catch (error) {
    console.error('Process withdrawal error:', error);
    return sendError(res, 'Failed to process withdrawal', 500);
  }
};