import { paystackClient } from '@/config/paystack';
import { env } from '@/config/env';
import { convertToKobo, generateReference } from '@/utils/helpers';

export interface InitializePaymentData {
  email: string;
  amount: number; // in Naira
  reference?: string;
  callback_url?: string;
  metadata?: Record<string, any>;
}

export interface PaymentVerificationResponse {
  status: boolean;
  message: string;
  data: {
    id: number;
    status: 'success' | 'failed' | 'abandoned';
    reference: string;
    amount: number;
    gateway_response: string;
    paid_at: string;
    channel: string;
    currency: string;
    customer: {
      email: string;
      customer_code: string;
    };
    metadata?: Record<string, any>;
  };
}

export interface CreateRecipientData {
  type: 'nuban'; // Nigerian bank account
  name: string;
  account_number: string;
  bank_code: string;
  currency: 'NGN';
}

export interface InitiateTransferData {
  source: 'balance';
  amount: number; // in kobo
  recipient: string; // recipient code
  reason?: string;
  reference?: string;
}

class PaystackService {
  /**
   * Initialize a payment transaction
   */
  async initializePayment(data: InitializePaymentData) {
    try {
      const response = await paystackClient.post('/transaction/initialize', {
        email: data.email,
        amount: convertToKobo(data.amount),
        reference: data.reference || generateReference(),
        callback_url: data.callback_url || `${env.FRONTEND_URL}/payment/callback`,
        metadata: data.metadata,
        channels: ['card', 'bank', 'ussd', 'mobile_money'],
      });

      return response.data;
    } catch (error: any) {
      console.error('Paystack initialize error:', error.response?.data || error.message);
      throw new Error(error.response?.data?.message || 'Failed to initialize payment');
    }
  }

  /**
   * Verify a payment transaction
   */
  async verifyPayment(reference: string): Promise<PaymentVerificationResponse> {
    try {
      const response = await paystackClient.get(`/transaction/verify/${reference}`);
      return response.data;
    } catch (error: any) {
      console.error('Paystack verify error:', error.response?.data || error.message);
      throw new Error(error.response?.data?.message || 'Failed to verify payment');
    }
  }

  /**
   * Get list of supported banks
   */
  async getBankList() {
    try {
      const response = await paystackClient.get('/bank', {
        params: {
          country: 'nigeria',
          use_cursor: false,
          perPage: 100,
        },
      });
      return response.data.data;
    } catch (error: any) {
      console.error('Paystack bank list error:', error.response?.data || error.message);
      throw new Error('Failed to fetch bank list');
    }
  }

  /**
   * Resolve/verify bank account details
   */
  async resolveAccountNumber(accountNumber: string, bankCode: string) {
    try {
      const response = await paystackClient.get('/bank/resolve', {
        params: {
          account_number: accountNumber,
          bank_code: bankCode,
        },
      });
      return response.data.data;
    } catch (error: any) {
      console.error('Paystack resolve account error:', error.response?.data || error.message);
      throw new Error(error.response?.data?.message || 'Failed to resolve account');
    }
  }

  /**
   * Create a transfer recipient
   */
  async createTransferRecipient(data: CreateRecipientData) {
    try {
      const response = await paystackClient.post('/transferrecipient', data);
      return response.data.data;
    } catch (error: any) {
      console.error('Paystack create recipient error:', error.response?.data || error.message);
      throw new Error(error.response?.data?.message || 'Failed to create recipient');
    }
  }

  /**
   * Initiate a transfer (withdrawal)
   */
  async initiateTransfer(data: InitiateTransferData) {
    try {
      const response = await paystackClient.post('/transfer', {
        ...data,
        reference: data.reference || generateReference(),
      });
      return response.data.data;
    } catch (error: any) {
      console.error('Paystack transfer error:', error.response?.data || error.message);
      throw new Error(error.response?.data?.message || 'Failed to initiate transfer');
    }
  }

  /**
   * Finalize a transfer (for OTP transfers)
   */
  async finalizeTransfer(transferCode: string, otp: string) {
    try {
      const response = await paystackClient.post('/transfer/finalize_transfer', {
        transfer_code: transferCode,
        otp,
      });
      return response.data;
    } catch (error: any) {
      console.error('Paystack finalize transfer error:', error.response?.data || error.message);
      throw new Error(error.response?.data?.message || 'Failed to finalize transfer');
    }
  }

  /**
   * Verify transfer status
   */
  async verifyTransfer(reference: string) {
    try {
      const response = await paystackClient.get(`/transfer/verify/${reference}`);
      return response.data.data;
    } catch (error: any) {
      console.error('Paystack verify transfer error:', error.response?.data || error.message);
      throw new Error('Failed to verify transfer');
    }
  }

  /**
   * Get transaction fees
   */
  calculateTransactionFee(amount: number): { fee: number; total: number } {
    // Paystack charges 1.5% + ₦100 (capped at ₦2000)
    let fee = amount * 0.015 + 100;
    if (fee > 2000) fee = 2000;
    
    return {
      fee: Math.round(fee),
      total: Math.round(amount + fee),
    };
  }
}

export const paystackService = new PaystackService();