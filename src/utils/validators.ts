import { z } from 'zod';

export const createCampaignSchema = z.object({
  title: z.string().min(5).max(100),
  story: z.string().min(20).max(5000),
  goal_amount: z.number().min(100).max(1000000),
  category: z.enum(['education', 'health', 'business', 'community', 'emergency', 'other']),
  deadline: z.string().datetime().optional(),
  media_url: z.string().url().optional(),
  media_type: z.enum(['image', 'video']).optional(),
  challenge: z.object({
    target_count: z.number().min(5).max(1000),
    deadline: z.string().datetime(),
    reward_message: z.string().optional(),
    }).optional(),
});

export const updateCampaignSchema = z.object({
  title: z.string().min(5).max(100).optional(),
  story: z.string().min(20).max(5000).optional(),
  status: z.enum(['pending', 'active', 'paused', 'completed', 'rejected']).optional(),
  media_url: z.string().url().optional(),
});

export const createSponsorshipSchema = z.object({
  campaign_id: z.string().uuid(),
  amount: z.number().min(0.10).max(10000),
  message: z.string().max(500).optional(),
  is_anonymous: z.boolean().optional(),
});

export const createImpactUpdateSchema = z.object({
  campaign_id: z.string().uuid(),
  caption: z.string().min(10).max(1000),
  media_url: z.string().url().optional(),
  media_type: z.enum(['image', 'video']).optional(),
});

export const createCommentSchema = z.object({
  campaign_id: z.string().uuid(),
  content: z.string().min(1).max(500),
  parent_id: z.string().uuid().optional(),
});

export const createReactionSchema = z.object({
  campaign_id: z.string().uuid().optional(),
  update_id: z.string().uuid().optional(),
  comment_id: z.string().uuid().optional(),
  reaction_type: z.enum(['heart', 'fire', 'celebrate', 'support']),
}).refine(
  (data) => {
    const targets = [data.campaign_id, data.update_id, data.comment_id].filter(Boolean);
    return targets.length === 1;
  },
  { message: 'Must specify exactly one target (campaign, update, or comment)' }
);

export const paginationSchema = z.object({
  page: z.string().transform(Number).default('1'),
  limit: z.string().transform(Number).default('20'),
});

export const campaignFilterSchema = z.object({
  status: z.enum(['pending', 'active', 'paused', 'completed', 'rejected']).optional(),
  category: z.enum(['education', 'health', 'business', 'community', 'emergency', 'other']).optional(),
  creator_id: z.string().uuid().optional(),
  search: z.string().optional(),
  sort: z.enum(['recent', 'trending', 'closing_soon', 'almost_funded']).default('recent'),
});

// Add this to the existing validators.ts file

export const createWithdrawalSchema = z.object({
  amount: z.number().min(500),
  bank_name: z.string().min(2), // This should actually be bank_code (e.g., "058" for GTBank)
  account_number: z.string().length(10).regex(/^\d+$/, 'Account number must be 10 digits'),
  account_name: z.string().min(2),
});

// Better version with bank_code
export const createWithdrawalSchemaV2 = z.object({
  amount: z.number().min(500),
  bank_code: z.string().min(3).max(6), // Nigerian bank codes are 3-6 digits
  account_number: z.string().length(10).regex(/^\d+$/, 'Account number must be 10 digits'),
  account_name: z.string().min(2),
});