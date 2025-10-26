import { Response } from 'express';
import { supabase } from '@/config/supabase';
import { AuthRequest } from '@/middleware/auth';
import { sendSuccess, sendError } from '@/utils/responses';
import { AppError } from '@/middleware/errorHandler';

export const register = async (req: AuthRequest, res: Response) => {
  try {
    const { email, password, full_name, phone } = req.body;

    // Validate input
    if (!email || !password) {
      return sendError(res, 'Email and password are required', 400);
    }

    // Create auth user
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email,
      password,
    });

    if (authError) {
      return sendError(res, authError.message, 400);
    }

    if (!authData.user) {
      return sendError(res, 'Failed to create user', 500);
    }

    // Create profile
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .insert({
        id: authData.user.id,
        email,
        full_name: full_name || null,
        phone: phone || null,
      })
      .select()
      .single();

    if (profileError) {
      // Rollback auth user if profile creation fails
      await supabase.auth.admin.deleteUser(authData.user.id);
      return sendError(res, 'Failed to create profile', 500);
    }

    return sendSuccess(
      res,
      {
        user: profile,
        session: authData.session,
      },
      'Registration successful',
      201
    );
  } catch (error) {
    console.error('Register error:', error);
    return sendError(res, 'Registration failed', 500);
  }
};

export const login = async (req: AuthRequest, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return sendError(res, 'Email and password are required', 400);
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      return sendError(res, 'Invalid credentials', 401);
    }

    // Get user profile
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .single();

    if (profile?.is_banned) {
      return sendError(res, 'Account has been banned', 403);
    }

    return sendSuccess(res, {
      user: profile,
      session: data.session,
    }, 'Login successful');
  } catch (error) {
    console.error('Login error:', error);
    return sendError(res, 'Login failed', 500);
  }
};

export const logout = async (req: AuthRequest, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.substring(7);

    if (token) {
      await supabase.auth.signOut();
    }

    return sendSuccess(res, null, 'Logout successful');
  } catch (error) {
    console.error('Logout error:', error);
    return sendError(res, 'Logout failed', 500);
  }
};

export const getCurrentUser = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user) {
      return sendError(res, 'User not found', 404);
    }

    const { data: profile, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', req.user.id)
      .single();

    if (error || !profile) {
      return sendError(res, 'Profile not found', 404);
    }

    return sendSuccess(res, profile, 'User retrieved successfully');
  } catch (error) {
    console.error('Get current user error:', error);
    return sendError(res, 'Failed to get user', 500);
  }
};

export const refreshToken = async (req: AuthRequest, res: Response) => {
  try {
    const { refresh_token } = req.body;

    if (!refresh_token) {
      return sendError(res, 'Refresh token is required', 400);
    }

    const { data, error } = await supabase.auth.refreshSession({
      refresh_token,
    });

    if (error) {
      return sendError(res, 'Invalid refresh token', 401);
    }

    return sendSuccess(res, {
      session: data.session,
    }, 'Token refreshed successfully');
  } catch (error) {
    console.error('Refresh token error:', error);
    return sendError(res, 'Failed to refresh token', 500);
  }
};

export const forgotPassword = async (req: AuthRequest, res: Response) => {
  try {
    const { email } = req.body;

    if (!email) {
      return sendError(res, 'Email is required', 400);
    }

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${process.env.FRONTEND_URL}/reset-password`,
    });

    if (error) {
      return sendError(res, error.message, 400);
    }

    return sendSuccess(res, null, 'Password reset email sent');
  } catch (error) {
    console.error('Forgot password error:', error);
    return sendError(res, 'Failed to send reset email', 500);
  }
};

export const resetPassword = async (req: AuthRequest, res: Response) => {
  try {
    const { token, password } = req.body;

    if (!token || !password) {
      return sendError(res, 'Token and password are required', 400);
    }

    const { error } = await supabase.auth.updateUser({
      password,
    });

    if (error) {
      return sendError(res, error.message, 400);
    }

    return sendSuccess(res, null, 'Password reset successful');
  } catch (error) {
    console.error('Reset password error:', error);
    return sendError(res, 'Failed to reset password', 500);
  }
};