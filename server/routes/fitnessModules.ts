import express from 'express';
import { z } from 'zod';
import { db, newId, nowIso } from '../db/sqliteDb.ts';
import { authenticate, asyncHandler, requireRole } from '../middleware/auth.ts';

export const exercisesRouter = express.Router();

exercisesRouter.get(
  '/',
  authenticate,
  asyncHandler((req, res) => {
    const search = String(req.query.search || '').trim().toLowerCase();
    const muscleGroup = String(req.query.muscleGroup || '');
    const difficulty = String(req.query.difficulty || '');
    const category = String(req.query.category || '');

    let sql = 'SELECT * FROM exercises WHERE 1=1';
    const params: string[] = [];
    if (search) {
      sql += ' AND (LOWER(name) LIKE ? OR LOWER(description) LIKE ? OR LOWER(muscle_group) LIKE ?)';
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (muscleGroup && muscleGroup !== 'all') {
      sql += ' AND muscle_group = ?';
      params.push(muscleGroup);
    }
    if (difficulty && difficulty !== 'all') {
      sql += ' AND difficulty = ?';
      params.push(difficulty);
    }
    if (category && category !== 'all') {
      sql += ' AND category = ?';
      params.push(category);
    }
    sql += ' ORDER BY name ASC';
    res.json({ exercises: db.prepare(sql).all(...params) });
  })
);

exercisesRouter.post(
  '/',
  authenticate,
  requireRole('admin', 'trainer'),
  asyncHandler((req, res) => {
    const schema = z.object({
      name: z.string().trim().min(2).max(120),
      category: z.string().trim().min(2).max(60),
      muscleGroup: z.string().trim().min(2).max(60),
      difficulty: z.enum(['beginner', 'intermediate', 'advanced']),
      equipment: z.string().trim().max(120).optional().default(''),
      description: z.string().trim().max(600).optional().default(''),
      instructions: z.string().trim().max(1200).optional().default(''),
      mediaUrl: z.string().trim().max(500).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid exercise data.' });
    }
    const d = parsed.data;
    if (d.mediaUrl && !/^(\/api\/uploads\/|\/src\/assets\/|https?:\/\/)/.test(d.mediaUrl)) {
      return res.status(400).json({ error: 'Invalid media URL.' });
    }
    const id = newId();
    const ts = nowIso();
    try {
      db.prepare(`
        INSERT INTO exercises (id, name, category, muscle_group, difficulty, equipment, description, instructions, media_url, created_by, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        d.name,
        d.category,
        d.muscleGroup,
        d.difficulty,
        d.equipment,
        d.description,
        d.instructions,
        d.mediaUrl || '/src/assets/images/exercise_strength_1798510592524.jpg',
        req.user!.id,
        ts,
        ts
      );
    } catch {
      return res.status(409).json({ error: 'An exercise with that name already exists.' });
    }
    res.status(201).json({ exercise: db.prepare('SELECT * FROM exercises WHERE id = ?').get(id) });
  })
);

exercisesRouter.delete(
  '/:id',
  authenticate,
  requireRole('admin'),
  asyncHandler((req, res) => {
    try {
      db.prepare('DELETE FROM exercises WHERE id = ?').run(req.params.id);
      res.json({ message: 'Exercise deleted.' });
    } catch {
      return res.status(409).json({ error: 'Exercise is currently used in a workout plan and cannot be deleted.' });
    }
  })
);

export const workoutsRouter = express.Router();

function loadWorkoutWithItems(planId: string) {
  const plan = db
    .prepare(`
      SELECT w.*, m.name AS member_name, t.name AS trainer_name
      FROM workout_plans w
      LEFT JOIN users m ON m.id = w.member_id
      LEFT JOIN users t ON t.id = w.trainer_id
      WHERE w.id = ?
    `)
    .get(planId) as Record<string, unknown> | undefined;
  if (!plan) return null;

  const items = db
    .prepare(`
      SELECT i.*, e.name AS exercise_name, e.muscle_group, e.category, e.difficulty, e.media_url
      FROM workout_plan_items i
      JOIN exercises e ON e.id = i.exercise_id
      WHERE i.workout_plan_id = ?
      ORDER BY i.sort_order ASC
    `)
    .all(planId);

  const sessions = db
    .prepare(`SELECT * FROM workout_sessions WHERE workout_plan_id = ? ORDER BY session_date DESC LIMIT 30`)
    .all(planId);

  return { ...plan, items, sessions };
}

workoutsRouter.get(
  '/',
  authenticate,
  asyncHandler((req, res) => {
    let sql = 'SELECT id FROM workout_plans';
    const params: string[] = [];
    if (req.user!.role === 'member') {
      sql += ' WHERE member_id = ? OR is_template = 1';
      params.push(req.user!.id);
    } else if (req.user!.role === 'trainer') {
      sql += ' WHERE trainer_id = ? OR is_template = 1';
      params.push(req.user!.id);
    }
    sql += ' ORDER BY created_at DESC';
    const ids = db.prepare(sql).all(...params) as Array<{ id: string }>;
    const plans = ids.map((r) => loadWorkoutWithItems(r.id)).filter(Boolean);
    res.json({ workouts: plans });
  })
);

workoutsRouter.post(
  '/',
  authenticate,
  requireRole('admin', 'trainer'),
  asyncHandler((req, res) => {
    const schema = z.object({
      title: z.string().trim().min(2).max(120),
      description: z.string().trim().max(500).optional().default(''),
      goal: z.string().trim().max(80).optional().default('Strength & Conditioning'),
      difficulty: z.enum(['beginner', 'intermediate', 'advanced']).default('intermediate'),
      memberId: z.string().trim().optional().nullable(),
      isTemplate: z.boolean().optional().default(false),
      items: z
        .array(
          z.object({
            exerciseId: z.string().trim().min(1),
            dayOfWeek: z.enum(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']),
            sets: z.number().int().min(1).max(20),
            reps: z.string().trim().min(1).max(40),
            durationMinutes: z.number().int().min(0).max(180).optional().default(0),
            restSeconds: z.number().int().min(0).max(600).optional().default(60),
            notes: z.string().trim().max(240).optional().default(''),
          })
        )
        .min(1, 'Add at least one exercise to the workout plan.'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid workout plan.' });
    }
    const d = parsed.data;
    const planId = newId();
    const ts = nowIso();

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(`
        INSERT INTO workout_plans (id, title, description, goal, difficulty, trainer_id, member_id, is_template, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        planId,
        d.title,
        d.description,
        d.goal,
        d.difficulty,
        req.user!.id,
        d.memberId || null,
        d.isTemplate ? 1 : 0,
        ts,
        ts
      );

      const insertItem = db.prepare(`
        INSERT INTO workout_plan_items (id, workout_plan_id, exercise_id, day_of_week, sets, reps, duration_minutes, rest_seconds, notes, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      d.items.forEach((item, idx) => {
        insertItem.run(
          newId(),
          planId,
          item.exerciseId,
          item.dayOfWeek,
          item.sets,
          item.reps,
          item.durationMinutes,
          item.restSeconds,
          item.notes,
          idx
        );
      });

      if (d.memberId) {
        db.prepare(`
          INSERT INTO notifications (id, user_id, type, title, message, is_read, email_status, created_at)
          VALUES (?, ?, 'workout_reminder', ?, ?, 0, 'not_requested', ?)
        `).run(
          newId(),
          d.memberId,
          'New Workout Plan Assigned',
          `${req.user!.name} assigned "${d.title}" with ${d.items.length} scheduled exercises.`,
          ts
        );
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    res.status(201).json({ workout: loadWorkoutWithItems(planId) });
  })
);

workoutsRouter.patch(
  '/:id',
  authenticate,
  requireRole('admin', 'trainer'),
  asyncHandler((req, res) => {
    const schema = z.object({
      memberId: z.string().trim().optional().nullable(),
      isTemplate: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid assignment update.' });
    }

    const plan = db
      .prepare('SELECT id, title, member_id, trainer_id, is_template FROM workout_plans WHERE id = ?')
      .get(req.params.id) as
      | { id: string; title: string; member_id: string | null; trainer_id: string | null; is_template: number }
      | undefined;
    if (!plan) {
      return res.status(404).json({ error: 'Workout plan not found.' });
    }
    if (req.user!.role === 'trainer' && plan.trainer_id !== req.user!.id) {
      return res.status(403).json({ error: 'You can only update workout plans you created.' });
    }

    const nextMemberId =
      parsed.data.memberId !== undefined ? (parsed.data.memberId || null) : plan.member_id;
    const nextIsTemplate =
      parsed.data.isTemplate !== undefined ? (parsed.data.isTemplate ? 1 : 0) : plan.is_template;

    if (nextMemberId) {
      const targetMember = db
        .prepare(`SELECT id, assigned_trainer_id FROM users WHERE id = ? AND role = 'member'`)
        .get(nextMemberId) as { id: string; assigned_trainer_id: string | null } | undefined;
      if (!targetMember) {
        return res.status(404).json({ error: 'Selected member was not found.' });
      }
      if (req.user!.role === 'trainer' && targetMember.assigned_trainer_id !== req.user!.id) {
        return res.status(403).json({ error: 'You can only assign plans to members assigned to you.' });
      }
    }

    const ts = nowIso();
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(`
        UPDATE workout_plans
        SET member_id = ?, is_template = ?, updated_at = ?
        WHERE id = ?
      `).run(nextMemberId, nextIsTemplate, ts, plan.id);

      if (nextMemberId && nextMemberId !== plan.member_id) {
        db.prepare(`
          INSERT INTO notifications (id, user_id, type, title, message, is_read, email_status, created_at)
          VALUES (?, ?, 'workout_reminder', ?, ?, 0, 'not_requested', ?)
        `).run(
          newId(),
          nextMemberId,
          'Workout Plan Assigned',
          `${req.user!.name} assigned "${plan.title}" to your weekly schedule.`,
          ts
        );
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    res.json({ workout: loadWorkoutWithItems(plan.id) });
  })
);

workoutsRouter.post(
  '/:id/sessions',
  authenticate,
  asyncHandler((req, res) => {
    const schema = z.object({
      exerciseId: z.string().trim().optional().nullable(),
      sessionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      completed: z.boolean().default(true),
      durationMinutes: z.number().int().min(0).max(300).optional().default(45),
      notes: z.string().trim().max(300).optional().default(''),
      memberId: z.string().trim().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid session log.' });
    }
    const plan = db.prepare('SELECT id, member_id, trainer_id FROM workout_plans WHERE id = ?').get(req.params.id) as
      | { id: string; member_id: string | null; trainer_id: string | null }
      | undefined;
    if (!plan) return res.status(404).json({ error: 'Workout plan not found.' });

    const targetMemberId =
      req.user!.role === 'member' ? req.user!.id : parsed.data.memberId || plan.member_id || req.user!.id;

    if (req.user!.role === 'member' && plan.member_id && plan.member_id !== req.user!.id) {
      return res.status(403).json({ error: 'You cannot log sessions on another member’s plan.' });
    }

    const id = newId();
    const ts = nowIso();
    const sessionDate = parsed.data.sessionDate || new Date().toISOString().slice(0, 10);
    db.prepare(`
      INSERT INTO workout_sessions (id, workout_plan_id, member_id, exercise_id, session_date, completed, duration_minutes, notes, marked_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      plan.id,
      targetMemberId,
      parsed.data.exerciseId || null,
      sessionDate,
      parsed.data.completed ? 1 : 0,
      parsed.data.durationMinutes,
      parsed.data.notes,
      req.user!.id,
      ts,
      ts
    );

    res.status(201).json({ session: db.prepare('SELECT * FROM workout_sessions WHERE id = ?').get(id) });
  })
);

export const progressRouter = express.Router();

progressRouter.get(
  '/',
  authenticate,
  asyncHandler((req, res) => {
    let memberId = req.user!.id;
    if (req.user!.role !== 'member' && req.query.memberId) {
      memberId = String(req.query.memberId);
      if (req.user!.role === 'trainer') {
        const assigned = db
          .prepare(`SELECT id FROM users WHERE id = ? AND assigned_trainer_id = ?`)
          .get(memberId, req.user!.id);
        if (!assigned) {
          return res.status(403).json({ error: 'You can only view progress for your assigned members.' });
        }
      }
    }

    const records = db
      .prepare('SELECT * FROM fitness_progress WHERE member_id = ? ORDER BY recorded_at ASC')
      .all(memberId) as Array<{
      id: string;
      recorded_at: string;
      weight_kg: number;
      height_cm: number;
      bmi: number;
      chest_cm: number | null;
      waist_cm: number | null;
      arm_cm: number | null;
      body_fat_pct: number | null;
    }>;

    const latest = records[records.length - 1] || null;
    const previous = records.length >= 2 ? records[records.length - 2] : null;
    const memberInfo = db
      .prepare('SELECT fitness_goal, target_weight_kg FROM users WHERE id = ?')
      .get(memberId) as { fitness_goal: string; target_weight_kg: number | null } | undefined;

    res.json({
      records,
      summary: {
        latest,
        previous,
        weightDeltaKg: latest && previous ? Number((latest.weight_kg - previous.weight_kg).toFixed(2)) : null,
        waistDeltaCm:
          latest?.waist_cm != null && previous?.waist_cm != null
            ? Number((latest.waist_cm - previous.waist_cm).toFixed(1))
            : null,
        fitnessGoal: memberInfo?.fitness_goal || '',
        targetWeightKg: memberInfo?.target_weight_kg ?? null,
      },
      bmiDisclaimer:
        'BMI is calculated as weight (kg) divided by height (m)². It is an approximate screening measure and not a medical diagnosis.',
    });
  })
);

progressRouter.post(
  '/',
  authenticate,
  asyncHandler((req, res) => {
    const schema = z.object({
      recordedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      weightKg: z.number().min(20).max(300),
      heightCm: z.number().min(80).max(250),
      chestCm: z.number().min(30).max(200).optional().nullable(),
      waistCm: z.number().min(30).max(200).optional().nullable(),
      armCm: z.number().min(10).max(90).optional().nullable(),
      bodyFatPct: z.number().min(2).max(65).optional().nullable(),
      notes: z.string().trim().max(300).optional().default(''),
      memberId: z.string().trim().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid measurement input.' });
    }
    const d = parsed.data;
    const memberId = req.user!.role === 'member' ? req.user!.id : d.memberId || req.user!.id;
    const heightM = d.heightCm / 100;
    const bmi = Number((d.weightKg / (heightM * heightM)).toFixed(1));
    const recordedAt = d.recordedAt || new Date().toISOString().slice(0, 10);
    const id = newId();

    db.prepare(`
      INSERT INTO fitness_progress (id, member_id, recorded_at, weight_kg, height_cm, bmi, chest_cm, waist_cm, arm_cm, body_fat_pct, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      memberId,
      recordedAt,
      d.weightKg,
      d.heightCm,
      bmi,
      d.chestCm ?? null,
      d.waistCm ?? null,
      d.armCm ?? null,
      d.bodyFatPct ?? null,
      d.notes,
      nowIso()
    );

    res.status(201).json({ record: db.prepare('SELECT * FROM fitness_progress WHERE id = ?').get(id) });
  })
);

export const dietRouter = express.Router();

dietRouter.get(
  '/',
  authenticate,
  asyncHandler((req, res) => {
    let sql = `
      SELECT d.*, m.name AS member_name, t.name AS trainer_name
      FROM diet_plans d
      JOIN users m ON m.id = d.member_id
      LEFT JOIN users t ON t.id = d.trainer_id
    `;
    const params: string[] = [];
    if (req.user!.role === 'member') {
      sql += ' WHERE d.member_id = ?';
      params.push(req.user!.id);
    } else if (req.user!.role === 'trainer') {
      sql += ' WHERE d.trainer_id = ? OR d.member_id IN (SELECT id FROM users WHERE assigned_trainer_id = ?)';
      params.push(req.user!.id, req.user!.id);
    }
    sql += ' ORDER BY d.plan_date DESC, d.created_at DESC';

    const plans = db.prepare(sql).all(...params) as Array<Record<string, unknown> & { id: string }>;
    const enriched = plans.map((p) => {
      const meals = db.prepare('SELECT * FROM diet_meals WHERE diet_plan_id = ?').all(p.id) as Array<{
        calories: number;
        protein_g: number;
        carbs_g: number;
        fats_g: number;
      }>;
      const totals = meals.reduce(
        (acc, meal) => ({
          calories: acc.calories + Number(meal.calories || 0),
          proteinG: acc.proteinG + Number(meal.protein_g || 0),
          carbsG: acc.carbsG + Number(meal.carbs_g || 0),
          fatsG: acc.fatsG + Number(meal.fats_g || 0),
        }),
        { calories: 0, proteinG: 0, carbsG: 0, fatsG: 0 }
      );
      return { ...p, meals, totals };
    });

    res.json({ dietPlans: enriched });
  })
);

dietRouter.post(
  '/',
  authenticate,
  asyncHandler((req, res) => {
    const schema = z.object({
      title: z.string().trim().min(2).max(120),
      planDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      goalCalories: z.number().int().min(800).max(8000).default(2000),
      notes: z.string().trim().max(400).optional().default(''),
      memberId: z.string().trim().optional(),
      meals: z
        .array(
          z.object({
            mealType: z.enum(['breakfast', 'lunch', 'snacks', 'dinner']),
            foodName: z.string().trim().min(1).max(120),
            quantity: z.string().trim().min(1).max(60),
            calories: z.number().min(0).max(5000),
            proteinG: z.number().min(0).max(500),
            carbsG: z.number().min(0).max(800),
            fatsG: z.number().min(0).max(400),
          })
        )
        .min(1, 'Include at least one meal item.'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid diet plan.' });
    }
    const d = parsed.data;
    const memberId = req.user!.role === 'member' ? req.user!.id : d.memberId || req.user!.id;
    const trainerId = req.user!.role === 'trainer' || req.user!.role === 'admin' ? req.user!.id : null;
    const id = newId();
    const ts = nowIso();

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(`
        INSERT INTO diet_plans (id, member_id, trainer_id, title, plan_date, goal_calories, notes, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, memberId, trainerId, d.title, d.planDate, d.goalCalories, d.notes, ts, ts);

      const insertMeal = db.prepare(`
        INSERT INTO diet_meals (id, diet_plan_id, meal_type, food_name, quantity, calories, protein_g, carbs_g, fats_g)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const m of d.meals) {
        insertMeal.run(newId(), id, m.mealType, m.foodName, m.quantity, m.calories, m.proteinG, m.carbsG, m.fatsG);
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    res.status(201).json({ dietPlanId: id, message: 'Diet plan saved.' });
  })
);
