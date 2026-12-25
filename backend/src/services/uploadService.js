import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

const ALLOWED_FOLDERS = new Set(['tournaments', 'teams', 'players', 'avatars', 'general']);

export function getCloudinaryConfig() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME || env.cloudinary?.cloudName || '';
  const apiKey = process.env.CLOUDINARY_API_KEY || env.cloudinary?.apiKey || '';
  const apiSecret = process.env.CLOUDINARY_API_SECRET || env.cloudinary?.apiSecret || '';
  const baseFolder = process.env.CLOUDINARY_FOLDER || env.cloudinary?.folder || 'boundary-cricket';
  return { cloudName, apiKey, apiSecret, baseFolder };
}

export function isCloudinaryConfigured() {
  const { cloudName, apiKey, apiSecret } = getCloudinaryConfig();
  return Boolean(
    cloudName &&
      apiKey &&
      apiSecret &&
      !cloudName.startsWith('your_') &&
      !apiKey.startsWith('your_') &&
      !apiSecret.startsWith('your_')
  );
}

async function loadCloudinary() {
  try {
    const mod = await import('cloudinary');
    const cloudinary = mod.v2;
    const { cloudName, apiKey, apiSecret } = getCloudinaryConfig();
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
    return cloudinary;
  } catch {
    throw new AppError(
      'Cloudinary SDK is not installed yet. Run "npm install --prefix backend cloudinary multer" and restart the server.',
      503,
      'CLOUDINARY_SDK_MISSING'
    );
  }
}

export async function uploadImageBuffer(buffer, { category = 'general', maxWidth = 1200 } = {}) {
  if (!isCloudinaryConfigured()) {
    throw new AppError(
      'Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in backend/.env.',
      503,
      'CLOUDINARY_NOT_CONFIGURED'
    );
  }

  const cloudinary = await loadCloudinary();
  const { baseFolder } = getCloudinaryConfig();
  const safeCategory = ALLOWED_FOLDERS.has(category) ? category : 'general';
  const folder = `${baseFolder}/${safeCategory}`;

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        transformation: [{ width: maxWidth, crop: 'limit', quality: 'auto', fetch_format: 'auto' }],
      },
      (err, result) => {
        if (err) {
          return reject(new AppError(`Image upload failed: ${err.message}`, 502, 'UPLOAD_FAILED'));
        }
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          width: result.width,
          height: result.height,
          format: result.format,
          bytes: result.bytes,
        });
      }
    );
    stream.end(buffer);
  });
}

export async function pingCloudinary() {
  if (!isCloudinaryConfigured()) {
    throw new AppError('Cloudinary credentials are not configured.', 503, 'CLOUDINARY_NOT_CONFIGURED');
  }
  const cloudinary = await loadCloudinary();
  return cloudinary.api.ping();
}
