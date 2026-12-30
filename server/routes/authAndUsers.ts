import crypto from 'node:crypto';
import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { db, newId, newQrToken, nowIso } from '../db/sqliteDb.ts';
import { getIntegrationStatus } from '../config/env.ts';
import {
  authenticate,
  asyncHandler,
  clearSessionCookie,
  requireRole,
  sanitizeUserRow,
  setSessionCookie,
  signSessionToken,
} from '../middleware/auth.ts';
import { isEmailConfigured, sendEmailNotification } from '../services/integrations.ts';

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again shortly.' },
});

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(128);

function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

function hashResetOtp(userId: string, otp: string): string {
  return crypto.createHash('sha256').update(`${userId}:${otp}`).digest('hex');
}

function escapeEmailText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const authRouter = express.Router();

authRouter.get(
  '/bootstrap-status',
  asyncHandler((_req, res) => {
    const adminRow = db
      .prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'admin' AND is_active = 1`)
      .get() as { c: number };
    res.json({
      adminExists: adminRow.c > 0,
      integrations: getIntegrationStatus(),
    });
  })
);

// One-time atomic first-run admin setup; permanently locks once any admin exists
authRouter.post(
  '/setup-admin',
  authLimiter,
  asyncHandler(async (req, res) => {
    const schema = z.object({
      name: z.string().trim().min(2).max(120),
      email: z.string().trim().email().max(160),
      password: passwordSchema,
      phone: z.string().trim().max(30).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input.' });
    }

    const email = parsed.data.email.toLowerCase();
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const id = newId();
    const qrToken = newQrToken();
    const ts = nowIso();

    db.exec('BEGIN IMMEDIATE');
    try {
      const existingAdmin = db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'admin'`).get() as {
        c: number;
      };
      if (existingAdmin.c > 0) {
        db.exec('ROLLBACK');
        return res.status(403).json({
          error: 'An administrator account has already been configured. Please sign in normally.',
        });
      }
      const dupEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (dupEmail) {
        db.exec('ROLLBACK');
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }
      db.prepare(`
        INSERT INTO users (id, name, email, password_hash, role, phone, qr_token, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'admin', ?, ?, 1, ?, ?)
      `).run(id, parsed.data.name, email, passwordHash, parsed.data.phone, qrToken, ts, ts);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    const token = signSessionToken(id, 'admin');
    setSessionCookie(res, token);
    const user = sanitizeUserRow(
      db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>
    );
    res.status(201).json({ token, user });
  })
);

authRouter.post(
  '/register',
  authLimiter,
  asyncHandler(async (req, res) => {
    const schema = z.object({
      name: z.string().trim().min(2).max(120),
      email: z.string().trim().email().max(160),
      password: passwordSchema,
      phone: z.string().trim().max(30).optional().default(''),
      gender: z.enum(['male', 'female', 'other', '']).optional().default(''),
      fitnessGoal: z.string().trim().max(120).optional().default('General Fitness'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
    }

    const email = parsed.data.email.toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email is already registered.' });
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const id = newId();
    const qrToken = newQrToken();
    const ts = nowIso();

    // Public registration always creates a member account
    db.prepare(`
      INSERT INTO users (id, name, email, password_hash, role, phone, gender, fitness_goal, qr_token, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'member', ?, ?, ?, ?, 1, ?, ?)
    `).run(id, parsed.data.name, email, passwordHash, parsed.data.phone, parsed.data.gender, parsed.data.fitnessGoal, qrToken, ts, ts);

    db.prepare(`
      INSERT INTO notifications (id, user_id, type, title, message, is_read, email_status, created_at)
      VALUES (?, ?, 'system', ?, ?, 0, 'not_requested', ?)
    `).run(
      newId(),
      id,
      'Welcome to FitTrack',
      'Your member account is ready. Use your QR code for gym check-ins and explore workouts and training sessions.',
      ts
    );

    const token = signSessionToken(id, 'member');
    setSessionCookie(res, token);
    const user = sanitizeUserRow(
      db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>
    );
    res.status(201).json({ token, user });
  })
);

authRouter.post(
  '/login',
  authLimiter,
  asyncHandler(async (req, res) => {
    const schema = z.object({
      email: z.string().trim().email(),
      password: z.string().min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please provide a valid email and password.' });
    }

    const email = parsed.data.email.toLowerCase();
    const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as
      | (Record<string, unknown> & { id: string; role: 'admin' | 'trainer' | 'member'; password_hash: string; is_active: number })
      | undefined;

    if (!userRow) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (!userRow.is_active) {
      return res.status(403).json({ error: 'This account has been deactivated. Contact the gym administrator.' });
    }

    const match = await bcrypt.compare(parsed.data.password, userRow.password_hash);
    if (!match) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signSessionToken(userRow.id, userRow.role);
    setSessionCookie(res, token);
    res.json({ token, user: sanitizeUserRow(userRow) });
  })
);

authRouter.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ message: 'Signed out successfully.' });
});

authRouter.get(
  '/me',
  authenticate,
  asyncHandler((req, res) => {
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as Record<string, unknown>;
    res.json({
      user: sanitizeUserRow(row),
      integrations: getIntegrationStatus(),
    });
  })
);

authRouter.post(
  '/change-password',
  authenticate,
  authLimiter,
  asyncHandler(async (req, res) => {
    const schema = z.object({
      currentPassword: z.string().min(1),
      newPassword: passwordSchema,
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password input.' });
    }
    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user!.id) as {
      password_hash: string;
    };
    const ok = await bcrypt.compare(parsed.data.currentPassword, row.password_hash);
    if (!ok) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }
    const nextHash = await bcrypt.hash(parsed.data.newPassword, 12);
    db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
      nextHash,
      nowIso(),
      req.user!.id
    );
    res.json({ message: 'Password updated successfully.' });
  })
);

authRouter.post(
  '/forgot-password',
  authLimiter,
  asyncHandler(async (req, res) => {
    const schema = z.object({ email: z.string().trim().email() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }
    const email = parsed.data.email.toLowerCase();
    const user = db.prepare('SELECT id, name, email, role FROM users WHERE email = ? AND is_active = 1').get(email) as
      | { id: string; name: string; email: string; role: string }
      | undefined;

    if (!isEmailConfigured()) {
      if (user) {
        const admins = db
          .prepare(`SELECT id FROM users WHERE role = 'admin' AND is_active = 1`)
          .all() as Array<{ id: string }>;
        const cutoffIso = new Date(Date.now() - 15 * 60 * 1000).toISOString();
        const ts = nowIso();
        const title = 'Password Reset Requested';
        const noteMessage = `${user.name} (${user.email}) requested a password reset. Open ${
          user.role === 'trainer' ? 'Trainers' : 'Members'
        } to generate a one-time reset code.`;

        for (const admin of admins) {
          if (admin.id === user.id) continue;
          const recent = db
            .prepare(
              `SELECT id FROM notifications WHERE user_id = ? AND title = ? AND message = ? AND created_at >= ? LIMIT 1`
            )
            .get(admin.id, title, noteMessage, cutoffIso);
          if (!recent) {
            db.prepare(`
              INSERT INTO notifications (id, user_id, type, title, message, is_read, email_status, created_at)
              VALUES (?, ?, 'system', ?, ?, 0, 'not_requested', ?)
            `).run(newId(), admin.id, title, noteMessage, ts);
          }
        }
      }

      // Same response regardless of whether the email exists (avoids account enumeration)
      return res.json({
        message:
          'If an account exists for that email, your gym administrator has been notified to provide a one-time reset code.',
        emailStatus: 'admin_notified',
      });
    }

    if (!user) {
      // Avoid account enumeration
      return res.json({
        message: 'If an account exists for that email, a reset request has been processed.',
        emailStatus: 'unknown',
      });
    }

    const otp = generateSixDigitOtp();
    const tokenHash = hashResetOtp(user.id, otp);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const ts = nowIso();
    const resetId = newId();

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL').run(
        ts,
        user.id
      );
      db.prepare(`
        INSERT INTO password_resets (id, user_id, token_hash, failed_attempts, expires_at, created_at)
        VALUES (?, ?, ?, 0, ?, ?)
      `).run(resetId, user.id, tokenHash, expiresAt, ts);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    const emailResult = await sendEmailNotification({
      to: user.email,
      subject: 'FitTrack Password Reset OTP',
      text: `Hello ${user.name},\n\nYour 6-digit FitTrack password reset OTP is: ${otp}\n\nThis code expires in 10 minutes. If you did not request this, you can safely ignore this email.`,
      html: `
        <div style="font-family:system-ui,-apple-system,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#111111;">
          <h2 style="margin:0 0 12px;font-size:20px;">FitTrack Password Reset</h2>
          <p style="margin:0 0 16px;font-size:14px;line-height:1.5;">Hello ${escapeEmailText(user.name)},</p>
          <p style="margin:0 0 16px;font-size:14px;line-height:1.5;">Use the 6-digit OTP below to reset your password:</p>
          <div style="background:#f4f4f2;border:1px solid #d4d4d4;border-radius:10px;padding:16px;text-align:center;font-family:monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#111111;">
            ${otp}
          </div>
          <p style="margin:16px 0 0;font-size:12px;color:#555555;">This OTP expires in 10 minutes. If you did not request a password reset, you can safely ignore this email.</p>
        </div>
      `,
    });

    if (emailResult.status !== 'sent') {
      db.prepare('DELETE FROM password_resets WHERE id = ?').run(resetId);
      return res.status(503).json({
        error:
          'Password reset email could not be sent right now. Please try again later or ask your gym administrator for a one-time OTP.',
        code: 'EMAIL_SEND_FAILED',
        emailStatus: emailResult.status,
      });
    }

    res.json({
      message: 'A 6-digit OTP has been sent to your email address.',
      emailStatus: 'sent',
    });
  })
);

authRouter.post(
  '/reset-password',
  authLimiter,
  asyncHandler(async (req, res) => {
    const schema = z.object({
      email: z.string().trim().email('Enter a valid email address.'),
      token: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP.'),
      newPassword: passwordSchema,
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset request.' });
    }

    const email = parsed.data.email.toLowerCase();
    const user = db
      .prepare('SELECT id FROM users WHERE email = ? AND is_active = 1')
      .get(email) as { id: string } | undefined;

    if (!user) {
      return res.status(400).json({ error: 'Invalid or expired OTP.' });
    }

    const ts = nowIso();
    const resetRow = db
      .prepare(
        `SELECT id, token_hash, expires_at, failed_attempts
         FROM password_resets
         WHERE user_id = ? AND used_at IS NULL
         ORDER BY created_at DESC
         LIMIT 1`
      )
      .get(user.id) as
      | { id: string; token_hash: string; expires_at: string; failed_attempts: number }
      | undefined;

    if (!resetRow || resetRow.expires_at < ts) {
      return res.status(400).json({ error: 'OTP is invalid or has expired. Request a new code.' });
    }

    const expectedBuf = Buffer.from(resetRow.token_hash, 'hex');
    const actualBuf = Buffer.from(hashResetOtp(user.id, parsed.data.token), 'hex');
    const isMatch =
      expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);

    if (!isMatch) {
      const nextAttempts = (resetRow.failed_attempts || 0) + 1;
      if (nextAttempts >= 5) {
        db.prepare('UPDATE password_resets SET failed_attempts = ?, used_at = ? WHERE id = ?').run(
          nextAttempts,
          ts,
          resetRow.id
        );
        return res.status(400).json({
          error: 'Too many incorrect OTP attempts. Please request a new 6-digit OTP.',
        });
      }
      db.prepare('UPDATE password_resets SET failed_attempts = ? WHERE id = ?').run(
        nextAttempts,
        resetRow.id
      );
      return res.status(400).json({ error: 'Invalid 6-digit OTP.' });
    }

    const newHash = await bcrypt.hash(parsed.data.newPassword, 12);
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
        newHash,
        ts,
        user.id
      );
      db.prepare('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL').run(
        ts,
        user.id
      );
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    res.json({ message: 'Password has been reset. You can now sign in with your new password.' });
  })
);

export const usersRouter = express.Router();

usersRouter.put(
  '/me',
  authenticate,
  asyncHandler((req, res) => {
    const schema = z.object({
      name: z.string().trim().min(2).max(120),
      phone: z.string().trim().max(30).optional().default(''),
      gender: z.enum(['male', 'female', 'other', '']).optional().default(''),
      dateOfBirth: z.string().trim().max(20).optional().default(''),
      address: z.string().trim().max(300).optional().default(''),
      emergencyContact: z.string().trim().max(120).optional().default(''),
      fitnessGoal: z.string().trim().max(120).optional().default(''),
      targetWeightKg: z.union([z.number().min(25).max(300), z.null()]).optional().default(null),
      avatarUrl: z.string().trim().max(500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile data.' });
    }

    const d = parsed.data;
    if (d.avatarUrl !== undefined && d.avatarUrl !== '' && !/^(\/api\/uploads\/|\/src\/assets\/|https?:\/\/)/.test(d.avatarUrl)) {
      return res.status(400).json({ error: 'Invalid avatar URL.' });
    }

    db.prepare(`
      UPDATE users
      SET name = ?, phone = ?, gender = ?, date_of_birth = ?, address = ?, emergency_contact = ?,
          fitness_goal = ?, target_weight_kg = ?, avatar_url = COALESCE(?, avatar_url), updated_at = ?
      WHERE id = ?
    `).run(
      d.name,
      d.phone,
      d.gender,
      d.dateOfBirth,
      d.address,
      d.emergencyContact,
      d.fitnessGoal,
      d.targetWeightKg,
      d.avatarUrl ?? null,
      nowIso(),
      req.user!.id
    );

    const updated = sanitizeUserRow(
      db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as Record<string, unknown>
    );
    res.json({ user: updated });
  })
);

// Admin & Trainer list members
usersRouter.get(
  '/members',
  authenticate,
  requireRole('admin', 'trainer'),
  asyncHandler((req, res) => {
    const search = String(req.query.search || '').trim().toLowerCase();
    const statusFilter = String(req.query.status || 'all');

    let sql = `
      SELECT u.id, u.name, u.email, u.role, u.phone, u.gender, u.date_of_birth, u.address,
             u.emergency_contact, u.fitness_goal, u.target_weight_kg, u.avatar_url, u.qr_token,
             u.assigned_trainer_id, u.is_active, u.created_at,
             t.name AS trainer_name
      FROM users u
      LEFT JOIN users t ON t.id = u.assigned_trainer_id
      WHERE u.role = 'member'
    `;
    const params: string[] = [];

    if (req.user!.role === 'trainer') {
      sql += ` AND u.assigned_trainer_id = ?`;
      params.push(req.user!.id);
    }
    if (search) {
      sql += ` AND (LOWER(u.name) LIKE ? OR LOWER(u.email) LIKE ? OR LOWER(u.phone) LIKE ?)`;
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (statusFilter === 'active') {
      sql += ` AND u.is_active = 1`;
    } else if (statusFilter === 'inactive') {
      sql += ` AND u.is_active = 0`;
    }
    sql += ` ORDER BY u.created_at DESC`;

    const members = db.prepare(sql).all(...params);
    res.json({ members });
  })
);

usersRouter.post(
  '/members',
  authenticate,
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      name: z.string().trim().min(2).max(120),
      email: z.string().trim().email().max(160),
      password: passwordSchema,
      phone: z.string().trim().max(30).optional().default(''),
      gender: z.enum(['male', 'female', 'other', '']).optional().default(''),
      fitnessGoal: z.string().trim().max(120).optional().default('General Fitness'),
      assignedTrainerId: z.string().trim().optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid member details.' });
    }
    const email = parsed.data.email.toLowerCase();
    if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
      return res.status(409).json({ error: 'A user with this email already exists.' });
    }

    const id = newId();
    const ts = nowIso();
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    db.prepare(`
      INSERT INTO users (id, name, email, password_hash, role, phone, gender, fitness_goal, qr_token, assigned_trainer_id, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'member', ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(
      id,
      parsed.data.name,
      email,
      passwordHash,
      parsed.data.phone,
      parsed.data.gender,
      parsed.data.fitnessGoal,
      newQrToken(),
      parsed.data.assignedTrainerId || null,
      ts,
      ts
    );

    const member = sanitizeUserRow(
      db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>
    );
    res.status(201).json({ member });
  })
);

usersRouter.put(
  '/members/:id',
  authenticate,
  requireRole('admin'),
  asyncHandler((req, res) => {
    const schema = z.object({
      name: z.string().trim().min(2).max(120),
      phone: z.string().trim().max(30).optional().default(''),
      gender: z.enum(['male', 'female', 'other', '']).optional().default(''),
      fitnessGoal: z.string().trim().max(120).optional().default(''),
      assignedTrainerId: z.string().trim().optional().nullable(),
      isActive: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update.' });
    }
    const member = db.prepare(`SELECT id FROM users WHERE id = ? AND role = 'member'`).get(req.params.id);
    if (!member) {
      return res.status(404).json({ error: 'Member not found.' });
    }

    const d = parsed.data;
    db.prepare(`
      UPDATE users
      SET name = ?, phone = ?, gender = ?, fitness_goal = ?,
          assigned_trainer_id = ?, is_active = COALESCE(?, is_active), updated_at = ?
      WHERE id = ?
    `).run(
      d.name,
      d.phone,
      d.gender,
      d.fitnessGoal,
      d.assignedTrainerId || null,
      typeof d.isActive === 'boolean' ? (d.isActive ? 1 : 0) : null,
      nowIso(),
      req.params.id
    );

    const updated = sanitizeUserRow(
      db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id) as Record<string, unknown>
    );
    res.json({ member: updated });
  })
);

// Admin-only one-time password reset code generator (works even when SMTP is not configured)
usersRouter.post(
  '/:id/reset-code',
  authenticate,
  requireRole('admin'),
  authLimiter,
  asyncHandler((req, res) => {
    const target = db
      .prepare('SELECT id, name, email, role, is_active FROM users WHERE id = ?')
      .get(req.params.id) as
      | { id: string; name: string; email: string; role: string; is_active: number }
      | undefined;

    if (!target) {
      return res.status(404).json({ error: 'User account not found.' });
    }
    if (!target.is_active) {
      return res.status(400).json({ error: 'Reactivate this account before issuing a reset code.' });
    }

    const otp = generateSixDigitOtp();
    const tokenHash = hashResetOtp(target.id, otp);
    const ts = nowIso();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    db.exec('BEGIN IMMEDIATE');
    try {
      // Invalidate any previously issued unused codes for this user
      db.prepare('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL').run(
        ts,
        target.id
      );
      db.prepare(`
        INSERT INTO password_resets (id, user_id, token_hash, failed_attempts, expires_at, created_at)
        VALUES (?, ?, ?, 0, ?, ?)
      `).run(newId(), target.id, tokenHash, expiresAt, ts);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    res.json({
      resetCode: otp,
      expiresAt,
      userName: target.name,
      email: target.email,
    });
  })
);
