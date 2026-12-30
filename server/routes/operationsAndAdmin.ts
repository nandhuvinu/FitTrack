import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { z } from 'zod';
import { db, newId, nowIso } from '../db/sqliteDb.ts';
import { env, getIntegrationStatus } from '../config/env.ts';
import { authenticate, asyncHandler, requireRole } from '../middleware/auth.ts';
import {
  generateQrDataUrl,
  saveUploadedImage,
  sendEmailNotification,
} from '../services/integrations.ts';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

export const attendanceRouter = express.Router();

attendanceRouter.get(
  '/my-qr',
  authenticate,
  asyncHandler(async (req, res) => {
    const user = db.prepare('SELECT id, name, qr_token, is_active FROM users WHERE id = ?').get(req.user!.id) as {
      id: string;
      name: string;
      qr_token: string;
      is_active: number;
    };

    const qrDataUrl = await generateQrDataUrl(user.qr_token);
    res.json({
      qrToken: user.qr_token,
      qrDataUrl,
      memberName: user.name,
      isActive: Boolean(user.is_active),
    });
  })
);

attendanceRouter.get(
  '/',
  authenticate,
  asyncHandler((req, res) => {
    const isAdminOrTrainer = req.user!.role === 'admin' || req.user!.role === 'trainer';
    const sql = isAdminOrTrainer
      ? `SELECT a.*, u.name AS member_name, u.email AS member_email, u.qr_token
         FROM attendance a
         JOIN users u ON u.id = a.member_id
         ORDER BY a.check_in_time DESC LIMIT 200`
      : `SELECT a.*, u.name AS member_name
         FROM attendance a
         JOIN users u ON u.id = a.member_id
         WHERE a.member_id = ?
         ORDER BY a.check_in_time DESC LIMIT 100`;
    const records = isAdminOrTrainer ? db.prepare(sql).all() : db.prepare(sql).all(req.user!.id);
    res.json({ attendance: records });
  })
);

// Verified QR check-in / check-out
attendanceRouter.post(
  '/scan',
  authenticate,
  requireRole('admin', 'trainer'),
  asyncHandler((req, res) => {
    const schema = z.object({
      qrToken: z.string().trim().min(4).max(80),
      action: z.enum(['auto', 'checkin', 'checkout']).optional().default('auto'),
      method: z.enum(['qr', 'manual']).optional().default('qr'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Provide a valid member QR code token.' });
    }

    const member = db
      .prepare(`SELECT id, name, email, is_active FROM users WHERE qr_token = ? AND role = 'member'`)
      .get(parsed.data.qrToken.toUpperCase()) as
      | { id: string; name: string; email: string; is_active: number }
      | undefined;

    if (!member) {
      return res.status(404).json({ error: 'No member matches this QR code.' });
    }
    if (!member.is_active) {
      return res.status(403).json({ error: `${member.name}'s account is deactivated.` });
    }

    const openCheckIn = db
      .prepare(`SELECT id, check_in_time FROM attendance WHERE member_id = ? AND check_out_time IS NULL ORDER BY check_in_time DESC LIMIT 1`)
      .get(member.id) as { id: string; check_in_time: string } | undefined;

    const ts = nowIso();

    if (parsed.data.action === 'checkout' || (parsed.data.action === 'auto' && openCheckIn)) {
      if (!openCheckIn) {
        return res.status(400).json({ error: `${member.name} does not have an active check-in session.` });
      }
      db.prepare('UPDATE attendance SET check_out_time = ? WHERE id = ?').run(ts, openCheckIn.id);
      return res.json({
        event: 'checkout',
        memberName: member.name,
        checkOutTime: ts,
        message: `${member.name} checked out successfully.`,
      });
    }

    // Check-in path
    if (openCheckIn) {
      return res.status(409).json({
        error: `${member.name} is already checked in (since ${new Date(openCheckIn.check_in_time).toLocaleTimeString()}). Check out first.`,
      });
    }

    const id = newId();
    db.prepare(`
      INSERT INTO attendance (id, member_id, check_in_time, method, scanned_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, member.id, ts, parsed.data.method, req.user!.id, ts);

    res.status(201).json({
      event: 'checkin',
      memberName: member.name,
      checkInTime: ts,
      message: `${member.name} checked in successfully.`,
    });
  })
);

export const notificationsRouter = express.Router();

notificationsRouter.get(
  '/',
  authenticate,
  asyncHandler((req, res) => {
    const notifications = db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 80')
      .all(req.user!.id);
    const unreadRow = db
      .prepare('SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND is_read = 0')
      .get(req.user!.id) as { c: number };
    res.json({ notifications, unreadCount: unreadRow.c });
  })
);

notificationsRouter.patch(
  '/:id/read',
  authenticate,
  asyncHandler((req, res) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(
      req.params.id,
      req.user!.id
    );
    res.json({ message: 'Marked as read.' });
  })
);

notificationsRouter.patch(
  '/read-all',
  authenticate,
  asyncHandler((req, res) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
    res.json({ message: 'All notifications marked as read.' });
  })
);

notificationsRouter.post(
  '/send',
  authenticate,
  requireRole('admin', 'trainer'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      userId: z.string().trim().min(1),
      title: z.string().trim().min(2).max(120),
      message: z.string().trim().min(2).max(600),
      type: z
        .enum([
          'session_upcoming',
          'workout_reminder',
          'appointment_update',
          'system',
        ])
        .default('system'),
      sendEmail: z.boolean().optional().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid notification payload.' });
    }
    const target = db.prepare('SELECT id, email, name FROM users WHERE id = ?').get(parsed.data.userId) as
      | { id: string; email: string; name: string }
      | undefined;
    if (!target) return res.status(404).json({ error: 'Recipient not found.' });

    let emailStatus: 'not_requested' | 'sent' | 'failed' | 'not_configured' = 'not_requested';
    let emailError = '';
    if (parsed.data.sendEmail) {
      const result = await sendEmailNotification({
        to: target.email,
        subject: parsed.data.title,
        text: parsed.data.message,
      });
      emailStatus = result.status;
      emailError = result.error || '';
    }

    const id = newId();
    db.prepare(`
      INSERT INTO notifications (id, user_id, type, title, message, is_read, email_status, email_error, created_at)
      VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)
    `).run(id, target.id, parsed.data.type, parsed.data.title, parsed.data.message, emailStatus, emailError, nowIso());

    res.status(201).json({
      id,
      emailStatus,
      emailError,
      message:
        emailStatus === 'not_configured'
          ? 'In-app notification saved. Email was not sent because SMTP is not configured.'
          : emailStatus === 'failed'
            ? `In-app notification saved, but email delivery failed: ${emailError}`
            : emailStatus === 'sent'
              ? 'In-app notification saved and email delivered.'
              : 'In-app notification saved.',
    });
  })
);

export const adminRouter = express.Router();

adminRouter.get(
  '/public-settings',
  asyncHandler((_req, res) => {
    const row = db.prepare('SELECT value_json FROM gym_settings WHERE key = ?').get('general') as
      | { value_json: string }
      | undefined;
    res.json({ settings: row ? JSON.parse(row.value_json) : {} });
  })
);

adminRouter.get(
  '/dashboard',
  authenticate,
  requireRole('admin'),
  asyncHandler((_req, res) => {
    const today = new Date().toISOString().slice(0, 10);

    const totalMembers = (db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'member'`).get() as { c: number }).c;
    const activeMembers = (
      db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'member' AND is_active = 1`).get() as { c: number }
    ).c;
    const totalTrainers = (db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'trainer' AND is_active = 1`).get() as { c: number }).c;
    const dailyAttendance = (
      db.prepare(`SELECT COUNT(*) as c FROM attendance WHERE substr(check_in_time, 1, 10) = ?`).get(today) as { c: number }
    ).c;
    const currentlyCheckedIn = (
      db.prepare(`SELECT COUNT(*) as c FROM attendance WHERE check_out_time IS NULL`).get() as { c: number }
    ).c;
    const totalWorkouts = (db.prepare(`SELECT COUNT(*) as c FROM workout_plans`).get() as { c: number }).c;
    const upcomingAppointmentsCount = (
      db
        .prepare(`SELECT COUNT(*) as c FROM appointments WHERE appointment_date >= ? AND status IN ('pending','confirmed')`)
        .get(today) as { c: number }
    ).c;

    // Last 7 days attendance series
    const attendanceSeries: Array<{ date: string; checkIns: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const dt = new Date(Date.now() - i * 86400000);
      const isoDay = dt.toISOString().slice(0, 10);
      const count = (
        db.prepare(`SELECT COUNT(*) as c FROM attendance WHERE substr(check_in_time, 1, 10) = ?`).get(isoDay) as { c: number }
      ).c;
      attendanceSeries.push({ date: isoDay.slice(5), checkIns: count });
    }

    const recentAttendance = db
      .prepare(`
        SELECT a.id, a.check_in_time, a.check_out_time, a.method, u.name AS member_name
        FROM attendance a
        JOIN users u ON u.id = a.member_id
        ORDER BY a.check_in_time DESC LIMIT 8
      `)
      .all();

    const upcomingAppointments = db
      .prepare(`
        SELECT a.id, a.appointment_date, a.start_time, a.session_type, a.status,
               m.name AS member_name, t.name AS trainer_name
        FROM appointments a
        JOIN users m ON m.id = a.member_id
        JOIN users t ON t.id = a.trainer_id
        WHERE a.appointment_date >= ? AND a.status IN ('pending','confirmed')
        ORDER BY a.appointment_date ASC, a.start_time ASC LIMIT 6
      `)
      .all(today);

    res.json({
      metrics: {
        totalMembers,
        activeMembers,
        totalTrainers,
        dailyAttendance,
        currentlyCheckedIn,
        totalWorkouts,
        upcomingAppointments: upcomingAppointmentsCount,
      },
      attendanceSeries,
      recentAttendance,
      upcomingAppointments,
      integrations: getIntegrationStatus(),
    });
  })
);

adminRouter.get(
  '/settings',
  authenticate,
  requireRole('admin'),
  asyncHandler((_req, res) => {
    const row = db.prepare('SELECT value_json, updated_at FROM gym_settings WHERE key = ?').get('general') as
      | { value_json: string; updated_at: string }
      | undefined;
    res.json({
      settings: row ? JSON.parse(row.value_json) : {},
      updatedAt: row?.updated_at || null,
      integrations: getIntegrationStatus(),
    });
  })
);

adminRouter.put(
  '/settings',
  authenticate,
  requireRole('admin'),
  asyncHandler((req, res) => {
    const schema = z.object({
      gymName: z.string().trim().min(2).max(120),
      tagline: z.string().trim().max(240).optional().default(''),
      address: z.string().trim().max(300).optional().default(''),
      phone: z.string().trim().max(40).optional().default(''),
      email: z.string().trim().email().or(z.literal('')).optional().default(''),
      openingHours: z.string().trim().max(200).optional().default(''),
      currency: z.string().trim().min(3).max(5).optional().default('INR'),
      taxPercent: z.number().min(0).max(50).optional().default(18),
      maxDailyCapacity: z.number().int().min(10).max(2000).optional().default(120),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid gym settings.' });
    }
    const ts = nowIso();
    db.prepare(`
      INSERT INTO gym_settings (key, value_json, updated_at)
      VALUES ('general', ?, ?)
      ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at
    `).run(JSON.stringify(parsed.data), ts);
    res.json({ settings: parsed.data, updatedAt: ts, message: 'Gym settings saved.' });
  })
);

adminRouter.get(
  '/reports/export',
  authenticate,
  requireRole('admin'),
  asyncHandler((req, res) => {
    const type = String(req.query.type || 'members');
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

    let csv = '';
    let filename = `fittrack-${type}.csv`;
    if (type === 'attendance') {
      const rows = db
        .prepare(`
          SELECT u.name, u.email, a.check_in_time, a.check_out_time, a.method
          FROM attendance a
          JOIN users u ON u.id = a.member_id
          ORDER BY a.check_in_time DESC
        `)
        .all() as Array<Record<string, unknown>>;
      csv = 'Member,Email,Check In,Check Out,Method\n';
      csv += rows.map((r) => [r.name, r.email, r.check_in_time, r.check_out_time || '', r.method].map(esc).join(',')).join('\n');
    } else {
      const rows = db
        .prepare(`
          SELECT u.name, u.email, u.phone, u.fitness_goal, u.is_active, u.created_at
          FROM users u WHERE u.role = 'member' ORDER BY u.created_at DESC
        `)
        .all() as Array<Record<string, unknown>>;
      csv = 'Name,Email,Phone,Fitness Goal,Active,Registered At\n';
      csv += rows
        .map((r) => [r.name, r.email, r.phone, r.fitness_goal, r.is_active ? 'Yes' : 'No', r.created_at].map(esc).join(','))
        .join('\n');
      filename = 'fittrack-members.csv';
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  })
);

export const uploadsRouter = express.Router();

uploadsRouter.post(
  '/image',
  authenticate,
  upload.single('image'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'No image file provided.' });
    }
    const result = await saveUploadedImage({
      buffer: req.file.buffer,
      mimetype: req.file.mimetype,
      originalname: req.file.originalname,
    });
    res.status(201).json(result);
  })
);

uploadsRouter.get(
  '/:filename',
  asyncHandler((req, res) => {
    const raw = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9._-]+\.(jpg|png|webp)$/.test(raw)) {
      return res.status(400).json({ error: 'Invalid filename.' });
    }
    const resolved = path.resolve(env.uploadsDir, raw);
    if (!resolved.startsWith(env.uploadsDir + path.sep) || !fs.existsSync(resolved)) {
      return res.status(404).json({ error: 'Image not found.' });
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(resolved);
  })
);

// Dashboard summaries for Member and Trainer
export const dashboardsRouter = express.Router();

dashboardsRouter.get(
  '/member',
  authenticate,
  requireRole('member'),
  asyncHandler((req, res) => {
    const uid = req.user!.id;

    const todayName = new Date().toLocaleString('en-US', { weekday: 'long' });
    const todaysWorkouts = db
      .prepare(`
        SELECT w.id AS plan_id, w.title, i.sets, i.reps, i.rest_seconds, e.name AS exercise_name, e.muscle_group
        FROM workout_plans w
        JOIN workout_plan_items i ON i.workout_plan_id = w.id
        JOIN exercises e ON e.id = i.exercise_id
        WHERE w.member_id = ? AND i.day_of_week = ?
        ORDER BY i.sort_order ASC
      `)
      .all(uid, todayName);

    const totalAttendance = (
      db.prepare('SELECT COUNT(*) as c FROM attendance WHERE member_id = ?').get(uid) as { c: number }
    ).c;
    const monthPrefix = new Date().toISOString().slice(0, 7);
    const monthAttendance = (
      db
        .prepare('SELECT COUNT(*) as c FROM attendance WHERE member_id = ? AND substr(check_in_time, 1, 7) = ?')
        .get(uid, monthPrefix) as { c: number }
    ).c;

    const latestProgress = db
      .prepare('SELECT * FROM fitness_progress WHERE member_id = ? ORDER BY recorded_at DESC LIMIT 1')
      .get(uid);
    const userGoal = db
      .prepare('SELECT fitness_goal, target_weight_kg FROM users WHERE id = ?')
      .get(uid) as { fitness_goal: string; target_weight_kg: number | null };

    const upcomingAppointments = db
      .prepare(`
        SELECT a.*, t.name AS trainer_name
        FROM appointments a
        JOIN users t ON t.id = a.trainer_id
        WHERE a.member_id = ? AND a.status IN ('pending','confirmed') AND a.appointment_date >= ?
        ORDER BY a.appointment_date ASC, a.start_time ASC LIMIT 5
      `)
      .all(uid, new Date().toISOString().slice(0, 10));

    const recentProgress = db
      .prepare('SELECT recorded_at, weight_kg, bmi FROM fitness_progress WHERE member_id = ? ORDER BY recorded_at ASC LIMIT 12')
      .all(uid);

    res.json({
      todayName,
      todaysWorkouts,
      attendance: { total: totalAttendance, thisMonth: monthAttendance },
      latestProgress: latestProgress || null,
      goal: userGoal,
      upcomingAppointments,
      recentProgress,
    });
  })
);

dashboardsRouter.get(
  '/trainer',
  authenticate,
  requireRole('trainer'),
  asyncHandler((req, res) => {
    const uid = req.user!.id;
    const today = new Date().toISOString().slice(0, 10);

    const assignedMembers = db
      .prepare(`
        SELECT u.id, u.name, u.email, u.fitness_goal, u.target_weight_kg,
               (SELECT fp.weight_kg FROM fitness_progress fp WHERE fp.member_id = u.id ORDER BY fp.recorded_at DESC LIMIT 1) AS latest_weight_kg,
               (SELECT fp.bmi FROM fitness_progress fp WHERE fp.member_id = u.id ORDER BY fp.recorded_at DESC LIMIT 1) AS latest_bmi
        FROM users u
        WHERE u.role = 'member' AND u.assigned_trainer_id = ? AND u.is_active = 1
        ORDER BY u.name ASC
      `)
      .all(uid);

    const todaysAppointments = db
      .prepare(`
        SELECT a.*, m.name AS member_name
        FROM appointments a
        JOIN users m ON m.id = a.member_id
        WHERE a.trainer_id = ? AND a.appointment_date = ? AND a.status IN ('pending','confirmed')
        ORDER BY a.start_time ASC
      `)
      .all(uid, today);

    const upcomingAppointments = db
      .prepare(`
        SELECT a.*, m.name AS member_name
        FROM appointments a
        JOIN users m ON m.id = a.member_id
        WHERE a.trainer_id = ? AND a.appointment_date >= ? AND a.status IN ('pending','confirmed')
        ORDER BY a.appointment_date ASC, a.start_time ASC LIMIT 10
      `)
      .all(uid, today);

    const workoutPlansCount = (
      db.prepare('SELECT COUNT(*) as c FROM workout_plans WHERE trainer_id = ?').get(uid) as { c: number }
    ).c;

    res.json({
      assignedMembers,
      todaysAppointments,
      upcomingAppointments,
      workoutPlansCount,
    });
  })
);
