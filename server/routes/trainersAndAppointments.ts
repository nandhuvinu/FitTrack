import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { db, newId, newQrToken, nowIso } from '../db/sqliteDb.ts';
import { authenticate, asyncHandler, requireRole } from '../middleware/auth.ts';

export const trainersRouter = express.Router();

trainersRouter.get(
  '/',
  asyncHandler((_req, res) => {
    const rows = db
      .prepare(`
        SELECT u.id AS user_id, u.name, u.email, u.phone, u.avatar_url, u.is_active,
               t.id AS trainer_profile_id, t.specialization, t.experience_years, t.certifications,
               t.bio, t.hourly_rate_inr, t.availability_json, t.is_available,
               (SELECT COUNT(*) FROM users m WHERE m.assigned_trainer_id = u.id AND m.role = 'member') AS assigned_members_count
        FROM users u
        JOIN trainers t ON t.user_id = u.id
        WHERE u.role = 'trainer' AND u.is_active = 1
        ORDER BY u.name ASC
      `)
      .all() as Array<Record<string, unknown>>;

    res.json({
      trainers: rows.map((r) => ({
        ...r,
        availability: JSON.parse(String(r.availability_json || '[]')),
        is_available: Boolean(r.is_available),
        is_active: Boolean(r.is_active),
      })),
    });
  })
);

trainersRouter.get(
  '/manage',
  authenticate,
  requireRole('admin'),
  asyncHandler((_req, res) => {
    const rows = db
      .prepare(`
        SELECT u.id AS user_id, u.name, u.email, u.phone, u.avatar_url, u.is_active,
               t.id AS trainer_profile_id, t.specialization, t.experience_years, t.certifications,
               t.bio, t.hourly_rate_inr, t.availability_json, t.is_available,
               (SELECT COUNT(*) FROM users m WHERE m.assigned_trainer_id = u.id AND m.role = 'member') AS assigned_members_count
        FROM users u
        JOIN trainers t ON t.user_id = u.id
        WHERE u.role = 'trainer'
        ORDER BY u.name ASC
      `)
      .all() as Array<Record<string, unknown>>;

    res.json({
      trainers: rows.map((r) => ({
        ...r,
        availability: JSON.parse(String(r.availability_json || '[]')),
        is_available: Boolean(r.is_available),
        is_active: Boolean(r.is_active),
      })),
    });
  })
);

trainersRouter.patch(
  '/:userId/status',
  authenticate,
  requireRole('admin'),
  asyncHandler((req, res) => {
    const schema = z.object({
      isActive: z.boolean(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid status update.' });
    }

    const existing = db
      .prepare(`SELECT id FROM users WHERE id = ? AND role = 'trainer'`)
      .get(req.params.userId) as { id: string } | undefined;
    if (!existing) {
      return res.status(404).json({ error: 'Trainer not found.' });
    }

    const activeFlag = parsed.data.isActive ? 1 : 0;
    const ts = nowIso();
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?').run(
        activeFlag,
        ts,
        req.params.userId
      );
      db.prepare('UPDATE trainers SET is_available = ?, updated_at = ? WHERE user_id = ?').run(
        activeFlag,
        ts,
        req.params.userId
      );
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    res.json({
      message: parsed.data.isActive ? 'Trainer reactivated.' : 'Trainer deactivated.',
      isActive: parsed.data.isActive,
    });
  })
);

trainersRouter.post(
  '/',
  authenticate,
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      name: z.string().trim().min(2).max(120),
      email: z.string().trim().email().max(160),
      password: z.string().min(8).max(128),
      phone: z.string().trim().max(30).optional().default(''),
      specialization: z.string().trim().min(2).max(120),
      experienceYears: z.number().int().min(0).max(50),
      certifications: z.string().trim().max(300).optional().default(''),
      bio: z.string().trim().max(800).optional().default(''),
      hourlyRateInr: z.number().int().min(0).max(50000).optional().default(0),
      avatarUrl: z.string().trim().max(500).optional().default(''),
      availability: z
        .array(
          z.object({
            day: z.string().trim().min(3).max(20),
            start: z.string().trim().min(4).max(10),
            end: z.string().trim().min(4).max(10),
          })
        )
        .optional()
        .default([
          { day: 'Mon', start: '06:00', end: '14:00' },
          { day: 'Wed', start: '06:00', end: '14:00' },
          { day: 'Fri', start: '06:00', end: '14:00' },
        ]),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid trainer data.' });
    }
    const email = parsed.data.email.toLowerCase();
    if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const userId = newId();
    const profileId = newId();
    const ts = nowIso();
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(`
        INSERT INTO users (id, name, email, password_hash, role, phone, avatar_url, qr_token, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'trainer', ?, ?, ?, 1, ?, ?)
      `).run(userId, parsed.data.name, email, passwordHash, parsed.data.phone, parsed.data.avatarUrl, newQrToken(), ts, ts);

      db.prepare(`
        INSERT INTO trainers (id, user_id, specialization, experience_years, certifications, bio, hourly_rate_inr, availability_json, is_available, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
      `).run(
        profileId,
        userId,
        parsed.data.specialization,
        parsed.data.experienceYears,
        parsed.data.certifications,
        parsed.data.bio,
        parsed.data.hourlyRateInr,
        JSON.stringify(parsed.data.availability),
        ts,
        ts
      );
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    res.status(201).json({
      trainer: {
        user_id: userId,
        trainer_profile_id: profileId,
        name: parsed.data.name,
        email,
        specialization: parsed.data.specialization,
      },
    });
  })
);

const ALLOWED_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

const safeAvatarUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (value) => {
      if (!value) return true;
      if (value.includes('..')) return false;
      if (
        value.startsWith('/api/uploads/') ||
        value.startsWith('/src/assets/images/') ||
        value.startsWith('/assets/')
      ) {
        return true;
      }
      try {
        const parsed = new URL(value);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'Please provide a valid uploaded photo or HTTP(S) image URL.' }
  );

const availabilitySlotSchema = z
  .object({
    day: z.enum(ALLOWED_DAYS),
    start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM format for start time.'),
    end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM format for end time.'),
  })
  .refine((slot) => slot.end > slot.start, {
    message: 'Availability end time must be after start time.',
  });

function getTrainerProfileRow(userId: string) {
  const row = db
    .prepare(`
      SELECT u.id AS user_id, u.name, u.email, u.phone, u.avatar_url,
             t.specialization, t.experience_years, t.certifications, t.bio, t.hourly_rate_inr,
             t.availability_json, t.is_available, t.updated_at
      FROM users u
      JOIN trainers t ON t.user_id = u.id
      WHERE u.id = ?
    `)
    .get(userId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    ...row,
    availability: JSON.parse(String(row.availability_json || '[]')),
    is_available: Boolean(row.is_available),
  };
}

trainersRouter.put(
  '/profile',
  authenticate,
  requireRole('trainer'),
  asyncHandler((req, res) => {
    const schema = z.object({
      specialization: z.string().trim().min(2).max(120),
      experienceYears: z.number().int().min(0).max(50),
      certifications: z.string().trim().max(300).optional().default(''),
      bio: z.string().trim().max(800).optional().default(''),
      hourlyRateInr: z.number().int().min(0).max(50000).optional().default(0),
      phone: z.string().trim().max(30).optional(),
      avatarUrl: safeAvatarUrlSchema.optional(),
      isAvailable: z.boolean().optional().default(true),
      availability: z.array(availabilitySlotSchema).max(21).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid trainer profile.' });
    }
    const d = parsed.data;
    const ts = nowIso();

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(`
        UPDATE trainers
        SET specialization = ?, experience_years = ?, certifications = ?, bio = ?,
            hourly_rate_inr = ?, is_available = ?,
            availability_json = COALESCE(?, availability_json), updated_at = ?
        WHERE user_id = ?
      `).run(
        d.specialization,
        d.experienceYears,
        d.certifications,
        d.bio,
        d.hourlyRateInr,
        d.isAvailable ? 1 : 0,
        d.availability ? JSON.stringify(d.availability) : null,
        ts,
        req.user!.id
      );

      if (d.avatarUrl !== undefined || d.phone !== undefined) {
        db.prepare(`
          UPDATE users
          SET avatar_url = COALESCE(?, avatar_url),
              phone = COALESCE(?, phone),
              updated_at = ?
          WHERE id = ?
        `).run(
          d.avatarUrl !== undefined ? d.avatarUrl : null,
          d.phone !== undefined ? d.phone : null,
          ts,
          req.user!.id
        );
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    const profile = getTrainerProfileRow(req.user!.id);
    res.json({ message: 'Trainer profile updated.', profile });
  })
);

trainersRouter.get(
  '/my-profile',
  authenticate,
  requireRole('trainer'),
  asyncHandler((req, res) => {
    const profile = getTrainerProfileRow(req.user!.id);
    if (!profile) return res.status(404).json({ error: 'Trainer profile not found.' });
    res.json({ profile });
  })
);

trainersRouter.put(
  '/:userId',
  authenticate,
  requireRole('admin'),
  asyncHandler((req, res) => {
    const schema = z.object({
      specialization: z.string().trim().min(2).max(120),
      experienceYears: z.number().int().min(0).max(50),
      certifications: z.string().trim().max(300).optional().default(''),
      bio: z.string().trim().max(800).optional().default(''),
      hourlyRateInr: z.number().int().min(0).max(50000).optional().default(0),
      isActive: z.boolean().optional(),
      isAvailable: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid trainer update.' });
    }
    const ts = nowIso();
    const d = parsed.data;
    db.prepare(`
      UPDATE trainers
      SET specialization = ?, experience_years = ?, certifications = ?, bio = ?,
          hourly_rate_inr = ?, is_available = COALESCE(?, is_available), updated_at = ?
      WHERE user_id = ?
    `).run(
      d.specialization,
      d.experienceYears,
      d.certifications,
      d.bio,
      d.hourlyRateInr,
      typeof d.isAvailable === 'boolean' ? (d.isAvailable ? 1 : 0) : null,
      ts,
      req.params.userId
    );
    if (typeof d.isActive === 'boolean') {
      db.prepare('UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?').run(
        d.isActive ? 1 : 0,
        ts,
        req.params.userId
      );
    }
    res.json({ message: 'Trainer updated.' });
  })
);

export const appointmentsRouter = express.Router();

appointmentsRouter.get(
  '/',
  authenticate,
  asyncHandler((req, res) => {
    let sql = `
      SELECT a.*, m.name AS member_name, m.email AS member_email,
             t.name AS trainer_name, tr.specialization AS trainer_specialization
      FROM appointments a
      JOIN users m ON m.id = a.member_id
      JOIN users t ON t.id = a.trainer_id
      LEFT JOIN trainers tr ON tr.user_id = t.id
    `;
    const params: string[] = [];
    if (req.user!.role === 'member') {
      sql += ' WHERE a.member_id = ?';
      params.push(req.user!.id);
    } else if (req.user!.role === 'trainer') {
      sql += ' WHERE a.trainer_id = ?';
      params.push(req.user!.id);
    }
    sql += ' ORDER BY a.appointment_date DESC, a.start_time ASC';
    const appointments = db.prepare(sql).all(...params);
    res.json({ appointments });
  })
);

appointmentsRouter.post(
  '/',
  authenticate,
  requireRole('member'),
  asyncHandler((req, res) => {
    const schema = z.object({
      trainerId: z.string().trim().min(1),
      appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      startTime: z.string().regex(/^\d{2}:\d{2}$/),
      endTime: z.string().regex(/^\d{2}:\d{2}$/),
      sessionType: z.string().trim().min(2).max(80).optional().default('Personal Training'),
      notes: z.string().trim().max(400).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid appointment details.' });
    }
    const d = parsed.data;
    if (d.endTime <= d.startTime) {
      return res.status(400).json({ error: 'End time must be after start time.' });
    }

    const trainer = db
      .prepare(`SELECT id, name FROM users WHERE id = ? AND role = 'trainer' AND is_active = 1`)
      .get(d.trainerId) as { id: string; name: string } | undefined;
    if (!trainer) {
      return res.status(404).json({ error: 'Trainer not found or unavailable.' });
    }

    // Prevent overlapping non-cancelled bookings for the same trainer
    const conflict = db
      .prepare(`
        SELECT id FROM appointments
        WHERE trainer_id = ? AND appointment_date = ? AND status IN ('pending','confirmed')
          AND NOT (end_time <= ? OR start_time >= ?)
      `)
      .get(d.trainerId, d.appointmentDate, d.startTime, d.endTime);

    if (conflict) {
      return res.status(409).json({ error: 'This trainer already has a session booked during that time window.' });
    }

    const id = newId();
    const ts = nowIso();
    db.prepare(`
      INSERT INTO appointments (id, member_id, trainer_id, appointment_date, start_time, end_time, session_type, notes, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
    `).run(id, req.user!.id, d.trainerId, d.appointmentDate, d.startTime, d.endTime, d.sessionType, d.notes, ts, ts);

    db.prepare(`
      INSERT INTO notifications (id, user_id, type, title, message, is_read, email_status, created_at)
      VALUES (?, ?, 'appointment_update', ?, ?, 0, 'not_requested', ?)
    `).run(
      newId(),
      d.trainerId,
      'New Appointment Request',
      `${req.user!.name} requested a ${d.sessionType} session on ${d.appointmentDate} (${d.startTime}–${d.endTime}).`,
      ts
    );

    const created = db.prepare('SELECT * FROM appointments WHERE id = ?').get(id);
    res.status(201).json({ appointment: created });
  })
);

appointmentsRouter.patch(
  '/:id/status',
  authenticate,
  asyncHandler((req, res) => {
    const schema = z.object({
      status: z.enum(['confirmed', 'completed', 'cancelled']),
      reason: z.string().trim().max(300).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid status update.' });
    }

    const appt = db.prepare('SELECT * FROM appointments WHERE id = ?').get(req.params.id) as
      | { id: string; member_id: string; trainer_id: string; appointment_date: string; start_time: string }
      | undefined;
    if (!appt) {
      return res.status(404).json({ error: 'Appointment not found.' });
    }

    if (req.user!.role === 'member') {
      if (appt.member_id !== req.user!.id || parsed.data.status !== 'cancelled') {
        return res.status(403).json({ error: 'Members can only cancel their own appointments.' });
      }
    } else if (req.user!.role === 'trainer') {
      if (appt.trainer_id !== req.user!.id) {
        return res.status(403).json({ error: 'You can only update your own assigned appointments.' });
      }
    }

    const ts = nowIso();
    db.prepare(`
      UPDATE appointments SET status = ?, cancellation_reason = ?, updated_at = ? WHERE id = ?
    `).run(parsed.data.status, parsed.data.reason, ts, appt.id);

    const notifyUserId = req.user!.role === 'member' ? appt.trainer_id : appt.member_id;
    db.prepare(`
      INSERT INTO notifications (id, user_id, type, title, message, is_read, email_status, created_at)
      VALUES (?, ?, 'appointment_update', ?, ?, 0, 'not_requested', ?)
    `).run(
      newId(),
      notifyUserId,
      `Appointment ${parsed.data.status}`,
      `Session on ${appt.appointment_date} at ${appt.start_time} has been marked ${parsed.data.status}.`,
      ts
    );

    res.json({ message: `Appointment marked ${parsed.data.status}.` });
  })
);
