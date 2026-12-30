import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import nodemailer from 'nodemailer';
import QRCode from 'qrcode';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.ts';

if (env.cloudinaryCloudName && env.cloudinaryApiKey && env.cloudinaryApiSecret) {
  cloudinary.config({
    cloud_name: env.cloudinaryCloudName,
    api_key: env.cloudinaryApiKey,
    api_secret: env.cloudinaryApiSecret,
    secure: true,
  });
}

export async function generateQrDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, {
    width: 320,
    margin: 2,
    color: {
      dark: '#111111',
      light: '#FFFFFF',
    },
    errorCorrectionLevel: 'M',
  });
}

export function isEmailConfigured(): boolean {
  return Boolean(env.smtpHost && env.smtpUser && env.smtpPass && env.emailFrom);
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendEmailNotification(params: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<{ status: 'sent' | 'failed' | 'not_configured'; error?: string }> {
  if (!isEmailConfigured()) {
    return {
      status: 'not_configured',
      error: 'SMTP credentials are not configured.',
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpPort === 465,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      auth: {
        user: env.smtpUser,
        pass: env.smtpPass,
      },
    });
    await transporter.sendMail({
      from: env.emailFrom,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html:
        params.html ||
        `<div style="font-family:system-ui,-apple-system,sans-serif;line-height:1.5;color:#111111">${escapeHtml(params.text).replace(/\n/g, '<br/>')}</div>`,
    });
    return { status: 'sent' };
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Email dispatch failed';
    console.error('[FitTrack SMTP] Failed to send email:', msg);
    return {
      status: 'failed',
      error: msg,
    };
  }
}

export async function saveUploadedImage(file: {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
}): Promise<{ url: string; provider: 'cloudinary' | 'local' }> {
  const allowedMime: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
  };
  const ext = allowedMime[file.mimetype];
  if (!ext) {
    const err = new Error('Only JPEG, PNG, and WEBP image uploads are allowed.');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  if (env.cloudinaryCloudName && env.cloudinaryApiKey && env.cloudinaryApiSecret) {
    const uploaded = await new Promise<string>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: 'fittrack', resource_type: 'image' },
        (error, result) => {
          if (error || !result?.secure_url) return reject(error || new Error('Cloudinary upload failed'));
          resolve(result.secure_url);
        }
      );
      stream.end(file.buffer);
    });
    return { url: uploaded, provider: 'cloudinary' };
  }

  fs.mkdirSync(env.uploadsDir, { recursive: true });
  const safeFilename = `${crypto.randomUUID()}${ext}`;
  const resolved = path.resolve(env.uploadsDir, safeFilename);
  if (!resolved.startsWith(env.uploadsDir + path.sep)) {
    throw new Error('Invalid upload target path');
  }
  fs.writeFileSync(resolved, file.buffer);
  return { url: `/api/uploads/${safeFilename}`, provider: 'local' };
}
