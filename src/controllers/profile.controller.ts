import { Response } from 'express';
import { supabase } from '@/config/supabase';
import { AuthRequest } from '@/middleware/auth';
import { sendSuccess, sendError } from '@/utils/responses';
import { storageService } from '@/services/storage.service';

export const updateProfile = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const { full_name, bio, phone } = req.body;

    const updateData: any = {};

    if (full_name) updateData.full_name = full_name;
    if (bio) updateData.bio = bio;
    if (phone) updateData.phone = phone;

    // Handle avatar upload
    if (req.file) {
      const validation = storageService.validateFileType(req.file.mimetype);
      
      if (!validation.valid || validation.type !== 'image') {
        return sendError(res, 'Avatar must be an image', 400);
      }

      try {
        // Get current profile to delete old avatar
        const { data: currentProfile } = await supabase
          .from('profiles')
          .select('avatar_url')
          .eq('id', userId)
          .single();

        // Delete old avatar if exists
        if (currentProfile?.avatar_url) {
          const oldPath = currentProfile.avatar_url.split('/').slice(-2).join('/');
          await storageService.deleteAvatar(oldPath);
        }

        // Upload new avatar
        const uploadResult = await storageService.uploadAvatar(req.file, userId);
        updateData.avatar_url = uploadResult.url;
      } catch (uploadError: any) {
        console.error('Avatar upload error:', uploadError);
        return sendError(res, 'Failed to upload avatar', 500);
      }
    }

    // Update profile
    const { data: profile, error } = await supabase
      .from('profiles')
      .update(updateData)
      .eq('id', userId)
      .select()
      .single();

    if (error) {
      return sendError(res, error.message, 400);
    }

    return sendSuccess(res, profile, 'Profile updated successfully');
  } catch (error) {
    console.error('Update profile error:', error);
    return sendError(res, 'Failed to update profile', 500);
  }
};

export const getProfile = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const { data: profile, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !profile) {
      return sendError(res, 'Profile not found', 404);
    }

    return sendSuccess(res, profile, 'Profile retrieved successfully');
  } catch (error) {
    console.error('Get profile error:', error);
    return sendError(res, 'Failed to get profile', 500);
  }
};

export const uploadAvatar = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;

    if (!req.file) {
      return sendError(res, 'No file uploaded', 400);
    }

    const validation = storageService.validateFileType(req.file.mimetype);
    
    if (!validation.valid || validation.type !== 'image') {
      return sendError(res, 'Avatar must be an image', 400);
    }

    // Get current profile
    const { data: currentProfile } = await supabase
      .from('profiles')
      .select('avatar_url')
      .eq('id', userId)
      .single();

    // Delete old avatar if exists
    if (currentProfile?.avatar_url) {
      const oldPath = currentProfile.avatar_url.split('/').slice(-2).join('/');
      await storageService.deleteAvatar(oldPath);
    }

    // Upload new avatar
    const uploadResult = await storageService.uploadAvatar(req.file, userId);

    // Update profile with new avatar URL
    const { data: profile, error } = await supabase
      .from('profiles')
      .update({ avatar_url: uploadResult.url })
      .eq('id', userId)
      .select()
      .single();

    if (error) {
      return sendError(res, error.message, 400);
    }

    return sendSuccess(res, profile, 'Avatar uploaded successfully');
  } catch (error) {
    console.error('Upload avatar error:', error);
    return sendError(res, 'Failed to upload avatar', 500);
  }
};