import multer from 'multer';
import { Request } from 'express';
import { storageService } from '@/services/storage.service';

// Use memory storage (store in RAM temporarily before uploading to Supabase)
const storage = multer.memoryStorage();

// File filter
const fileFilter = (
  req: Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  const validation = storageService.validateFileType(file.mimetype);

  if (!validation.valid) {
    cb(new Error('Invalid file type. Only images and videos are allowed.'));
    return;
  }

  cb(null, true);
};

// Multer configuration
export const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
  },
});

// Single file upload middleware
export const uploadSingle = (fieldName: string) => upload.single(fieldName);

// Multiple files upload middleware
export const uploadMultiple = (fieldName: string, maxCount: number = 5) =>
  upload.array(fieldName, maxCount);