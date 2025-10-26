export type UserRole = 'user' | 'admin' | 'creator';

export type CampaignStatus = 'pending' | 'active' | 'paused' | 'completed' | 'rejected';

export type CampaignCategory = 'education' | 'health' | 'business' | 'community' | 'emergency' | 'other';

export type PaymentStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'refunded';

export type ChallengeStatus = 'active' | 'completed' | 'expired';

export type MediaType = 'image' | 'video';

export type ReactionType = 'heart' | 'fire' | 'celebrate' | 'support';

export type NotificationType = 'sponsorship' | 'challenge_completed' | 'impact_update' | 'comment' | 'withdrawal' | 'campaign_approved';

export type WithdrawalStatus = 'pending' | 'processing' | 'completed' | 'failed';

export type TransactionType = 'sponsorship' | 'withdrawal' | 'refund' | 'fee';

// ============================================
// DATABASE TABLES
// ============================================

export interface Profile {
  id: string;
  email: string;
  phone: string | null;
  full_name: string | null;
  avatar_url: string | null;
  role: UserRole;
  wallet_balance: number;
  total_sponsored: number;
  total_received: number;
  bio: string | null;
  is_verified: boolean;
  is_banned: boolean;
  created_at: string;
  updated_at: string;
}

export interface Campaign {
  id: string;
  creator_id: string;
  title: string;
  story: string;
  media_url: string | null;
  media_type: MediaType | null;
  goal_amount: number;
  current_amount: number;
  sponsor_count: number;
  status: CampaignStatus;
  category: CampaignCategory | null;
  deadline: string | null;
  views_count: number;
  shares_count: number;
  created_at: string;
  updated_at: string;
}

export interface Sponsorship {
  id: string;
  campaign_id: string;
  sponsor_id: string;
  amount: number;
  message: string | null;
  is_anonymous: boolean;
  payment_status: PaymentStatus;
  payment_reference: string | null;
  payment_provider: string;
  created_at: string;
  updated_at: string;
}

export interface Challenge {
  id: string;
  campaign_id: string;
  target_count: number;
  current_count: number;
  target_amount: number | null;
  deadline: string;
  status: ChallengeStatus;
  reward_message: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface ImpactUpdate {
  id: string;
  campaign_id: string;
  creator_id: string;
  caption: string;
  media_url: string | null;
  media_type: MediaType | null;
  likes_count: number;
  created_at: string;
}

export interface Comment {
  id: string;
  campaign_id: string;
  user_id: string;
  parent_id: string | null;
  content: string;
  likes_count: number;
  created_at: string;
  updated_at: string;
}

export interface Reaction {
  id: string;
  user_id: string;
  campaign_id: string | null;
  update_id: string | null;
  comment_id: string | null;
  reaction_type: ReactionType;
  created_at: string;
}

export interface Withdrawal {
  id: string;
  user_id: string;
  amount: number;
  bank_name: string;
  account_number: string;
  account_name: string;
  status: WithdrawalStatus;
  paystack_reference: string | null;
  recipient_code: string | null;
  transfer_code: string | null;
  reason: string | null;
  created_at: string;
  processed_at: string | null;
}

export interface Notification {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  message: string;
  link: string | null;
  is_read: boolean;
  metadata: Record<string, any> | null;
  created_at: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  type: TransactionType;
  amount: number;
  balance_before: number;
  balance_after: number;
  reference_id: string | null;
  description: string | null;
  metadata: Record<string, any> | null;
  created_at: string;
}

// ============================================
// API REQUEST/RESPONSE TYPES
// ============================================

export interface CreateCampaignRequest {
  title: string;
  story: string;
  goal_amount: number;
  category: CampaignCategory;
  deadline?: string;
  media_url?: string;
  media_type?: MediaType;
  challenge?: {
    target_count: number;
    deadline: string;
    reward_message?: string;
  };
}

export interface UpdateCampaignRequest {
  title?: string;
  story?: string;
  status?: CampaignStatus;
  media_url?: string;
}

export interface CreateSponsorshipRequest {
  campaign_id: string;
  amount: number;
  message?: string;
  is_anonymous?: boolean;
}

export interface InitializePaymentRequest {
  sponsorship_id: string;
}

export interface InitializePaymentResponse {
  authorization_url: string;
  access_code: string;
  reference: string;
}

export interface CreateWithdrawalRequest {
  amount: number;
  bank_name: string;
  account_number: string;
  account_name: string;
}

export interface CreateImpactUpdateRequest {
  campaign_id: string;
  caption: string;
  media_url?: string;
  media_type?: MediaType;
}

export interface CreateCommentRequest {
  campaign_id: string;
  content: string;
  parent_id?: string;
}

export interface CreateReactionRequest {
  campaign_id?: string;
  update_id?: string;
  comment_id?: string;
  reaction_type: ReactionType;
}

// ============================================
// POPULATED TYPES (with relations)
// ============================================

export interface CampaignWithCreator extends Campaign {
  creator: Profile;
  challenge?: Challenge;
}

export interface SponsorshipWithDetails extends Sponsorship {
  sponsor: Profile;
  campaign: Campaign;
}

export interface CommentWithUser extends Comment {
  user: Profile;
  replies?: CommentWithUser[];
}

export interface ImpactUpdateWithCreator extends ImpactUpdate {
  creator: Profile;
}