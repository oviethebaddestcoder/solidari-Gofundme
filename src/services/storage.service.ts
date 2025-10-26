import { supabase } from '@/config/supabase';
import { v4 as uuidv4 } from 'uuid';

interface UploadResult {
  url: string;
  path: string;
}

class StorageService {
  private readonly BUCKETS = {
    AVATARS: 'avatars',
    CAMPAIGNS: 'campaigns',
    UPDATES: 'impact-updates',
  };

  /**
   * Initialize storage buckets (run once on setup)
   */
  async initializeBuckets() {
    const buckets = Object.values(this.BUCKETS);

    for (const bucket of buckets) {
      const { data: exists } = await supabase.storage.getBucket(bucket);

      if (!exists) {
        await supabase.storage.createBucket(bucket, {
          public: true,
          fileSizeLimit: 10485760, // 10MB
          allowedMimeTypes: [
            'image/jpeg',
            'image/png',
            'image/webp',
            'image/gif',
            'video/mp4',
            'video/webm',
          ],
        });
        console.log(`Created bucket: ${bucket}`);
      }
    }
  }

  /**
   * Upload avatar image
   */
  async uploadAvatar(file: Express.Multer.File, userId: string): Promise<UploadResult> {
    return this.uploadFile(file, this.BUCKETS.AVATARS, `${userId}/${uuidv4()}`);
  }

  /**
   * Upload campaign media
   */
  async uploadCampaignMedia(file: Express.Multer.File, campaignId: string): Promise<UploadResult> {
    return this.uploadFile(file, this.BUCKETS.CAMPAIGNS, `${campaignId}/${uuidv4()}`);
  }

  /**
   * Upload impact update media
   */
  async uploadUpdateMedia(file: Express.Multer.File, campaignId: string): Promise<UploadResult> {
    return this.uploadFile(file, this.BUCKETS.UPDATES, `${campaignId}/${uuidv4()}`);
  }

  /**
   * Generic file upload
   */
  private async uploadFile(
    file: Express.Multer.File,
    bucket: string,
    path: string
  ): Promise<UploadResult> {
    try {
      // Get file extension
      const ext = file.originalname.split('.').pop();
      const filePath = `${path}.${ext}`;

      // Upload to Supabase Storage
      const { data, error } = await supabase.storage
        .from(bucket)
        .upload(filePath, file.buffer, {
          contentType: file.mimetype,
          upsert: false,
        });

      if (error) {
        throw new Error(`Upload failed: ${error.message}`);
      }

      // Get public URL
      const { data: urlData } = supabase.storage
        .from(bucket)
        .getPublicUrl(data.path);

      return {
        url: urlData.publicUrl,
        path: data.path,
      };
    } catch (error: any) {
      console.error('Storage upload error:', error);
      throw new Error(error.message || 'Failed to upload file');
    }
  }

  /**
   * Delete file from storage
   */
  async deleteFile(bucket: string, path: string): Promise<boolean> {
    try {
      const { error } = await supabase.storage.from(bucket).remove([path]);

      if (error) {
        console.error('Delete file error:', error);
        return false;
      }

      return true;
    } catch (error) {
      console.error('Delete file error:', error);
      return false;
    }
  }

  /**
   * Delete avatar
   */
  async deleteAvatar(path: string): Promise<boolean> {
    return this.deleteFile(this.BUCKETS.AVATARS, path);
  }

  /**
   * Delete campaign media
   */
  async deleteCampaignMedia(path: string): Promise<boolean> {
    return this.deleteFile(this.BUCKETS.CAMPAIGNS, path);
  }

  /**
   * Delete update media
   */
  async deleteUpdateMedia(path: string): Promise<boolean> {
    return this.deleteFile(this.BUCKETS.UPDATES, path);
  }

  /**
   * Validate file type
   */
  validateFileType(mimetype: string): { valid: boolean; type: 'image' | 'video' | null } {
    const imageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    const videoTypes = ['video/mp4', 'video/webm'];

    if (imageTypes.includes(mimetype)) {
      return { valid: true, type: 'image' };
    }

    if (videoTypes.includes(mimetype)) {
      return { valid: true, type: 'video' };
    }

    return { valid: false, type: null };
  }

  /**
   * Validate file size (in bytes)
   */
  validateFileSize(size: number, maxSize: number = 10485760): boolean {
    return size <= maxSize; // Default 10MB
  }
}

export const storageService = new StorageService();