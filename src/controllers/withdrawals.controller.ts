import { Response } from 'express';
import { supabase } from '@/config/supabase';
import { AuthRequest } from '@/middleware/auth';
import { sendSuccess, sendError, sendPaginated } from '@/utils/responses';
import { createWithdrawalSchema, paginationSchema } from '@/utils/validators';
import { paystackService } from '@/services/paystack.service';
import { notificationService } from '@/services/notification.service';
import { env } from '@/config/env';
import { convertToKobo } from '@/utils/helpers';

export const createWithdrawal = async (req: AuthRequest, res: Response) => {
  try {
    const validatedData = createWithdrawalSchema.parse(req.body);
    const userId = req.user!.id;

    // Get user's wallet balance
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('wallet_balance, email, full_name')
      .eq('id', userId)
      .single();

    if (profileError || !profile) {
      return sendError(res, 'User profile not found', 404);
    }

    // Check sufficient balance
    if (profile.wallet_balance < validatedData.amount) {
      return sendError(
        res,
        `Insufficient balance. Available: ₦${profile.wallet_balance.toFixed(2)}`,
        400
      );
    }

    // Check minimum withdrawal amount
    if (validatedData.amount < env.MIN_WITHDRAWAL_AMOUNT) {
      return sendError(
        res,
        `Minimum withdrawal amount is ₦${env.MIN_WITHDRAWAL_AMOUNT}`,
        400
      );
    }// Calculate withdrawal fee
    const feePercentage = env.WITHDRAWAL_FEE_PERCENTAGE;
    const fee = (validatedData.amount * feePercentage) / 100;
    const totalDeduction = validatedData.amount + fee;

    if (profile.wallet_balance < totalDeduction) {
      return sendError(
        res,
        `Insufficient balance including fee (₦${fee.toFixed(2)}). Total needed: ₦${totalDeduction.toFixed(2)}`,
        400
      );
    }

    // Resolve bank account to verify details
    try {
      const accountDetails = await paystackService.resolveAccountNumber(
        validatedData.account_number,
        validatedData.bank_name // This should be bank_code, we'll fix in validator
      );

      // Verify account name matches (basic check)
      const providedName = validatedData.account_name.toLowerCase().replace(/\s+/g, '');
      const resolvedName = accountDetails.account_name.toLowerCase().replace(/\s+/g, '');

      if (!providedName.includes(resolvedName) && !resolvedName.includes(providedName)) {
        return sendError(
          res,
          `Account name mismatch. Expected: ${accountDetails.account_name}`,
          400
        );
      }
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to verify bank account', 400);
    }

    // Create transfer recipient on Paystack
    let recipientCode: string;
    try {
      const recipient = await paystackService.createTransferRecipient({
        type: 'nuban',
        name: validatedData.account_name,
        account_number: validatedData.account_number,
        bank_code: validatedData.bank_name,
        currency: 'NGN',
      });
      recipientCode = recipient.recipient_code;
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to create transfer recipient', 500);
    }

    // Deduct from wallet balance immediately
    const { error: updateError } = await supabase
      .from('profiles')
      .update({
        wallet_balance: profile.wallet_balance - totalDeduction,
      })
      .eq('id', userId);

    if (updateError) {
      return sendError(res, 'Failed to update wallet balance', 500);
    }

    // Create withdrawal record
    const { data: withdrawal, error: withdrawalError } = await supabase
      .from('withdrawals')
      .insert({
        user_id: userId,
        amount: validatedData.amount,
        bank_name: validatedData.bank_name,
        account_number: validatedData.account_number,
        account_name: validatedData.account_name,
        recipient_code: recipientCode,
        status: 'pending',
      })
      .select()
      .single();

    if (withdrawalError) {
      // Rollback wallet deduction
      await supabase
        .from('profiles')
        .update({
          wallet_balance: profile.wallet_balance,
        })
        .eq('id', userId);

      return sendError(res, withdrawalError.message, 500);
    }

    // Initiate transfer on Paystack
    try {
      const transfer = await paystackService.initiateTransfer({
        source: 'balance',
        amount: convertToKobo(validatedData.amount),
        recipient: recipientCode,
        reason: 'Solidari withdrawal',
      });

      // Update withdrawal with transfer details
      await supabase
        .from('withdrawals')
        .update({
          paystack_reference: transfer.reference,
          transfer_code: transfer.transfer_code,
          status: 'processing',
        })
        .eq('id', withdrawal.id);

      // Notify user
      await notificationService.notifyWithdrawal(
        userId,
        validatedData.amount,
        'processing',
        withdrawal.id
      );

      return sendSuccess(
        res,
        {
          ...withdrawal,
          fee,
          total_deduction: totalDeduction,
          status: 'processing',
        },
        'Withdrawal initiated successfully',
        201
      );
    } catch (error: any) {
      // Update withdrawal status to failed
      await supabase
        .from('withdrawals')
        .update({
          status: 'failed',
          reason: error.message,
        })
        .eq('id', withdrawal.id);

      // Refund wallet
      await supabase
        .from('profiles')
        .update({
          wallet_balance: profile.wallet_balance,
        })
        .eq('id', userId);

      return sendError(res, error.message || 'Failed to initiate transfer', 500);
    }
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return sendError(res, 'Validation failed', 400, error.errors);
    }
    console.error('Create withdrawal error:', error);
    return sendError(res, 'Failed to create withdrawal', 500);
  }
};

export const getMyWithdrawals = async (req: AuthRequest, res: Response) => {
  try {
    const { page, limit } = paginationSchema.parse(req.query);
    const userId = req.user!.id;

    const from = (page - 1) * limit;
    const to = from + limit - 1;

    const { data, error, count } = await supabase
      .from('withdrawals')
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
      'Withdrawals retrieved successfully'
    );
  } catch (error) {
    console.error('Get my withdrawals error:', error);
    return sendError(res, 'Failed to get withdrawals', 500);
  }
};

export const getWithdrawalById = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    const { data, error } = await supabase
      .from('withdrawals')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !data) {
      return sendError(res, 'Withdrawal not found', 404);
    }

    // Check ownership
    if (data.user_id !== userId && req.user!.role !== 'admin') {
      return sendError(res, 'Unauthorized to view this withdrawal', 403);
    }

    return sendSuccess(res, data, 'Withdrawal retrieved successfully');
  } catch (error) {
    console.error('Get withdrawal error:', error);
    return sendError(res, 'Failed to get withdrawal', 500);
  }
};