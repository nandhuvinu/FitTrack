import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.ts';

fs.mkdirSync(env.dataDir, { recursive: true });
fs.mkdirSync(env.uploadsDir, { recursive: true });

const dbPath = path.join(env.dataDir, 'fittrack.sqlite');

function removeSqliteArtifacts(targetPath: string) {
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    const file = `${targetPath}${suffix}`;
    if (fs.existsSync(file)) {
      try {
        fs.unlinkSync(file);
      } catch {
        // Ignore cleanup errors on missing/locked auxiliary files
      }
    }
  }
}

function openDatabaseSafe(targetPath: string): DatabaseSync {
  let candidate: DatabaseSync | null = null;
  try {
    candidate = new DatabaseSync(targetPath);
    candidate.exec('PRAGMA foreign_keys = ON;');
    candidate.exec('PRAGMA journal_mode = DELETE;');
    const check = candidate.prepare('PRAGMA quick_check;').get() as Record<string, unknown> | undefined;
    const status = check ? Object.values(check)[0] : null;
    if (status !== 'ok') {
      throw new Error(`SQLite quick_check failed: ${String(status)}`);
    }
    return candidate;
  } catch (err) {
    console.warn(
      'SQLite cache image was malformed; recreating local SQLite database for MongoDB hydration:',
      err instanceof Error ? err.message : String(err)
    );
    try {
      candidate?.close();
    } catch {
      // Ignore close error on corrupt handle
    }
    removeSqliteArtifacts(targetPath);
    const fresh = new DatabaseSync(targetPath);
    fresh.exec('PRAGMA foreign_keys = ON;');
    fresh.exec('PRAGMA journal_mode = DELETE;');
    return fresh;
  }
}

export const db: DatabaseSync = openDatabaseSafe(dbPath);

export function newId() {
  return crypto.randomUUID();
}

export function newQrToken() {
  return `FTK-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
}

export function nowIso() {
  return new Date().toISOString();
}

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin','trainer','member')),
      phone TEXT NOT NULL DEFAULT '',
      gender TEXT NOT NULL DEFAULT '',
      date_of_birth TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      emergency_contact TEXT NOT NULL DEFAULT '',
      fitness_goal TEXT NOT NULL DEFAULT '',
      target_weight_kg REAL,
      avatar_url TEXT NOT NULL DEFAULT '',
      qr_token TEXT UNIQUE,
      assigned_trainer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS trainers (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      specialization TEXT NOT NULL,
      experience_years INTEGER NOT NULL DEFAULT 0,
      certifications TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      hourly_rate_inr INTEGER NOT NULL DEFAULT 0,
      availability_json TEXT NOT NULL DEFAULT '[]',
      is_available INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS exercises (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      muscle_group TEXT NOT NULL,
      difficulty TEXT NOT NULL CHECK(difficulty IN ('beginner','intermediate','advanced')) DEFAULT 'intermediate',
      equipment TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      instructions TEXT NOT NULL DEFAULT '',
      media_url TEXT NOT NULL DEFAULT '',
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS workout_plans (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      goal TEXT NOT NULL DEFAULT 'General Fitness',
      difficulty TEXT NOT NULL CHECK(difficulty IN ('beginner','intermediate','advanced')) DEFAULT 'intermediate',
      trainer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      member_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      is_template INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS workout_plan_items (
      id TEXT PRIMARY KEY,
      workout_plan_id TEXT NOT NULL REFERENCES workout_plans(id) ON DELETE CASCADE,
      exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE RESTRICT,
      day_of_week TEXT NOT NULL,
      sets INTEGER NOT NULL CHECK(sets > 0),
      reps TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL DEFAULT 0,
      rest_seconds INTEGER NOT NULL DEFAULT 60,
      notes TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS workout_sessions (
      id TEXT PRIMARY KEY,
      workout_plan_id TEXT NOT NULL REFERENCES workout_plans(id) ON DELETE CASCADE,
      member_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      exercise_id TEXT REFERENCES exercises(id) ON DELETE SET NULL,
      session_date TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0,
      duration_minutes INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      marked_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS appointments (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      trainer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      appointment_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      session_type TEXT NOT NULL DEFAULT 'Personal Training',
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('pending','confirmed','completed','cancelled')) DEFAULT 'pending',
      cancellation_reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      check_in_time TEXT NOT NULL,
      check_out_time TEXT,
      method TEXT NOT NULL CHECK(method IN ('qr','manual')) DEFAULT 'qr',
      scanned_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS fitness_progress (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recorded_at TEXT NOT NULL,
      weight_kg REAL NOT NULL,
      height_cm REAL NOT NULL,
      bmi REAL NOT NULL,
      chest_cm REAL,
      waist_cm REAL,
      arm_cm REAL,
      body_fat_pct REAL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS diet_plans (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      trainer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      plan_date TEXT NOT NULL,
      goal_calories INTEGER NOT NULL DEFAULT 2000,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS diet_meals (
      id TEXT PRIMARY KEY,
      diet_plan_id TEXT NOT NULL REFERENCES diet_plans(id) ON DELETE CASCADE,
      meal_type TEXT NOT NULL CHECK(meal_type IN ('breakfast','lunch','snacks','dinner')),
      food_name TEXT NOT NULL,
      quantity TEXT NOT NULL,
      calories REAL NOT NULL DEFAULT 0,
      protein_g REAL NOT NULL DEFAULT 0,
      carbs_g REAL NOT NULL DEFAULT 0,
      fats_g REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL DEFAULT 'system',
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      email_status TEXT NOT NULL DEFAULT 'not_requested',
      email_error TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gym_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_attendance_member ON attendance(member_id, check_in_time);
    CREATE INDEX IF NOT EXISTS idx_attendance_active ON attendance(member_id) WHERE check_out_time IS NULL;
    CREATE INDEX IF NOT EXISTS idx_progress_member ON fitness_progress(member_id, recorded_at);
    CREATE INDEX IF NOT EXISTS idx_appointments_trainer_date ON appointments(trainer_id, appointment_date);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
  `);

  applyStartupMigrations();
  seedReferenceCatalog();
  syncEnvAdminIfConfigured();
}

export function applyStartupMigrations() {
  migrateDropMembershipSchema();
  migratePasswordResetAttempts();
}

function migratePasswordResetAttempts() {
  const cols = db.prepare(`PRAGMA table_info(password_resets)`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === 'failed_attempts')) {
    db.exec(`ALTER TABLE password_resets ADD COLUMN failed_attempts INTEGER NOT NULL DEFAULT 0;`);
  }
}

function migrateDropMembershipSchema() {
  const attendanceCols = db.prepare(`PRAGMA table_info(attendance)`).all() as Array<{ name: string }>;
  const hasVerifiedMembershipCol = attendanceCols.some((c) => c.name === 'verified_membership_id');

  const legacyTables = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('memberships', 'payments', 'membership_plans')`
    )
    .all() as Array<{ name: string }>;

  if (!hasVerifiedMembershipCol && legacyTables.length === 0) {
    return;
  }

  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN IMMEDIATE');
  try {
    if (hasVerifiedMembershipCol) {
      db.exec(`
        CREATE TABLE attendance_new (
          id TEXT PRIMARY KEY,
          member_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          check_in_time TEXT NOT NULL,
          check_out_time TEXT,
          method TEXT NOT NULL CHECK(method IN ('qr','manual')) DEFAULT 'qr',
          scanned_by TEXT REFERENCES users(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL
        );
        INSERT INTO attendance_new (id, member_id, check_in_time, check_out_time, method, scanned_by, created_at)
        SELECT id, member_id, check_in_time, check_out_time, method, scanned_by, created_at FROM attendance;
        DROP TABLE attendance;
        ALTER TABLE attendance_new RENAME TO attendance;
        CREATE INDEX IF NOT EXISTS idx_attendance_member ON attendance(member_id, check_in_time);
        CREATE INDEX IF NOT EXISTS idx_attendance_active ON attendance(member_id) WHERE check_out_time IS NULL;
      `);
    }

    db.exec(`
      DROP INDEX IF EXISTS idx_memberships_member;
      DROP INDEX IF EXISTS idx_memberships_end_date;
      DROP INDEX IF EXISTS idx_payments_member;
      DROP TABLE IF EXISTS memberships;
      DROP TABLE IF EXISTS payments;
      DROP TABLE IF EXISTS membership_plans;
    `);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
}

export function seedReferenceCatalog() {
  const ts = nowIso();

  // Default gym configuration
  const existingSettings = db.prepare('SELECT key FROM gym_settings WHERE key = ?').get('general');
  if (!existingSettings) {
    db.prepare('INSERT INTO gym_settings (key, value_json, updated_at) VALUES (?, ?, ?)').run(
      'general',
      JSON.stringify({
        gymName: 'FitTrack Performance Club',
        tagline: 'Strength, conditioning, and measurable progress under one roof.',
        address: '42 Industrial Avenue, Indiranagar, Bengaluru 560038',
        phone: '+91 80 4120 8840',
        email: 'frontdesk@fittrackclub.in',
        openingHours: 'Mon–Sat: 5:30 AM – 10:30 PM · Sun: 7:00 AM – 6:00 PM',
        currency: 'INR',
        taxPercent: 18,
        maxDailyCapacity: 120,
      }),
      ts
    );
  }

  // Baseline exercise library catalog (INSERT OR IGNORE preserves existing IDs while adding new drills)
  const insertEx = db.prepare(`
    INSERT OR IGNORE INTO exercises
      (id, name, category, muscle_group, difficulty, equipment, description, instructions, media_url, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const legacyUrls = [
    '',
    '/src/assets/images/exercise_strength_1798510592524.jpg',
    '/src/assets/images/about_training_floor_1798510592182.jpg',
    '/src/assets/images/exercise_chest_bench_1798527457021.jpg',
    '/src/assets/images/exercise_back_row_1798527458368.jpg',
    '/src/assets/images/exercise_legs_squat_1798527458370.jpg',
    '/src/assets/images/exercise_shoulders_press_1798527458778.jpg',
    '/src/assets/images/exercise_core_conditioning_1798527459686.jpg',
    '/src/assets/images/exercise_pushup_calisthenics_1798527949406.jpg',
    '/src/assets/images/exercise_cable_machine_1798527951927.jpg',
    '/src/assets/images/exercise_back_pullup_1798527951776.jpg',
    '/src/assets/images/exercise_deadlift_hinge_1798527949874.jpg',
    '/src/assets/images/exercise_arms_bicep_curl_1798527949624.jpg',
    '/src/assets/images/exercise_kettlebell_conditioning_1798527950478.jpg',
    '/src/assets/images/exercise_tricep_pushdown_1798559325893.jpg',
    '/src/assets/images/exercise_dumbbell_lunge_1798559326431.jpg',
    '/src/assets/images/exercise_leg_press_1798559327491.jpg',
    '/src/assets/images/exercise_lateral_raise_1798559326757.jpg',
    '/src/assets/images/exercise_battle_ropes_1798559329215.jpg',
    '/src/assets/images/exercise_dumbbell_flye_1798559328776.jpg',
  ];

  const EXERCISE_IMAGE_BY_NAME: Record<string, string> = {
    'Flat Barbell Bench Press': '/assets/exercises/flat-barbell-bench-press.png',
    'Incline Dumbbell Press': '/assets/exercises/incline-dumbbell-press.png',
    'Dumbbell Chest Flye': '/assets/exercises/dumbbell-chest-flye.png',
    'Cable Crossover': '/assets/exercises/cable-crossover.png',
    'Push-Up': '/assets/exercises/push-up.png',
    'Chest Dip': '/assets/exercises/chest-dip.png',
    'Incline Barbell Bench Press': '/assets/exercises/incline-barbell-bench-press.png',
    'Decline Barbell Bench Press': '/assets/exercises/decline-barbell-bench-press.png',
    'Machine Chest Press': '/assets/exercises/machine-chest-press.png',
    'Pec Deck Flye': '/assets/exercises/pec-deck-flye.png',
    'Diamond Push-Up': '/assets/exercises/diamond-push-up.png',
    'Landmine Chest Press': '/assets/exercises/landmine-chest-press.png',
    'Decline Dumbbell Press': '/assets/exercises/decline-dumbbell-press.png',
    'Dumbbell Squeeze Press': '/assets/exercises/dumbbell-squeeze-press.webp',
    'Archer Push-Up': '/assets/exercises/archer-push-up.png',

    'Conventional Deadlift': '/assets/exercises/conventional-deadlift.png',
    'Pull-Up': '/assets/exercises/pull-up.png',
    'Seated Cable Row': '/assets/exercises/seated-cable-row.png',
    'Barbell Bent-Over Row': '/assets/exercises/barbell-bent-over-row.png',
    'Lat Pulldown': '/assets/exercises/lat-pulldown.png',
    'Single-Arm Dumbbell Row': '/assets/exercises/single-arm-dumbbell-row.png',
    'Cable Face Pull': '/assets/exercises/cable-face-pull.png',
    'T-Bar Row': '/assets/exercises/t-bar-row.png',
    'Pendlay Row': '/assets/exercises/pendlay-row.png',
    'Chin-Up': '/assets/exercises/chin-up.png',
    'Straight-Arm Pulldown': '/assets/exercises/straight-arm-pulldown.png',
    'Chest-Supported Dumbbell Row': '/assets/exercises/chest-supported-dumbbell-row.jpg',
    'Back Extension': '/assets/exercises/back-extension.webp',
    'Inverted Row': '/assets/exercises/inverted-row.jpg',
    'Meadows Row': '/assets/exercises/meadows-row.png',

    'Barbell Back Squat': '/assets/exercises/barbell-back-squat.jpg',
    'Romanian Deadlift': '/assets/exercises/romanian-deadlift.png',
    'Walking Dumbbell Lunge': '/assets/exercises/walking-dumbbell-lunge.png',
    'Bulgarian Split Squat': '/assets/exercises/bulgarian-split-squat.jpg',
    'Leg Press': '/assets/exercises/leg-press.webp',
    'Lying Leg Curl': '/assets/exercises/lying-leg-curl.webp',
    'Standing Calf Raise': '/assets/exercises/standing-calf-raise.jpg',
    'Barbell Front Squat': '/assets/exercises/barbell-front-squat.png',
    'Goblet Squat': '/assets/exercises/goblet-squat.png',
    'Sumo Deadlift': '/assets/exercises/sumo-deadlift.webp',
    'Barbell Hip Thrust': '/assets/exercises/barbell-hip-thrust.webp',
    'Leg Extension': '/assets/exercises/leg-extension.webp',
    'Seated Leg Curl': '/assets/exercises/seated-leg-curl.webp',
    'Dumbbell Step-Up': '/assets/exercises/dumbbell-step-up.png',
    'Hack Squat': '/assets/exercises/hack-squat.png',
    'Nordic Hamstring Curl': '/assets/exercises/nordic-hamstring-curl.png',

    'Overhead Barbell Press': '/assets/exercises/overhead-barbell-press.png',
    'Dumbbell Lateral Raise': '/assets/exercises/dumbbell-lateral-raise.png',
    'Seated Dumbbell Shoulder Press': '/assets/exercises/seated-dumbbell-shoulder-press.png',
    'Arnold Press': '/assets/exercises/arnold-press.png',
    'Rear Delt Dumbbell Flye': '/assets/exercises/rear-delt-dumbbell-flye.png',
    'Dumbbell Front Raise': '/assets/exercises/dumbbell-front-raise.png',
    'Cable Lateral Raise': '/assets/exercises/cable-lateral-raise.png',
    'Upright Row': '/assets/exercises/upright-row.png',
    'Dumbbell Shrug': '/assets/exercises/dumbbell-shrug.png',
    'Barbell Shrug': '/assets/exercises/barbell-shrug.png',
    'Landmine Shoulder Press': '/assets/exercises/landmine-shoulder-press.png',
    'Incline Y-Raise': '/assets/exercises/incline-y-raise.png',
    'Machine Shoulder Press': '/assets/exercises/machine-shoulder-press.png',
    'Plate Front Raise': '/assets/exercises/plate-front-raise.png',
    'Behind-the-Back Cable Lateral Raise': '/assets/exercises/behind-the-back-cable-lateral-raise.png',

    'EZ-Bar Bicep Curl': '/assets/exercises/ez-bar-bicep-curl.png',
    'Tricep Rope Pushdown': '/assets/exercises/tricep-rope-pushdown.png',
    'Dumbbell Hammer Curl': '/assets/exercises/dumbbell-hammer-curl.png',
    'Preacher Curl': '/assets/exercises/preacher-curl.png',
    'Overhead Tricep Extension': '/assets/exercises/overhead-tricep-extension.webp',
    'Close-Grip Bench Press': '/assets/exercises/close-grip-bench-press.png',
    'Incline Dumbbell Curl': '/assets/exercises/incline-dumbbell-curl.webp',
    'Concentration Curl': '/assets/exercises/concentration-curl.png',
    'Cable Bicep Curl': '/assets/exercises/cable-bicep-curl.png',
    'Skull Crusher': '/assets/exercises/skull-crusher.png',
    'Tricep Dumbbell Kickback': '/assets/exercises/tricep-dumbbell-kickback.png',
    'Reverse Barbell Curl': '/assets/exercises/reverse-barbell-curl.png',
    'Zottman Curl': '/assets/exercises/zottman-curl.png',
    'Spider Curl': '/assets/exercises/spider-curl.png',
    'Tricep Bench Dip': '/assets/exercises/tricep-bench-dip.png',

    'Plank Hold': '/assets/exercises/plank-hold.png',
    'Hanging Leg Raise': '/assets/exercises/hanging-leg-raise.png',
    'Russian Twist': '/assets/exercises/russian-twist.png',
    'Dead Bug': '/assets/exercises/dead-bug.png',
    'Side Plank': '/assets/exercises/side-plank.png',
    'Cable Woodchopper': '/assets/exercises/cable-woodchopper.png',
    'Ab Wheel Rollout': '/assets/exercises/ab-wheel-rollout.png',
    'Mountain Climber': '/assets/exercises/mountain-climber.png',
    'Bicycle Crunch': '/assets/exercises/bicycle-crunch.png',
    'Hollow Body Hold': '/assets/exercises/hollow-body-hold.png',
    'Reverse Crunch': '/assets/exercises/reverse-crunch.png',
    'Pallof Press': '/assets/exercises/pallof-press.png',

    'Kettlebell Swing': '/assets/exercises/kettlebell-swing.png',
    'Burpee': '/assets/exercises/burpee.png',
    'Farmer Carry': '/assets/exercises/farmer-carry.png',
    'Medicine Ball Slam': '/assets/exercises/medicine-ball-slam.png',
    'Dumbbell Thruster': '/assets/exercises/dumbbell-thruster.png',
    'Battle Rope Waves': '/assets/exercises/battle-rope-waves.png',
    'Box Jump': '/assets/exercises/box-jump.png',
    'Turkish Get-Up': '/assets/exercises/turkish-get-up.png',
    'Sled Push': '/assets/exercises/sled-push.png',
    'Dumbbell Man Maker': '/assets/exercises/dumbbell-man-maker.png',
    'Barbell Clean and Press': '/assets/exercises/barbell-clean-and-press.webp',
    'Jumping Jack': '/assets/exercises/jumping-jack.png',
  };

  const exercises = [
    // Chest
    ['Flat Barbell Bench Press', 'Hypertrophy', 'Chest', 'intermediate', 'Barbell & Bench', 'Primary horizontal press building chest, front deltoids, and triceps strength.', 'Retract shoulder blades, arch slightly, lower bar to mid-chest under control, press cleanly to lockout.'],
    ['Incline Dumbbell Press', 'Hypertrophy', 'Chest', 'beginner', 'Dumbbells & Bench', 'Upper-pectoral pressing variation offering natural shoulder path and balanced stabilization.', 'Set bench to 30 degrees, press dumbbells smoothly upward, lower until elbows sit slightly below torso.'],
    ['Dumbbell Chest Flye', 'Hypertrophy', 'Chest', 'beginner', 'Dumbbells & Bench', 'Isolation movement emphasizing pectoral stretch and horizontal adduction.', 'Lie flat with soft bend in elbows, open arms wide until a gentle chest stretch, squeeze dumbbells back together over mid-chest.'],
    ['Cable Crossover', 'Hypertrophy', 'Chest', 'intermediate', 'Cable Machine', 'Constant-tension cable flye ideal for targeting inner and lower chest fibers.', 'Step forward from high pulleys, slight forward lean, sweep handles downward and across until hands meet, control the return.'],
    ['Push-Up', 'Calisthenics', 'Chest', 'beginner', 'Bodyweight', 'Accessible compound pressing drill engaging chest, shoulders, triceps, and core.', 'Place hands slightly wider than shoulders, keep body rigid from head to heels, lower chest to just above floor, push back up.'],
    ['Chest Dip', 'Calisthenics', 'Chest', 'advanced', 'Parallel Bars', 'Bodyweight compound press favoring lower pectorals and triceps when leaning forward.', 'Grip parallel bars, hinge torso slightly forward, lower shoulders just below elbows under control, press powerfully to lockout.'],
    ['Incline Barbell Bench Press', 'Strength', 'Chest', 'intermediate', 'Barbell & Incline Bench', 'Barbell compound press emphasizing the clavicular (upper) chest and front deltoids.', 'Set bench to 30 degrees, grip slightly outside shoulders, lower bar to upper chest with controlled elbows, press to lockout.'],
    ['Decline Barbell Bench Press', 'Strength', 'Chest', 'intermediate', 'Barbell & Decline Bench', 'Horizontal pressing angle focused on lower pectoral fibers and heavy triceps lockout.', 'Lock feet securely on decline bench, unrack bar steadily, lower to lower chest line, drive upward without bouncing.'],
    ['Machine Chest Press', 'Hypertrophy', 'Chest', 'beginner', 'Chest Press Machine', 'Guided pressing machine offering stable constant tension for chest hypertrophy.', 'Adjust seat so handles align with mid-chest, keep shoulders pinned back, press smoothly forward, control the return.'],
    ['Pec Deck Flye', 'Hypertrophy', 'Chest', 'beginner', 'Pec Deck Machine', 'Fixed-path chest isolation drill maximizing pectoral contraction at the midline.', 'Sit tall with forearms or handles aligned at chest height, sweep arms smoothly together in front of chest, pause, return slowly.'],
    ['Diamond Push-Up', 'Calisthenics', 'Chest', 'intermediate', 'Bodyweight', 'Narrow-grip push-up variation emphasizing inner chest and triceps strength.', 'Form a diamond with thumbs and index fingers under your chest, lower smoothly keeping elbows close, press back to plank.'],
    ['Landmine Chest Press', 'Hypertrophy', 'Chest', 'intermediate', 'Barbell & Landmine', 'Angled pressing movement combining upper-chest tension with core anti-rotation.', 'Stand tall or kneel holding barbell end at chest height, press forward and upward along the arc, lower smoothly to sternum.'],
    ['Decline Dumbbell Press', 'Hypertrophy', 'Chest', 'intermediate', 'Dumbbells & Decline Bench', 'Lower-chest pressing variation allowing deeper stretch and independent arm motion.', 'Lock feet on decline bench, lower dumbbells beside lower chest with controlled elbows, press upward smoothly without locking sharply.'],
    ['Dumbbell Squeeze Press', 'Hypertrophy', 'Chest', 'beginner', 'Dumbbells & Bench', 'Constant inward-tension press heavily activating the inner pectoral fibers.', 'Hold hex dumbbells pressed firmly together over mid-chest, lower straight down while maintaining inward squeeze, press cleanly back up.'],
    ['Archer Push-Up', 'Calisthenics', 'Chest', 'advanced', 'Bodyweight', 'Unilateral-biased push-up shifting most bodyweight onto one side for pressing strength.', 'Set hands very wide, bend one elbow to lower chest toward that hand while keeping the opposite arm straight, alternate sides.'],

    // Back
    ['Conventional Deadlift', 'Strength', 'Back', 'advanced', 'Barbell', 'Full posterior-chain hinge developing hamstrings, glutes, lats, and grip strength.', 'Position bar over mid-foot, hinge hips back with neutral spine, pull slack out, stand tall without hyperextending.'],
    ['Pull-Up', 'Calisthenics', 'Back', 'intermediate', 'Pull-Up Bar', 'Vertical pulling movement strengthening latissimus dorsi, upper back, and biceps.', 'Start from full dead hang, depress scapulae, pull chest toward bar, lower steadily without swinging.'],
    ['Seated Cable Row', 'Hypertrophy', 'Back', 'beginner', 'Cable Machine', 'Controlled horizontal row targeting mid-traps, rhomboids, and lats.', 'Sit upright with braced core, drive elbows back toward ribs, squeeze shoulder blades briefly, extend smoothly.'],
    ['Barbell Bent-Over Row', 'Strength', 'Back', 'intermediate', 'Barbell', 'Heavy horizontal pull building back thickness, lats, and lower-back stability.', 'Hinge torso to roughly 45 degrees with flat spine, row bar toward lower ribcage, pause briefly, lower under control.'],
    ['Lat Pulldown', 'Hypertrophy', 'Back', 'beginner', 'Cable Machine', 'Machine vertical pull ideal for developing lat width and preparing for unassisted pull-ups.', 'Grip bar slightly wider than shoulders, lean back slightly, pull bar to upper chest by driving elbows downward.'],
    ['Single-Arm Dumbbell Row', 'Hypertrophy', 'Back', 'beginner', 'Dumbbell & Bench', 'Unilateral rowing exercise correcting left-right imbalances and reducing lower-back fatigue.', 'Brace one knee and hand on a bench, pull dumbbell back toward your hip keeping elbow tucked, lower fully for a stretch.'],
    ['Cable Face Pull', 'Conditioning', 'Back', 'beginner', 'Cable Machine & Rope', 'Postural upper-back drill strengthening rear deltoids, rhomboids, and external rotators.', 'Set pulley at eye level, pull rope ends beside your temples while rotating thumbs backward, squeeze upper back.'],
    ['T-Bar Row', 'Strength', 'Back', 'intermediate', 'T-Bar Row Machine or Landmine', 'Thick neutral-grip horizontal row loading mid-back, rhomboids, and lats.', 'Straddle bar with knees bent and spine flat, pull handle firmly toward lower chest, lower until arms fully extend.'],
    ['Pendlay Row', 'Strength', 'Back', 'advanced', 'Barbell', 'Strict explosive barbell row performed from a dead stop on the floor each repetition.', 'Set torso parallel to the floor, pull bar rapidly to lower chest without raising hips, return bar completely to the ground.'],
    ['Chin-Up', 'Calisthenics', 'Back', 'intermediate', 'Pull-Up Bar', 'Underhand vertical pull recruiting both lats and biceps through a full range of motion.', 'Grip bar shoulder-width with palms facing you, pull chin smoothly above bar with braced core, lower slowly to full hang.'],
    ['Straight-Arm Pulldown', 'Hypertrophy', 'Back', 'beginner', 'Cable Machine', 'Lat isolation movement removing biceps fatigue to emphasize shoulder extension.', 'Stand back from high pulley with soft elbow bend, sweep bar downward to thighs squeezing lats, return slowly overhead.'],
    ['Chest-Supported Dumbbell Row', 'Hypertrophy', 'Back', 'beginner', 'Dumbbells & Incline Bench', 'Strict rowing variation eliminating lower-back strain and momentum.', 'Lie chest-down on a 30-degree incline bench, row dumbbells upward driving elbows toward hips, pause, lower slowly.'],
    ['Back Extension', 'Conditioning', 'Back', 'beginner', 'Hyperextension Bench', 'Posterior-chain hinge strengthening spinal erectors, glutes, and hamstrings.', 'Position hip pads just below waist, hinge smoothly down with neutral spine, extend up until body forms a straight line.'],
    ['Inverted Row', 'Calisthenics', 'Back', 'beginner', 'Barbell Rack or TRX', 'Horizontal bodyweight pull ideal for building upper-back endurance and pull-up readiness.', 'Hang underneath a fixed bar with body straight, pull chest up to meet the bar by squeezing shoulder blades, lower under control.'],
    ['Meadows Row', 'Hypertrophy', 'Back', 'advanced', 'Barbell & Landmine', 'Single-arm landmine row targeting the lats and upper back through an explosive arc.', 'Stand perpendicular to the barbell end in staggered stance, brace free elbow on knee, row collar upward past torso, lower fully.'],

    // Legs
    ['Barbell Back Squat', 'Strength', 'Legs', 'intermediate', 'Barbell & Rack', 'Foundational lower-body compound lift targeting quadriceps, glutes, and spinal stabilizers.', 'Set bar across upper traps, brace core, descend until thighs break parallel, drive upward through mid-foot.'],
    ['Romanian Deadlift', 'Hypertrophy', 'Legs', 'intermediate', 'Barbell or Dumbbells', 'Hip-hinge accessory emphasizing hamstring stretch and glute development.', 'Keep soft knee bend, slide bar closely down thighs while pushing hips back until deep stretch, return upright.'],
    ['Walking Dumbbell Lunge', 'Conditioning', 'Legs', 'beginner', 'Dumbbells', 'Unilateral lower-body drill improving balance, stride stability, and quad endurance.', 'Step forward into 90-degree knee angles, drive through front heel to step smoothly into next repetition.'],
    ['Bulgarian Split Squat', 'Hypertrophy', 'Legs', 'advanced', 'Dumbbells & Bench', 'Challenging single-leg squat delivering high quad and glute stimulus with minimal axial load.', 'Place rear foot on bench, lower back knee smoothly toward the floor keeping front shin vertical, drive up through front foot.'],
    ['Leg Press', 'Strength', 'Legs', 'beginner', 'Leg Press Machine', 'Supported lower-body press allowing heavy quadriceps and glute loading safely.', 'Position feet shoulder-width on sled, keep lower back pressed into pad, lower until knees reach 90 degrees, press without locking out.'],
    ['Lying Leg Curl', 'Hypertrophy', 'Legs', 'beginner', 'Leg Curl Machine', 'Direct hamstring isolation through knee flexion for balanced leg development.', 'Align knee joint with machine pivot, keep hips flat on pad, curl heels smoothly toward glutes, lower slowly over 3 seconds.'],
    ['Standing Calf Raise', 'Hypertrophy', 'Legs', 'beginner', 'Calf Machine or Dumbbells', 'Ankle-extension lift targeting the gastrocnemius for lower-leg strength and power.', 'Stand tall on edge of step, drop heels slowly into a deep stretch, drive upward onto balls of feet and pause at the top.'],
    ['Barbell Front Squat', 'Strength', 'Legs', 'advanced', 'Barbell & Rack', 'Upright squat variation overloading quadriceps and upper-back thoracic stability.', 'Rest bar across anterior deltoids with high elbows, descend deeply with upright torso, drive smoothly through mid-foot.'],
    ['Goblet Squat', 'Conditioning', 'Legs', 'beginner', 'Dumbbell or Kettlebell', 'Accessible front-loaded squat teaching proper depth, posture, and core bracing.', 'Hold weight vertically against chest, set feet slightly wider than hips, squat between knees with chest tall, stand up.'],
    ['Sumo Deadlift', 'Strength', 'Legs', 'advanced', 'Barbell', 'Wide-stance deadlift variation emphasizing inner thighs, glutes, and upright pulling mechanics.', 'Set feet wide with toes pointed outward, grip bar inside knees, brace core and wedge hips close, drive floor away to stand.'],
    ['Barbell Hip Thrust', 'Hypertrophy', 'Legs', 'intermediate', 'Barbell & Bench', 'Peak glute-building bridge developing hip-extension strength and sprint power.', 'Rest upper back on bench with barbell padded across hips, drive heels into floor until torso is horizontal, squeeze glutes hard.'],
    ['Leg Extension', 'Hypertrophy', 'Legs', 'beginner', 'Leg Extension Machine', 'Direct quadriceps isolation movement emphasizing knee-extension tension.', 'Adjust backrest so knees align with pivot, extend shins smoothly to near-straight, pause at top, lower steadily.'],
    ['Seated Leg Curl', 'Hypertrophy', 'Legs', 'beginner', 'Seated Leg Curl Machine', 'Hip-flexed hamstring curl delivering a deeper stretch across the hamstrings.', 'Secure lap pad firmly over thighs, curl ankles smoothly beneath the seat, control the return to full stretch.'],
    ['Dumbbell Step-Up', 'Conditioning', 'Legs', 'beginner', 'Dumbbells & Plyo Box', 'Unilateral functional leg drill building quad strength, glute control, and knee stability.', 'Place entire foot on box, lean slightly forward and drive through the working heel without pushing off the back leg.'],
    ['Hack Squat', 'Hypertrophy', 'Legs', 'intermediate', 'Hack Squat Machine', 'Machine-guided deep squat maximizing quadriceps tension with solid back support.', 'Stand on sled with shoulders under pads and feet mid-platform, descend deeply keeping lower back flat, drive cleanly up.'],
    ['Nordic Hamstring Curl', 'Strength', 'Legs', 'advanced', 'Partner or Anchor Pad', 'Eccentric-focused bodyweight exercise building exceptional hamstring resilience.', 'Kneel tall with ankles anchored, lower torso slowly forward maintaining straight hips and braced glutes, push lightly back up.'],

    // Shoulders
    ['Overhead Barbell Press', 'Strength', 'Shoulders', 'intermediate', 'Barbell', 'Strict standing press developing anterior deltoids, triceps, and overhead trunk stability.', 'Hold bar at clavicle width, tuck ribs down, press vertically past the face, finish stacked over mid-foot.'],
    ['Dumbbell Lateral Raise', 'Hypertrophy', 'Shoulders', 'beginner', 'Dumbbells', 'Isolation lift targeting the lateral deltoid head for shoulder width.', 'Raise dumbbells slightly forward in the scapular plane to shoulder height, pause briefly, lower slowly.'],
    ['Seated Dumbbell Shoulder Press', 'Hypertrophy', 'Shoulders', 'beginner', 'Dumbbells & Bench', 'Supported overhead press building balanced deltoid size and stability.', 'Sit upright with back supported, start dumbbells at ear level, press smoothly overhead without clanking weights.'],
    ['Arnold Press', 'Hypertrophy', 'Shoulders', 'intermediate', 'Dumbbells & Bench', 'Rotating dumbbell press recruiting anterior and lateral deltoids through a long range of motion.', 'Start with palms facing you at chin height, rotate palms outward as you press overhead, reverse the rotation on descent.'],
    ['Rear Delt Dumbbell Flye', 'Hypertrophy', 'Shoulders', 'beginner', 'Dumbbells', 'Isolation exercise strengthening the posterior deltoids and supporting shoulder health.', 'Hinge forward with flat back, raise light dumbbells out to the sides with slight elbow bend, squeeze rear shoulders.'],
    ['Dumbbell Front Raise', 'Hypertrophy', 'Shoulders', 'beginner', 'Dumbbells', 'Targeted anterior deltoid raise building front shoulder endurance and definition.', 'Stand tall holding dumbbells at thighs, lift arms smoothly forward to shoulder height with braced core, lower slowly.'],
    ['Cable Lateral Raise', 'Hypertrophy', 'Shoulders', 'beginner', 'Cable Machine', 'Constant-tension side-deltoid raise challenging the shoulder right from the bottom.', 'Set pulley at wrist height, stand sideways holding handle, raise arm smoothly out to shoulder level, lower steadily.'],
    ['Upright Row', 'Hypertrophy', 'Shoulders', 'intermediate', 'Barbell or Dumbbells', 'Vertical shoulder pull targeting medial deltoids and upper trapezius.', 'Hold bar slightly wider than shoulder width, pull elbows upward to shoulder height keeping bar close, lower slowly.'],
    ['Dumbbell Shrug', 'Hypertrophy', 'Shoulders', 'beginner', 'Dumbbells', 'Upper-trapezius isolation lift building neck and upper-back thickness.', 'Hold heavy dumbbells at sides, elevate shoulders straight upward toward ears, hold briefly at peak, lower smoothly.'],
    ['Barbell Shrug', 'Strength', 'Shoulders', 'intermediate', 'Barbell', 'Heavy loaded shrug maximizing upper-trap tension and grip endurance.', 'Grip barbell shoulder-width at thigh level, stand tall and lift shoulders vertically without rolling, lower slowly.'],
    ['Landmine Shoulder Press', 'Hypertrophy', 'Shoulders', 'intermediate', 'Barbell & Landmine', 'Joint-friendly angled overhead press ideal for shoulder longevity and core stability.', 'Stand staggered holding barbell end at shoulder height, press smoothly along upward arc without shrugging, control descent.'],
    ['Incline Y-Raise', 'Conditioning', 'Shoulders', 'beginner', 'Light Dumbbells & Bench', 'Scapular stability drill activating lower traps, rear delts, and rotator cuff.', 'Lie chest-down on incline bench, lift light dumbbells overhead into a Y shape with thumbs up, pause, lower slowly.'],
    ['Machine Shoulder Press', 'Hypertrophy', 'Shoulders', 'beginner', 'Shoulder Press Machine', 'Guided overhead pressing machine allowing safe controlled deltoid hypertrophy.', 'Set seat so handles start near ear height, brace back against pad, press smoothly overhead without hyperextending low back.'],
    ['Plate Front Raise', 'Hypertrophy', 'Shoulders', 'beginner', 'Weight Plate', 'Anterior deltoid endurance drill keeping constant symmetrical grip on a bumper plate.', 'Hold plate at 9 and 3 o-clock against thighs, raise straight out to eye level with controlled torso, lower slowly.'],
    ['Behind-the-Back Cable Lateral Raise', 'Hypertrophy', 'Shoulders', 'intermediate', 'Cable Machine', 'Side-deltoid cable variation maximizing early-range stretch across the medial head.', 'Stand sideways with cable running behind your body, sweep handle out and slightly forward to shoulder height, return slowly.'],

    // Arms
    ['EZ-Bar Bicep Curl', 'Hypertrophy', 'Arms', 'beginner', 'EZ Curl Bar', 'Joint-friendly arm isolation focusing on bicep peak and forearm control.', 'Pin elbows near ribs, curl bar upward without leaning back, control the 3-second lowering phase.'],
    ['Tricep Rope Pushdown', 'Hypertrophy', 'Arms', 'beginner', 'Cable Machine', 'Elbow-extension movement building lateral and long tricep heads.', 'Lock elbows at sides, extend downward while flaring rope ends outward, return slowly to 90 degrees.'],
    ['Dumbbell Hammer Curl', 'Hypertrophy', 'Arms', 'beginner', 'Dumbbells', 'Neutral-grip curl emphasizing the brachialis and forearms for fuller arm thickness.', 'Hold dumbbells with palms facing inward, curl smoothly to shoulder height keeping wrists straight, lower under control.'],
    ['Preacher Curl', 'Hypertrophy', 'Arms', 'intermediate', 'EZ Curl Bar & Preacher Bench', 'Strict bicep isolation eliminating torso momentum for peak tension.', 'Rest upper arms flush against angled pad, lower bar nearly to full extension, curl upward squeezing biceps hard.'],
    ['Overhead Tricep Extension', 'Hypertrophy', 'Arms', 'beginner', 'Dumbbell or Cable Rope', 'High-stretch tricep isolation targeting the long head behind the arm.', 'Hold weight overhead with elbows pointing forward, bend elbows behind head, extend smoothly back to lockout.'],
    ['Close-Grip Bench Press', 'Strength', 'Arms', 'intermediate', 'Barbell & Bench', 'Compound pressing lift overloading the triceps alongside chest and shoulders.', 'Grip barbell shoulder-width apart, keep elbows tucked closer to ribs during descent, drive straight up to lockout.'],
    ['Incline Dumbbell Curl', 'Hypertrophy', 'Arms', 'intermediate', 'Dumbbells & Incline Bench', 'Extended-stretch bicep curl maximizing tension on the long head of the biceps.', 'Sit back on a 45-degree bench with arms hanging straight down, curl dumbbells smoothly without swinging elbows forward.'],
    ['Concentration Curl', 'Hypertrophy', 'Arms', 'beginner', 'Dumbbell & Bench', 'Single-arm seated isolation curl enforcing strict peak bicep contraction.', 'Brace elbow against inner thigh, curl dumbbell slowly toward shoulder, squeeze hard at the top, lower fully.'],
    ['Cable Bicep Curl', 'Hypertrophy', 'Arms', 'beginner', 'Cable Machine', 'Smooth constant-tension curl maintaining resistance throughout the full arc.', 'Attach straight or EZ bar to low pulley, keep elbows stationary at sides, curl up and lower slowly with control.'],
    ['Skull Crusher', 'Hypertrophy', 'Arms', 'intermediate', 'EZ Curl Bar & Bench', 'Lying tricep extension building mass across the lateral and long heads.', 'Hold bar over shoulders on flat bench, bend elbows to lower bar toward forehead under control, extend back cleanly.'],
    ['Tricep Dumbbell Kickback', 'Hypertrophy', 'Arms', 'beginner', 'Dumbbells', 'Isolated triceps contraction emphasizing lockout strength with light weights.', 'Hinge torso parallel to floor with elbows pinned high, extend forearms straight back, squeeze triceps, return smoothly.'],
    ['Reverse Barbell Curl', 'Hypertrophy', 'Arms', 'beginner', 'Barbell or EZ Bar', 'Overhand curl strengthening forearm extensors, brachioradialis, and grip.', 'Grip bar shoulder-width with palms facing down, curl upward keeping wrists neutral, lower slowly over 2 to 3 seconds.'],
    ['Zottman Curl', 'Hypertrophy', 'Arms', 'intermediate', 'Dumbbells', 'Combination curl training both biceps on the ascent and forearms on the eccentric descent.', 'Curl dumbbells palms-up to shoulders, rotate palms downward at the top, lower slowly over 3 seconds, rotate back at bottom.'],
    ['Spider Curl', 'Hypertrophy', 'Arms', 'intermediate', 'EZ Curl Bar & Incline Bench', 'Chest-supported strict curl maximizing peak contraction at the top of the bicep.', 'Lie chest-down over incline bench with arms hanging straight below shoulders, curl smoothly upward, pause, lower steadily.'],
    ['Tricep Bench Dip', 'Calisthenics', 'Arms', 'beginner', 'Flat Bench', 'Accessible bodyweight press developing triceps endurance and shoulder extension.', 'Place hands on bench edge behind hips with legs extended, lower torso vertically until elbows hit 90 degrees, press back up.'],

    // Core
    ['Plank Hold', 'Core', 'Core', 'beginner', 'Mat', 'Anti-extension core stability drill supporting safe heavy compound lifting.', 'Align shoulders over elbows, squeeze glutes and quads, maintain straight line from head to heels.'],
    ['Hanging Leg Raise', 'Core', 'Core', 'advanced', 'Pull-Up Bar', 'High-tension lower-ab and hip-flexor exercise improving trunk control.', 'Hang steadily from bar, tuck pelvis under and raise straight or bent legs toward chest without swinging, lower slowly.'],
    ['Russian Twist', 'Core', 'Core', 'beginner', 'Medicine Ball or Plate', 'Rotational core drill strengthening obliques and anti-rotation stability.', 'Sit balanced with knees bent and spine tall, lean back slightly, rotate ribcage smoothly side to side tapping weight lightly.'],
    ['Dead Bug', 'Core', 'Core', 'beginner', 'Mat', 'Controlled core coordination drill reinforcing neutral lower-back bracing.', 'Lie supine with arms vertical and knees bent at 90 degrees, extend opposite arm and leg while pressing low back to floor.'],
    ['Side Plank', 'Core', 'Core', 'beginner', 'Mat', 'Lateral core endurance hold targeting the obliques and hip stabilizers.', 'Stack elbow beneath shoulder with feet together, lift hips into a straight diagonal line, hold steadily on both sides.'],
    ['Cable Woodchopper', 'Core', 'Core', 'intermediate', 'Cable Machine', 'Dynamic rotational core exercise developing torso power and anti-rotation control.', 'Set pulley high or low, grip handle with both hands, rotate through ribcage and hips keeping arms extended.'],
    ['Ab Wheel Rollout', 'Core', 'Core', 'advanced', 'Ab Wheel & Mat', 'Demanding anti-extension exercise heavily challenging the entire anterior core.', 'Kneel with wheel under shoulders, brace glutes and abs, roll forward slowly without sagging hips, pull back smoothly.'],
    ['Mountain Climber', 'Conditioning', 'Core', 'beginner', 'Mat', 'Fast-paced plank drill combining dynamic core bracing with cardiovascular conditioning.', 'Start in high plank with wrists under shoulders, drive alternating knees rapidly toward chest while keeping hips level.'],
    ['Bicycle Crunch', 'Core', 'Core', 'beginner', 'Mat', 'Controlled alternating crunch engaging rectus abdominis and obliques together.', 'Lie on back with hands gently behind ears, bring opposite elbow toward bent knee while extending other leg straight.'],
    ['Hollow Body Hold', 'Core', 'Core', 'intermediate', 'Mat', 'Gymnastics-style static brace strengthening the entire deep anterior core chain.', 'Lie supine, press lower back firmly into mat, lift straight legs and shoulder blades slightly off floor, hold steadily.'],
    ['Reverse Crunch', 'Core', 'Core', 'beginner', 'Mat', 'Controlled spinal-flexion crunch emphasizing the lower abdominal fibers.', 'Lie flat with knees bent at 90 degrees, curl pelvis smoothly upward lifting hips slightly off mat, lower without swinging.'],
    ['Pallof Press', 'Core', 'Core', 'beginner', 'Cable Machine', 'Anti-rotation stability drill building resilient core bracing under lateral load.', 'Stand perpendicular to mid-pulley holding handle at sternum, press straight out resisting torso rotation, pause, return slowly.'],

    // Full Body
    ['Kettlebell Swing', 'Conditioning', 'Full Body', 'intermediate', 'Kettlebell', 'Explosive hip-hinge conditioning exercise raising aerobic output and posterior power.', 'Hinge sharply to hike bell back, snap hips forward to float bell to chest height, absorb descent smoothly.'],
    ['Burpee', 'Conditioning', 'Full Body', 'intermediate', 'Bodyweight', 'High-output bodyweight drill combining squat, plank, push-up, and jump.', 'Drop hands to floor, kick back into crisp plank, lower chest down, snap feet forward, jump softly with arms overhead.'],
    ['Farmer Carry', 'Strength', 'Full Body', 'beginner', 'Heavy Dumbbells or Kettlebells', 'Loaded carry building grip strength, upper-back stability, and core endurance.', 'Stand tall with heavy weights at sides, retract shoulders, take brisk steady steps keeping torso completely upright.'],
    ['Medicine Ball Slam', 'Conditioning', 'Full Body', 'beginner', 'Medicine Ball', 'Explosive total-body power movement ideal for metabolic conditioning circuits.', 'Reach ball tall overhead extending hips, brace core and slam ball powerfully straight down, catch or reset with flat back.'],
    ['Dumbbell Thruster', 'Conditioning', 'Full Body', 'intermediate', 'Dumbbells', 'Compound squat-to-overhead-press flow driving total-body strength and heart rate.', 'Hold dumbbells at shoulders, squat smoothly to depth, drive upward using leg momentum to press weights straight overhead.'],
    ['Battle Rope Waves', 'Conditioning', 'Full Body', 'intermediate', 'Battle Ropes', 'High-intensity upper-body and core conditioning drill building anaerobic stamina.', 'Drop into athletic half-squat, alternate arms rapidly to create steady waves down the ropes while keeping torso stable.'],
    ['Box Jump', 'Conditioning', 'Full Body', 'intermediate', 'Plyometric Box', 'Explosive lower-body plyometric drill developing vertical power and landing mechanics.', 'Hinge arms back, jump powerfully upward landing softly in a half-squat on top of the box, stand tall, step down safely.'],
    ['Turkish Get-Up', 'Conditioning', 'Full Body', 'advanced', 'Kettlebell or Dumbbell', 'Slow total-body mobility and stability sequence building shoulder control from floor to standing.', 'Press bell vertically from supine, roll to elbow then hand, sweep leg through to half-kneeling, stand tall keeping arm locked.'],
    ['Sled Push', 'Conditioning', 'Full Body', 'intermediate', 'Prowler Sled', 'Low-impact metabolic power drive building lower-body endurance and sprint acceleration.', 'Set hands high or low on sled poles with flat spine, drive forcefully through alternating legs keeping steady forward lean.'],
    ['Dumbbell Man Maker', 'Conditioning', 'Full Body', 'advanced', 'Dumbbells', 'Intense full-body complex linking push-up, renegade row, clean, squat, and press.', 'Perform a push-up on dumbbells, row each side, jump feet forward, squat clean dumbbells to shoulders, finish with thruster press.'],
    ['Barbell Clean and Press', 'Strength', 'Full Body', 'advanced', 'Barbell', 'Explosive Olympic-inspired lift developing full-body power from floor to overhead.', 'Pull bar explosively from shins into front rack quarter-squat, stand upright, brace core and press bar cleanly overhead.'],
    ['Jumping Jack', 'Conditioning', 'Full Body', 'beginner', 'Bodyweight', 'Classic low-equipment aerobic warm-up raising heart rate and shoulder mobility.', 'Start feet together and arms down, jump feet wide while sweeping arms overhead, return rhythmically to starting posture.'],
  ] as const;

  const legacyPlaceholders = legacyUrls.map(() => '?').join(', ');
  const updateLegacyMedia = db.prepare(`
    UPDATE exercises
    SET media_url = ?, updated_at = ?
    WHERE name = ?
      AND media_url != ?
      AND (media_url IN (${legacyPlaceholders}) OR media_url LIKE '/assets/exercises/%')
  `);

  for (const [name, cat, muscle, diff, equip, desc, instr] of exercises) {
    const media = EXERCISE_IMAGE_BY_NAME[name] || '';
    insertEx.run(newId(), name, cat, muscle, diff, equip, desc, instr, media, ts, ts);
    updateLegacyMedia.run(media, ts, name, media, ...legacyUrls);
  }
}

function syncEnvAdminIfConfigured() {
  if (!env.adminSetupEmail || !env.adminSetupPassword) return;
  const existing = db.prepare('SELECT id, role FROM users WHERE email = ?').get(env.adminSetupEmail) as
    | { id: string; role: string }
    | undefined;
  const hash = bcrypt.hashSync(env.adminSetupPassword, 12);
  const ts = nowIso();
  if (!existing) {
    db.prepare(`
      INSERT INTO users (id, name, email, password_hash, role, qr_token, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'admin', ?, 1, ?, ?)
    `).run(newId(), 'Gym Administrator', env.adminSetupEmail, hash, newQrToken(), ts, ts);
  } else if (existing.role === 'admin') {
    db.prepare('UPDATE users SET password_hash = ?, is_active = 1, updated_at = ? WHERE id = ?').run(
      hash,
      ts,
      existing.id
    );
  }
}

