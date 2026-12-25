import dotenv from 'dotenv';

dotenv.config();

const requiredInProd = ['MONGODB_URI', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'];

export function loadEnv(overrides = {}) {
  const nodeEnv = overrides.NODE_ENV || process.env.NODE_ENV || 'development';
  const env = {
    nodeEnv,
    isProd: nodeEnv === 'production',
    isTest: nodeEnv === 'test',
    port: Number(overrides.PORT || process.env.PORT || 5000),
    mongodbUri: overrides.MONGODB_URI || process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/cricket_platform',
    jwtAccessSecret: overrides.JWT_ACCESS_SECRET || process.env.JWT_ACCESS_SECRET || 'dev_access_secret_change_me_in_production_min32',
    jwtRefreshSecret: overrides.JWT_REFRESH_SECRET || process.env.JWT_REFRESH_SECRET || 'dev_refresh_secret_change_me_in_production_min32',
    jwtAccessExpiresIn: overrides.JWT_ACCESS_EXPIRES_IN || process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    jwtRefreshExpiresIn: overrides.JWT_REFRESH_EXPIRES_IN || process.env.JWT_REFRESH_EXPIRES_IN || '7d',
    clientUrl: overrides.CLIENT_URL || process.env.CLIENT_URL || 'http://localhost:5173',
    cookieSecure: String(overrides.COOKIE_SECURE ?? process.env.COOKIE_SECURE ?? (nodeEnv === 'production')) === 'true',
    cloudinary: {
      cloudName: overrides.CLOUDINARY_CLOUD_NAME || process.env.CLOUDINARY_CLOUD_NAME || '',
      apiKey: overrides.CLOUDINARY_API_KEY || process.env.CLOUDINARY_API_KEY || '',
      apiSecret: overrides.CLOUDINARY_API_SECRET || process.env.CLOUDINARY_API_SECRET || '',
      folder: overrides.CLOUDINARY_FOLDER || process.env.CLOUDINARY_FOLDER || 'boundary-cricket',
    },
  };

  if (env.isProd) {
    const missing = requiredInProd.filter((k) => !process.env[k] && !overrides[k]);
    if (missing.length > 0) {
      throw new Error(`Missing required environment variables for production: ${missing.join(', ')}`);
    }
    if (env.jwtAccessSecret.length < 32 || env.jwtRefreshSecret.length < 32) {
      throw new Error('JWT secrets must be at least 32 characters in production.');
    }
  }

  return env;
}

export const env = loadEnv();
