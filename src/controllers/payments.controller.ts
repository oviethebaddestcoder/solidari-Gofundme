import { Response } from 'express';
import crypto from 'crypto';
import { supabase } from '@/config/supabase';
import { AuthRequest } from '@/middleware/auth';
import { sendSuccess, sendError } from '@/utils/responses';
import { paystackService } from '@/services/paystack.service';
import { notificationService } from '@/services/notification.service';
import { env } from '@/config/env';

export const initializePayment = async (req: AuthRequest, res: Response) => {
  try {
    const { sponsorship_id } = req.body;
    const userId = req.user!.id;

    if (!sponsorship_id) {
      return sendError(res, 'Sponsorship ID is required', 400);
    }

    // Get sponsorship details
    const { data: sponsorship, error } = await supabase
      .from('sponsorships')
      .select(
        `
        *,
        campaign:campaigns(id, title, creator_id),
        sponsor:profiles!sponsorships_sponsor_id_fkey(email, full_name)
      `
      )
      .eq('id', sponsorship_id)
      .single();

    if (error || !sponsorship) {
      return sendError(res, 'Sponsorship not found', 404);
    }

    // Verify ownership
    if (sponsorship.sponsor_id !== userId) {
      return sendError(res, 'Unauthorized', 403);
    }

    // Check if already paid
    if (sponsorship.payment_status === 'completed') {
      return sendError(res, 'Sponsorship already paid', 400);
    }

    // Initialize Paystack payment
    const paymentData = await paystackService.initializePayment({
      email: (sponsorship.sponsor as any).email,
      amount: sponsorship.amount,
      metadata: {
        sponsorship_id: sponsorship.id,
        campaign_id: sponsorship.campaign_id,
        sponsor_id: userId,
        sponsor_name: (sponsorship.sponsor as any).full_name,
        campaign_title: (sponsorship.campaign as any).title,
      },
    });

    // Update sponsorship with payment reference
    await supabase
      .from('sponsorships')
      .update({
        payment_reference: paymentData.data.reference,
        payment_status: 'processing',
      })
      .eq('id', sponsorship_id);

    return sendSuccess(
      res,
      {
        authorization_url: paymentData.data.authorization_url,
        access_code: paymentData.data.access_code,
        reference: paymentData.data.reference,
      },
      'Payment initialized successfully'
    );
  } catch (error: any) {
    console.error('Initialize payment error:', error);
    return sendError(res, error.message || 'Failed to initialize payment', 500);
  }
};

export const verifyPayment = async (req: AuthRequest, res: Response) => {
  try {
    const { reference } = req.params;

    // Verify payment with Paystack
    const verification = await paystackService.verifyPayment(reference);

    if (!verification.data || verification.data.status !== 'success') {
      return sendError(res, 'Payment verification failed', 400);
    }

    // Get sponsorship by reference
    const { data: sponsorship, error } = await supabase
      .from('sponsorships')
      .select('*, campaign:campaigns(id, title, creator_id, current_amount, goal_amount)')
      .eq('payment_reference', reference)
      .single();

    if (error || !sponsorship) {
      return sendError(res, 'Sponsorship not found', 404);
    }

    // Check if already processed
    if (sponsorship.payment_status === 'completed') {
      return sendSuccess(res, sponsorship, 'Payment already processed');
    }

    // Update sponsorship status
    await supabase
      .from('sponsorships')
      .update({
        payment_status: 'completed',
      })
      .eq('id', sponsorship.id);

    // Campaign stats are auto-updated by database trigger
    // But we need to check for challenge completion
    const { data: challenge } = await supabase
      .from('challenges')
      .select('*')
      .eq('campaign_id', sponsorship.campaign_id)
      .eq('status', 'completed')
      .maybeSingle();

    // If challenge just completed, notify sponsors
    if (challenge && challenge.current_count === challenge.target_count) {
      await notificationService.notifyChallengeCompleted(
        sponsorship.campaign_id,
        (sponsorship.campaign as any).title,
        challenge.target_count
      );
    }

    // Notify campaign creator
    const { data: sponsor } = await supabase
      .from('profiles')
      .select('full_name')
      .eq('id', sponsorship.sponsor_id)
      .single();

    if (sponsor && !sponsorship.is_anonymous) {
      await notificationService.notifyNewSponsorship(
        (sponsorship.campaign as any).creator_id,
        sponsor.full_name || 'Anonymous',
        sponsorship.amount,
        sponsorship.campaign_id,
        (sponsorship.campaign as any).title
      );
    }

    return sendSuccess(res, sponsorship, 'Payment verified successfully');
  } catch (error: any) {
    console.error('Verify payment error:', error);
    return sendError(res, error.message || 'Failed to verify payment', 500);
  }
};

export const paystackWebhook = async (req: AuthRequest, res: Response) => {
  try {
    // Verify Paystack signature
    const hash = crypto
      .createHmac('sha512', env.PAYSTACK_SECRET_KEY)
      .update(JSON.stringify(req.body))
      .digest('hex');

    if (hash !== req.headers['x-paystack-signature']) {
      return res.status(400).send('Invalid signature');
    }

    const event = req.body;

    // Handle different event types
    switch (event.event) {
      case 'charge.success':
        await handleChargeSuccess(event.data);
        break;

      case 'transfer.success':
        await handleTransferSuccess(event.data);
        break;

      case 'transfer.failed':
        await handleTransferFailed(event.data);
        break;

      default:
        console.log(`Unhandled event: ${event.event}`);
    }

    return res.status(200).send('Webhook received');
  } catch (error) {
    console.error('Webhook error:', error);
    return res.status(500).send('Webhook processing failed');
  }
};

// Helper function for charge success
async function handleChargeSuccess(data: any) {
  try {
    const reference = data.reference;
    const metadata = data.metadata;

    // Update sponsorship
    await supabase
      .from('sponsorships')
      .update({
        payment_status: 'completed',
      })
      .eq('payment_reference', reference);

    console.log(`Payment completed: ${reference}`);
  } catch (error) {
    console.error('Handle charge success error:', error);
  }
}

// Helper function for transfer success
async function handleTransferSuccess(data: any) {
  try {
    const reference = data.reference;

    // Update withdrawal
    await supabase
      .from('withdrawals')
      .update({
        status: 'completed',
        processed_at: new Date().toISOString(),
      })
      .eq('paystack_reference', reference);

    // Get withdrawal details for notification
    const { data: withdrawal } = await supabase
      .from('withdrawals')
      .select('user_id, amount, id')
      .eq('paystack_reference', reference)
      .single();

    if (withdrawal) {
      await notificationService.notifyWithdrawal(
        withdrawal.user_id,
        withdrawal.amount,
        'completed',
        withdrawal.id
      );
    }

    console.log(`Transfer completed: ${reference}`);
  } catch (error) {
    console.error('Handle transfer success error:', error);
  }
}

// Helper function for transfer failed
async function handleTransferFailed(data: any) {
  try {
    const reference = data.reference;

    // Update withdrawal
    const { data: withdrawal } = await supabase
      .from('withdrawals')
      .update({
        status: 'failed',
        reason: data.message,
      })
      .eq('paystack_reference', reference)
      .select('user_id, amount, id')
      .single();

    // Refund wallet balance
    if (withdrawal) {
      await supabase.rpc('increment_wallet_balance', {
        user_id: withdrawal.user_id,
        amount: withdrawal.amount,
      });

      await notificationService.notifyWithdrawal(
        withdrawal.user_id,
        withdrawal.amount,
        'failed',
        withdrawal.id
      );
    }

    console.log(`Transfer failed: ${reference}`);
  } catch (error) {
    console.error('Handle transfer failed error:', error);
  }
}

export const getBankList = async (req: AuthRequest, res: Response) => {
  try {
    const banks = await paystackService.getBankList();
    return sendSuccess(res, banks, 'Bank list retrieved successfully');
  } catch (error: any) {
    console.error('Get bank list error:', error);
    return sendError(res, error.message || 'Failed to get bank list', 500);
  }
};

export const resolveAccountNumber = async (req: AuthRequest, res: Response) => {
  try {
    const { account_number, bank_code } = req.body;

    if (!account_number || !bank_code) {
      return sendError(res, 'Account number and bank code are required', 400);
    }

    const accountDetails = await paystackService.resolveAccountNumber(
      account_number,
      bank_code
    );

    return sendSuccess(res, accountDetails, 'Account resolved successfully');
  } catch (error: any) {
    console.error('Resolve account error:', error);
    return sendError(res, error.message || 'Failed to resolve account', 500);
  }
};