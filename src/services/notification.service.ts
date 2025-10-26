import { supabase } from '@/config/supabase';
import { NotificationType } from '@/types/database.types';

interface CreateNotificationData {
  user_id: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  metadata?: Record<string, any>;
}

class NotificationService {
  /**
   * Create a notification
   */
  async createNotification(data: CreateNotificationData) {
    try {
      const { data: notification, error } = await supabase
        .from('notifications')
        .insert(data)
        .select()
        .single();

      if (error) throw error;
      return notification;
    } catch (error) {
      console.error('Create notification error:', error);
      return null;
    }
  }

  /**
   * Notify campaign creator of new sponsorship
   */
  async notifyNewSponsorship(
    creatorId: string,
    sponsorName: string,
    amount: number,
    campaignId: string,
    campaignTitle: string
  ) {
    return this.createNotification({
      user_id: creatorId,
      type: 'sponsorship',
      title: 'New Sponsorship! 🎉',
      message: `${sponsorName} sponsored your campaign "${campaignTitle}" with ₦${amount.toFixed(2)}`,
      link: `/campaigns/${campaignId}`,
      metadata: {
        amount,
        campaign_id: campaignId,
      },
    });
  }

  /**
   * Notify all sponsors when challenge is completed
   */
  async notifyChallengeCompleted(
    campaignId: string,
    campaignTitle: string,
    targetCount: number
  ) {
    try {
      // Get all sponsors for this campaign
      const { data: sponsorships } = await supabase
        .from('sponsorships')
        .select('sponsor_id')
        .eq('campaign_id', campaignId)
        .eq('payment_status', 'completed');

      if (!sponsorships) return;

      const uniqueSponsorIds = [...new Set(sponsorships.map((s) => s.sponsor_id))];

      // Create notifications for all sponsors
      const notifications = uniqueSponsorIds.map((sponsorId) => ({
        user_id: sponsorId,
        type: 'challenge_completed' as NotificationType,
        title: 'Challenge Completed! 🏆',
        message: `The campaign "${campaignTitle}" reached ${targetCount} sponsors!`,
        link: `/campaigns/${campaignId}`,
        metadata: {
          campaign_id: campaignId,
          target_count: targetCount,
        },
      }));

      await supabase.from('notifications').insert(notifications);
    } catch (error) {
      console.error('Notify challenge completed error:', error);
    }
  }

  /**
   * Notify sponsors of new impact update
   */
  async notifyImpactUpdate(
    campaignId: string,
    campaignTitle: string,
    updateId: string
  ) {
    try {
      const { data: sponsorships } = await supabase
        .from('sponsorships')
        .select('sponsor_id')
        .eq('campaign_id', campaignId)
        .eq('payment_status', 'completed');

      if (!sponsorships) return;

      const uniqueSponsorIds = [...new Set(sponsorships.map((s) => s.sponsor_id))];

      const notifications = uniqueSponsorIds.map((sponsorId) => ({
        user_id: sponsorId,
        type: 'impact_update' as NotificationType,
        title: 'New Impact Update 📸',
        message: `"${campaignTitle}" posted an update`,
        link: `/campaigns/${campaignId}#update-${updateId}`,
        metadata: {
          campaign_id: campaignId,
          update_id: updateId,
        },
      }));

      await supabase.from('notifications').insert(notifications);
    } catch (error) {
      console.error('Notify impact update error:', error);
    }
  }

  /**
   * Notify user of campaign approval
   */
  async notifyCampaignApproved(creatorId: string, campaignId: string, campaignTitle: string) {
    return this.createNotification({
      user_id: creatorId,
      type: 'campaign_approved',
      title: 'Campaign Approved! ✅',
      message: `Your campaign "${campaignTitle}" has been approved and is now live!`,
      link: `/campaigns/${campaignId}`,
      metadata: {
        campaign_id: campaignId,
      },
    });
  }

  /**
   * Notify user of withdrawal status
   */
  async notifyWithdrawal(
    userId: string,
    amount: number,
    status: 'processing' | 'completed' | 'failed',
    withdrawalId: string
  ) {
    const messages = {
      processing: `Your withdrawal of ₦${amount.toFixed(2)} is being processed`,
      completed: `₦${amount.toFixed(2)} has been sent to your account`,
      failed: `Your withdrawal of ₦${amount.toFixed(2)} failed`,
    };

    const titles = {
      processing: 'Withdrawal Processing ⏳',
      completed: 'Withdrawal Successful! 💰',
      failed: 'Withdrawal Failed ❌',
    };

    return this.createNotification({
      user_id: userId,
      type: 'withdrawal',
      title: titles[status],
      message: messages[status],
      link: `/wallet/withdrawals/${withdrawalId}`,
      metadata: {
        amount,
        withdrawal_id: withdrawalId,
      },
    });
  }
}

export const notificationService = new NotificationService();