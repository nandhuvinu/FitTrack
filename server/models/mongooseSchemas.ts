import mongoose from 'mongoose';

const { Schema } = mongoose;

export const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['admin', 'trainer', 'member'], default: 'member', index: true },
    phone: { type: String, trim: true, default: '' },
    gender: { type: String, enum: ['male', 'female', 'other', ''], default: '' },
    dateOfBirth: { type: String, default: '' },
    address: { type: String, default: '' },
    emergencyContact: { type: String, default: '' },
    fitnessGoal: { type: String, default: '' },
    targetWeightKg: { type: Number, default: null },
    avatarUrl: { type: String, default: '' },
    qrToken: { type: String, unique: true, sparse: true, index: true },
    assignedTrainerId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export const trainerSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    specialization: { type: String, required: true, trim: true },
    experienceYears: { type: Number, required: true, min: 0 },
    certifications: { type: String, default: '' },
    bio: { type: String, default: '' },
    hourlyRateInr: { type: Number, default: 0 },
    availability: [
      {
        day: { type: String, required: true },
        start: { type: String, required: true },
        end: { type: String, required: true },
      },
    ],
    isAvailable: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const exerciseSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    category: { type: String, required: true, index: true },
    muscleGroup: { type: String, required: true, index: true },
    difficulty: { type: String, enum: ['beginner', 'intermediate', 'advanced'], default: 'intermediate', index: true },
    equipment: { type: String, default: '' },
    description: { type: String, default: '' },
    instructions: { type: String, default: '' },
    mediaUrl: { type: String, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export const workoutPlanSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    goal: { type: String, default: 'General Fitness' },
    difficulty: { type: String, enum: ['beginner', 'intermediate', 'advanced'], default: 'intermediate' },
    trainerId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    memberId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    isTemplate: { type: Boolean, default: false },
    items: [
      {
        exerciseId: { type: Schema.Types.ObjectId, ref: 'Exercise', required: true },
        dayOfWeek: { type: String, required: true },
        sets: { type: Number, required: true, min: 1 },
        reps: { type: String, required: true },
        durationMinutes: { type: Number, default: 0 },
        restSeconds: { type: Number, default: 60 },
        notes: { type: String, default: '' },
      },
    ],
  },
  { timestamps: true }
);

export const workoutSessionSchema = new Schema(
  {
    workoutPlanId: { type: Schema.Types.ObjectId, ref: 'WorkoutPlan', required: true, index: true },
    memberId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    exerciseId: { type: Schema.Types.ObjectId, ref: 'Exercise', default: null },
    sessionDate: { type: Date, required: true, index: true },
    completed: { type: Boolean, default: false },
    durationMinutes: { type: Number, default: 0 },
    notes: { type: String, default: '' },
    markedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export const appointmentSchema = new Schema(
  {
    memberId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    trainerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    appointmentDate: { type: String, required: true, index: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    sessionType: { type: String, default: 'Personal Training' },
    notes: { type: String, default: '' },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'completed', 'cancelled'],
      default: 'pending',
      index: true,
    },
    cancellationReason: { type: String, default: '' },
  },
  { timestamps: true }
);

export const attendanceSchema = new Schema(
  {
    memberId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    checkInTime: { type: Date, required: true, index: true },
    checkOutTime: { type: Date, default: null },
    method: { type: String, enum: ['qr', 'manual'], default: 'qr' },
    scannedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export const fitnessProgressSchema = new Schema(
  {
    memberId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    recordedAt: { type: Date, required: true, index: true },
    weightKg: { type: Number, required: true, min: 1 },
    heightCm: { type: Number, required: true, min: 50 },
    bmi: { type: Number, required: true },
    chestCm: { type: Number, default: null },
    waistCm: { type: Number, default: null },
    armCm: { type: Number, default: null },
    bodyFatPct: { type: Number, default: null },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

export const dietPlanSchema = new Schema(
  {
    memberId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    trainerId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    title: { type: String, required: true, trim: true },
    planDate: { type: String, required: true, index: true },
    goalCalories: { type: Number, default: 2000 },
    notes: { type: String, default: '' },
    meals: [
      {
        mealType: { type: String, enum: ['breakfast', 'lunch', 'snacks', 'dinner'], required: true },
        foodName: { type: String, required: true },
        quantity: { type: String, required: true },
        calories: { type: Number, required: true, min: 0 },
        proteinG: { type: Number, required: true, min: 0 },
        carbsG: { type: Number, required: true, min: 0 },
        fatsG: { type: Number, required: true, min: 0 },
      },
    ],
  },
  { timestamps: true }
);

export const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: {
      type: String,
      enum: ['session_upcoming', 'workout_reminder', 'appointment_update', 'system'],
      default: 'system',
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    isRead: { type: Boolean, default: false, index: true },
    emailStatus: { type: String, enum: ['not_requested', 'sent', 'failed', 'not_configured'], default: 'not_requested' },
    emailError: { type: String, default: '' },
  },
  { timestamps: true }
);

export async function connectMongoIfConfigured(uri: string) {
  if (!uri) {
    return false;
  }
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  return true;
}

export function isMongoConnected() {
  return mongoose.connection.readyState === 1;
}

export const MongoModels = {
  User: mongoose.models.User || mongoose.model('User', userSchema),
  Trainer: mongoose.models.Trainer || mongoose.model('Trainer', trainerSchema),
  Exercise: mongoose.models.Exercise || mongoose.model('Exercise', exerciseSchema),
  WorkoutPlan: mongoose.models.WorkoutPlan || mongoose.model('WorkoutPlan', workoutPlanSchema),
  WorkoutSession: mongoose.models.WorkoutSession || mongoose.model('WorkoutSession', workoutSessionSchema),
  Appointment: mongoose.models.Appointment || mongoose.model('Appointment', appointmentSchema),
  Attendance: mongoose.models.Attendance || mongoose.model('Attendance', attendanceSchema),
  FitnessProgress: mongoose.models.FitnessProgress || mongoose.model('FitnessProgress', fitnessProgressSchema),
  DietPlan: mongoose.models.DietPlan || mongoose.model('DietPlan', dietPlanSchema),
  Notification: mongoose.models.Notification || mongoose.model('Notification', notificationSchema),
};
