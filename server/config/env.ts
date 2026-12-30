import crypto from 'node:crypto';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

const runtimeJwtFallback = crypto.randomBytes(32).toString('hex');

const smtpUser = (process.env.SMTP_USER || '').trim();
const smtpPass = (process.env.SMTP_PASS || '').replace(/\s+/g, '');
const isGmailUser = /@gmail\.com$/i.test(smtpUser);
const smtpHost = (process.env.SMTP_HOST || (isGmailUser ? 'smtp.gmail.com' : '')).trim();
const smtpPort = Number(process.env.SMTP_PORT || (isGmailUser ? 465 : 587));
const emailFrom = (process.env.EMAIL_FROM || smtpUser).trim();

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT || 3000),
  appUrl: (process.env.APP_URL || '').replace(/\/$/, ''),
  jwtSecret: process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16
    ? process.env.JWT_SECRET.trim()
    : runtimeJwtFallback,
  mongoUri: (process.env.MONGODB_URI || process.env.Database || '').trim(),
  smtpHost,
  smtpPort: Number.isFinite(smtpPort) && smtpPort > 0 ? smtpPort : 587,
  smtpUser,
  smtpPass,
  emailFrom,
  cloudinaryCloudName: (process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
  cloudinaryApiKey: (process.env.CLOUDINARY_API_KEY || '').trim(),
  cloudinaryApiSecret: (process.env.CLOUDINARY_API_SECRET || '').trim(),
  adminSetupEmail: (process.env.ADMIN_SETUP_EMAIL || '').trim().toLowerCase(),
  adminSetupPassword: (process.env.ADMIN_SETUP_PASSWORD || '').trim(),
  dataDir: path.resolve(process.cwd(), 'data'),
  uploadsDir: path.resolve(process.cwd(), 'uploads'),
};

export function getIntegrationStatus() {
  return {
    database: {
      mode: env.mongoUri ? 'mongodb' : 'sqlite',
      mongodbConfigured: Boolean(env.mongoUri),
    },
    emailConfigured: Boolean(env.smtpHost && env.smtpUser && env.smtpPass && env.emailFrom),
    cloudinaryConfigured: Boolean(
      env.cloudinaryCloudName && env.cloudinaryApiKey && env.cloudinaryApiSecret
    ),
    adminEnvConfigured: Boolean(env.adminSetupEmail && env.adminSetupPassword),
  };
}
