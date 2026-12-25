import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { authenticate } from '../middleware/auth.js';
import { AppError, BadRequestError } from '../utils/errors.js';
import { isCloudinaryConfigured, uploadImageBuffer } from '../services/uploadService.js';

const router = Router();

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

// GET /api/v1/uploads/status
router.get('/status', (_req, res) => {
  res.json({
    success: true,
    data: { configured: isCloudinaryConfigured(), maxSizeMb: 5, allowedTypes: ['jpeg', 'png', 'webp', 'gif'] },
  });
});

// POST /api/v1/uploads/image (authenticated)
router.post(
  '/image',
  authenticate,
  async (req, res, next) => {
    let multer;
    try {
      const mod = await import('multer');
      multer = mod.default;
    } catch {
      return next(
        new AppError(
          'Multer is not installed yet. Run "npm install --prefix backend cloudinary multer" and restart the server.',
          503,
          'UPLOAD_DEPENDENCY_MISSING'
        )
      );
    }

    const upload = multer({
      storage: multer.memoryStorage(),
      limits: { fileSize: MAX_SIZE_BYTES },
      fileFilter: (_r, file, cb) => {
        if (!ALLOWED_MIME.has(file.mimetype)) {
          return cb(new BadRequestError('Only JPEG, PNG, WebP, and GIF images are allowed.', null, 'INVALID_IMAGE_TYPE'));
        }
        cb(null, true);
      },
    });

    upload.single('image')(req, res, (err) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(new BadRequestError('Image must be 5 MB or smaller.', null, 'FILE_TOO_LARGE'));
        }
        return next(err);
      }
      next();
    });
  },
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new BadRequestError('No image file provided. Use form field name "image".');
    }
    const category = String(req.body?.category || req.query?.category || 'general').toLowerCase();
    const uploaded = await uploadImageBuffer(req.file.buffer, { category });
    res.status(201).json({ success: true, data: uploaded });
  })
);

export default router;
