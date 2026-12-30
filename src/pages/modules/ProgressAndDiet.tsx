import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
} from 'recharts';
import { Plus, Trash2 } from 'lucide-react';
import { api, extractErrorMessage, formatDate } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  Button,
  Card,
  EmptyState,
  Input,
  LoadingRows,
  Modal,
  PageHeader,
  Select,
  StatTile,
  Textarea,
} from '../../components/ui/Primitives';

interface ProgressRecord {
  id: string;
  recorded_at: string;
  weight_kg: number;
  height_cm: number;
  bmi: number;
  chest_cm: number | null;
  waist_cm: number | null;
  arm_cm: number | null;
  body_fat_pct: number | null;
  notes: string;
}

export function FitnessProgressPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isStaff = user?.role === 'trainer' || user?.role === 'admin';

  const [members, setMembers] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [records, setRecords] = useState<ProgressRecord[]>([]);
  const [summary, setSummary] = useState<{
    latest: ProgressRecord | null;
    previous: ProgressRecord | null;
    weightDeltaKg: number | null;
    waistDeltaCm: number | null;
    fitnessGoal: string;
    targetWeightKg: number | null;
  } | null>(null);
  const [bmiDisclaimer, setBmiDisclaimer] = useState('');
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  const [form, setForm] = useState({
    recordedAt: new Date().toISOString().slice(0, 10),
    weightKg: '',
    heightCm: '',
    chestCm: '',
    waistCm: '',
    armCm: '',
    bodyFatPct: '',
    notes: '',
  });

  useEffect(() => {
    if (isStaff) {
      api
        .get('/users/members')
        .then((res) => {
          const list = res.data.members || [];
          setMembers(list);
          if (list.length > 0) setSelectedMemberId(list[0].id);
        })
        .catch(() => {});
    }
  }, [isStaff]);

  const loadProgress = async () => {
    if (isStaff && !selectedMemberId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.get('/progress', {
        params: isStaff ? { memberId: selectedMemberId } : undefined,
      });
      setRecords(data.records || []);
      setSummary(data.summary || null);
      setBmiDisclaimer(data.bmiDisclaimer || '');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProgress();
  }, [selectedMemberId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/progress', {
        recordedAt: form.recordedAt,
        weightKg: Number(form.weightKg),
        heightCm: Number(form.heightCm),
        chestCm: form.chestCm ? Number(form.chestCm) : null,
        waistCm: form.waistCm ? Number(form.waistCm) : null,
        armCm: form.armCm ? Number(form.armCm) : null,
        bodyFatPct: form.bodyFatPct ? Number(form.bodyFatPct) : null,
        notes: form.notes,
        memberId: isStaff ? selectedMemberId : undefined,
      });
      toast.success('Progress measurement recorded.');
      setOpen(false);
      setForm({ ...form, weightKg: '', chestCm: '', waistCm: '', armCm: '', bodyFatPct: '', notes: '' });
      loadProgress();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const chartData = records.map((r) => ({
    date: formatDate(r.recorded_at),
    weight: r.weight_kg,
    bmi: r.bmi,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fitness Progress"
        description="Track body weight, circumferences, body fat, and BMI over time."
        actions={
          <>
            {isStaff && members.length > 0 && (
              <Select
                value={selectedMemberId}
                onChange={(e) => setSelectedMemberId(e.target.value)}
                aria-label="Select member"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </Select>
            )}
            <Button onClick={() => setOpen(true)} disabled={isStaff && !selectedMemberId}>
              <Plus className="w-4 h-4" />
              Log Measurement
            </Button>
          </>
        }
      />

      {bmiDisclaimer && (
        <p className="text-xs text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-800 rounded-lg px-4 py-2.5 bg-white dark:bg-[#1E1E1E]">
          {bmiDisclaimer}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile
          label="Current Weight"
          value={summary?.latest ? `${summary.latest.weight_kg} kg` : '—'}
          subtext={
            summary?.weightDeltaKg != null
              ? `${summary.weightDeltaKg > 0 ? '+' : ''}${summary.weightDeltaKg} kg vs previous`
              : 'Log two entries to compare'
          }
        />
        <StatTile
          label="Latest BMI (Screening)"
          value={summary?.latest ? summary.latest.bmi.toFixed(1) : '—'}
          subtext={summary?.latest ? `${summary.latest.height_cm} cm height` : 'Weight (kg) / Height (m)²'}
        />
        <StatTile
          label="Waist Measurement"
          value={summary?.latest?.waist_cm != null ? `${summary.latest.waist_cm} cm` : '—'}
          subtext={
            summary?.waistDeltaCm != null
              ? `${summary.waistDeltaCm > 0 ? '+' : ''}${summary.waistDeltaCm} cm vs previous`
              : 'Optional measurement'
          }
        />
        <StatTile
          label="Target Weight"
          value={summary?.targetWeightKg != null ? `${summary.targetWeightKg} kg` : '—'}
          subtext={summary?.fitnessGoal || 'Set goal in profile'}
        />
      </div>

      {loading ? (
        <LoadingRows rows={4} />
      ) : records.length === 0 ? (
        <EmptyState
          title="No progress records yet"
          description="Record your first weight and height measurement to calculate BMI and start tracking trend lines."
          action={<Button onClick={() => setOpen(true)} disabled={isStaff && !selectedMemberId}>Log First Entry</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-7 p-6">
            <h2 className="font-display text-base font-bold text-[#111111] dark:text-white mb-4">
              Body Weight Trend (kg)
            </h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,120,120,0.2)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#888" />
                  <YAxis tick={{ fontSize: 11 }} stroke="#888" domain={['dataMin - 2', 'dataMax + 2']} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#1E1E1E', border: '1px solid #333', borderRadius: 8, color: '#fff', fontSize: 12 }}
                  />
                  <Line type="monotone" dataKey="weight" stroke="#C6FF00" strokeWidth={2.5} dot={{ r: 4, fill: '#111111', stroke: '#C6FF00', strokeWidth: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="lg:col-span-5 p-6">
            <h2 className="font-display text-base font-bold text-[#111111] dark:text-white mb-4">
              BMI History
            </h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,120,120,0.2)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#888" />
                  <YAxis tick={{ fontSize: 11 }} stroke="#888" />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#1E1E1E', border: '1px solid #333', borderRadius: 8, color: '#fff', fontSize: 12 }}
                  />
                  <Bar dataKey="bmi" fill="#111111" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="lg:col-span-12 p-6 overflow-x-auto">
            <h2 className="font-display text-base font-bold text-[#111111] dark:text-white mb-4">
              Measurement History
            </h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                  <th className="pb-2 pr-4 font-medium">Date</th>
                  <th className="pb-2 pr-4 font-medium text-right">Weight (kg)</th>
                  <th className="pb-2 pr-4 font-medium text-right">Height (cm)</th>
                  <th className="pb-2 pr-4 font-medium text-right">BMI</th>
                  <th className="pb-2 pr-4 font-medium text-right">Chest (cm)</th>
                  <th className="pb-2 pr-4 font-medium text-right">Waist (cm)</th>
                  <th className="pb-2 pr-4 font-medium text-right">Arm (cm)</th>
                  <th className="pb-2 font-medium text-right">Body Fat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/70">
                {[...records].reverse().map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-4 font-mono tabular-nums">{formatDate(r.recorded_at)}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{r.weight_kg}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{r.height_cm}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums font-semibold">{r.bmi.toFixed(1)}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-neutral-500">{r.chest_cm ?? '—'}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-neutral-500">{r.waist_cm ?? '—'}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-neutral-500">{r.arm_cm ?? '—'}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-neutral-500">
                      {r.body_fat_pct != null ? `${r.body_fat_pct}%` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Log Fitness Measurement">
        <form onSubmit={handleSave} className="space-y-4">
          <Input label="Date" type="date" required value={form.recordedAt} onChange={(e) => setForm({ ...form, recordedAt: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Weight (kg)" type="number" step="0.1" required value={form.weightKg} onChange={(e) => setForm({ ...form, weightKg: e.target.value })} />
            <Input label="Height (cm)" type="number" step="0.5" required value={form.heightCm} onChange={(e) => setForm({ ...form, heightCm: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Input label="Chest (cm)" type="number" step="0.5" value={form.chestCm} onChange={(e) => setForm({ ...form, chestCm: e.target.value })} />
            <Input label="Waist (cm)" type="number" step="0.5" value={form.waistCm} onChange={(e) => setForm({ ...form, waistCm: e.target.value })} />
            <Input label="Arm (cm)" type="number" step="0.5" value={form.armCm} onChange={(e) => setForm({ ...form, armCm: e.target.value })} />
            <Input label="Body fat %" type="number" step="0.1" value={form.bodyFatPct} onChange={(e) => setForm({ ...form, bodyFatPct: e.target.value })} />
          </div>
          <Textarea label="Notes" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Save Record</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

interface DietPlanItem {
  id: string;
  title: string;
  plan_date: string;
  goal_calories: number;
  member_name: string;
  trainer_name: string | null;
  notes: string;
  meals: Array<{
    id: string;
    meal_type: string;
    food_name: string;
    quantity: string;
    calories: number;
    protein_g: number;
    carbs_g: number;
    fats_g: number;
  }>;
  totals: { calories: number; proteinG: number; carbsG: number; fatsG: number };
}

interface MealDraft {
  mealType: 'breakfast' | 'lunch' | 'snacks' | 'dinner';
  foodName: string;
  quantity: string;
  calories: string;
  proteinG: string;
  carbsG: string;
  fatsG: string;
}

const MEAL_TYPE_ORDER: Array<MealDraft['mealType']> = ['breakfast', 'lunch', 'snacks', 'dinner'];

function createEmptyMeal(mealType: MealDraft['mealType'] = 'breakfast'): MealDraft {
  return {
    mealType,
    foodName: '',
    quantity: '',
    calories: '',
    proteinG: '',
    carbsG: '',
    fatsG: '',
  };
}

const NUMBER_NO_SPIN =
  'font-mono tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none';

export function DietPlannerPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isStaff = user?.role === 'trainer' || user?.role === 'admin';

  const [plans, setPlans] = useState<DietPlanItem[]>([]);
  const [members, setMembers] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [planDate, setPlanDate] = useState(new Date().toISOString().slice(0, 10));
  const [goalCalories, setGoalCalories] = useState('2200');
  const [memberId, setMemberId] = useState('');
  const [notes, setNotes] = useState('');
  const [meals, setMeals] = useState<MealDraft[]>([createEmptyMeal('breakfast')]);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/diet');
      setPlans(data.dietPlans || []);
      if (isStaff) {
        const mRes = await api.get('/users/members');
        setMembers(mRes.data.members || []);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const resetForm = () => {
    setTitle('');
    setPlanDate(new Date().toISOString().slice(0, 10));
    setGoalCalories('2200');
    setMemberId('');
    setNotes('');
    setMeals([createEmptyMeal('breakfast')]);
  };

  const updateMeal = <K extends keyof MealDraft>(idx: number, field: K, value: MealDraft[K]) => {
    setMeals((prev) => prev.map((meal, i) => (i === idx ? { ...meal, [field]: value } : meal)));
  };

  const addMealRow = () => {
    const used = new Set(meals.map((m) => m.mealType));
    const nextType = MEAL_TYPE_ORDER.find((t) => !used.has(t)) || 'snacks';
    setMeals((prev) => [...prev, createEmptyMeal(nextType)]);
  };

  const draftTotals = meals.reduce(
    (acc, m) => ({
      calories: acc.calories + (Number(m.calories) || 0),
      proteinG: acc.proteinG + (Number(m.proteinG) || 0),
      carbsG: acc.carbsG + (Number(m.carbsG) || 0),
      fatsG: acc.fatsG + (Number(m.fatsG) || 0),
    }),
    { calories: 0, proteinG: 0, carbsG: 0, fatsG: 0 }
  );

  const numericGoal = Number(goalCalories) || 0;
  const caloriePct = numericGoal > 0 ? Math.min(100, Math.round((draftTotals.calories / numericGoal) * 100)) : 0;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || title.trim().length < 2) {
      toast.error('Please enter a plan title of at least 2 characters.');
      return;
    }
    setSaving(true);
    try {
      await api.post('/diet', {
        title: title.trim(),
        planDate,
        goalCalories: Math.round(Number(goalCalories) || 2200),
        notes: notes.trim(),
        memberId: isStaff ? memberId || undefined : undefined,
        meals: meals.map((m) => ({
          mealType: m.mealType,
          foodName: m.foodName.trim(),
          quantity: m.quantity.trim(),
          calories: Number(m.calories) || 0,
          proteinG: Number(m.proteinG) || 0,
          carbsG: Number(m.carbsG) || 0,
          fatsG: Number(m.fatsG) || 0,
        })),
      });
      toast.success('Diet plan saved.');
      setOpen(false);
      resetForm();
      load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Diet & Nutrition Planner"
        description="Log breakfast, lunch, snacks, and dinner with calorie and macro totals."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="w-4 h-4" />
            New Diet Plan
          </Button>
        }
      />

      {loading ? (
        <LoadingRows rows={4} />
      ) : plans.length === 0 ? (
        <EmptyState
          title="No diet plans created yet"
          description="Build a daily meal plan with protein, carb, and fat targets to keep nutrition aligned with training."
          action={<Button onClick={() => setOpen(true)}>Create Diet Plan</Button>}
        />
      ) : (
        <div className="space-y-5">
          {plans.map((p) => (
            <Card key={p.id} className="p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#111111] dark:text-white">{p.title}</h2>
                  <p className="text-xs text-neutral-500 mt-1">
                    {formatDate(p.plan_date)} · {p.member_name}
                    {p.trainer_name ? ` · Assigned by ${p.trainer_name}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap gap-5 font-mono text-xs tabular-nums">
                  <div><span className="text-neutral-500">Calories</span> <strong className="ml-1">{Math.round(p.totals.calories)} / {p.goal_calories}</strong></div>
                  <div><span className="text-neutral-500">Protein</span> <strong className="ml-1">{Math.round(p.totals.proteinG)}g</strong></div>
                  <div><span className="text-neutral-500">Carbs</span> <strong className="ml-1">{Math.round(p.totals.carbsG)}g</strong></div>
                  <div><span className="text-neutral-500">Fats</span> <strong className="ml-1">{Math.round(p.totals.fatsG)}g</strong></div>
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                      <th className="pb-2 pr-4 font-medium">Meal</th>
                      <th className="pb-2 pr-4 font-medium">Food</th>
                      <th className="pb-2 pr-4 font-medium">Quantity</th>
                      <th className="pb-2 pr-4 font-medium text-right">kcal</th>
                      <th className="pb-2 pr-4 font-medium text-right">P (g)</th>
                      <th className="pb-2 pr-4 font-medium text-right">C (g)</th>
                      <th className="pb-2 font-medium text-right">F (g)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/70">
                    {p.meals.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2 pr-4 capitalize font-medium">{m.meal_type}</td>
                        <td className="py-2 pr-4">{m.food_name}</td>
                        <td className="py-2 pr-4 text-neutral-500">{m.quantity}</td>
                        <td className="py-2 pr-4 text-right font-mono tabular-nums">{m.calories}</td>
                        <td className="py-2 pr-4 text-right font-mono tabular-nums">{m.protein_g}</td>
                        <td className="py-2 pr-4 text-right font-mono tabular-nums">{m.carbs_g}</td>
                        <td className="py-2 text-right font-mono tabular-nums">{m.fats_g}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {p.notes && (
                <p className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800 text-xs text-neutral-600 dark:text-neutral-400">
                  {p.notes}
                </p>
              )}
            </Card>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Create Daily Diet Plan" maxWidth="max-w-3xl">
        <form onSubmit={handleSave} className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-5">
              <Input
                label="Plan title"
                required
                minLength={2}
                maxLength={120}
                placeholder="e.g., Monday Lean Bulk"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="sm:col-span-4">
              <Input
                label="Date"
                type="date"
                required
                value={planDate}
                onChange={(e) => setPlanDate(e.target.value)}
              />
            </div>
            <div className="sm:col-span-3">
              <Input
                label="Calorie goal (kcal)"
                type="number"
                required
                min={800}
                max={8000}
                step={50}
                placeholder="2200"
                className={NUMBER_NO_SPIN}
                value={goalCalories}
                onChange={(e) => setGoalCalories(e.target.value)}
              />
            </div>
          </div>

          {isStaff && (
            <Select label="Assign to member" required value={memberId} onChange={(e) => setMemberId(e.target.value)}>
              <option value="">Select member…</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </Select>
          )}

          <div className="space-y-4 pt-4 border-t border-neutral-200 dark:border-neutral-800">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[#111111] dark:text-white">Meals</h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Add each food item with portion size and estimated macros.
                </p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={addMealRow}>
                <Plus className="w-3.5 h-3.5" /> Add Meal
              </Button>
            </div>

            <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border-y border-neutral-200 dark:border-neutral-800">
              {meals.map((m, idx) => (
                <div key={idx} className="py-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                      Meal {idx + 1}
                    </span>
                    {meals.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setMeals((prev) => prev.filter((_, i) => i !== idx))}
                        className="inline-flex items-center gap-1 text-xs font-medium text-neutral-500 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
                        aria-label={`Remove meal ${idx + 1}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-3">
                      <Select
                        label="Meal type"
                        id={`meal-type-${idx}`}
                        value={m.mealType}
                        onChange={(e) => updateMeal(idx, 'mealType', e.target.value as MealDraft['mealType'])}
                      >
                        <option value="breakfast">Breakfast</option>
                        <option value="lunch">Lunch</option>
                        <option value="snacks">Snacks</option>
                        <option value="dinner">Dinner</option>
                      </Select>
                    </div>
                    <div className="sm:col-span-6">
                      <Input
                        label="Food item"
                        id={`meal-food-${idx}`}
                        required
                        maxLength={120}
                        placeholder="e.g., Steamed rice & grilled chicken"
                        value={m.foodName}
                        onChange={(e) => updateMeal(idx, 'foodName', e.target.value)}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <Input
                        label="Quantity"
                        id={`meal-qty-${idx}`}
                        required
                        maxLength={60}
                        placeholder="e.g., 100 g"
                        value={m.quantity}
                        onChange={(e) => updateMeal(idx, 'quantity', e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <Input
                      label="Calories (kcal)"
                      id={`meal-kcal-${idx}`}
                      type="number"
                      min={0}
                      max={5000}
                      step="any"
                      placeholder="0"
                      className={NUMBER_NO_SPIN}
                      value={m.calories}
                      onChange={(e) => updateMeal(idx, 'calories', e.target.value)}
                    />
                    <Input
                      label="Protein (g)"
                      id={`meal-protein-${idx}`}
                      type="number"
                      min={0}
                      max={500}
                      step="any"
                      placeholder="0"
                      className={NUMBER_NO_SPIN}
                      value={m.proteinG}
                      onChange={(e) => updateMeal(idx, 'proteinG', e.target.value)}
                    />
                    <Input
                      label="Carbs (g)"
                      id={`meal-carbs-${idx}`}
                      type="number"
                      min={0}
                      max={800}
                      step="any"
                      placeholder="0"
                      className={NUMBER_NO_SPIN}
                      value={m.carbsG}
                      onChange={(e) => updateMeal(idx, 'carbsG', e.target.value)}
                    />
                    <Input
                      label="Fats (g)"
                      id={`meal-fats-${idx}`}
                      type="number"
                      min={0}
                      max={400}
                      step="any"
                      placeholder="0"
                      className={NUMBER_NO_SPIN}
                      value={m.fatsG}
                      onChange={(e) => updateMeal(idx, 'fatsG', e.target.value)}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-lg bg-neutral-50 dark:bg-[#141414] border border-neutral-200 dark:border-neutral-800 px-4 py-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="font-medium text-neutral-600 dark:text-neutral-300">Daily total</span>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums text-[#111111] dark:text-white">
                  <span>
                    <span className="text-neutral-500">kcal</span>{' '}
                    <strong>{Math.round(draftTotals.calories)}</strong>
                    {numericGoal > 0 && <span className="text-neutral-500"> / {numericGoal}</span>}
                  </span>
                  <span>
                    <span className="text-neutral-500">P</span> <strong>{Math.round(draftTotals.proteinG)}g</strong>
                  </span>
                  <span>
                    <span className="text-neutral-500">C</span> <strong>{Math.round(draftTotals.carbsG)}g</strong>
                  </span>
                  <span>
                    <span className="text-neutral-500">F</span> <strong>{Math.round(draftTotals.fatsG)}g</strong>
                  </span>
                </div>
              </div>
              {numericGoal > 0 && (
                <div className="h-1.5 w-full rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      draftTotals.calories > numericGoal ? 'bg-amber-500' : 'bg-[#111111] dark:bg-[#C6FF00]'
                    }`}
                    style={{ width: `${caloriePct}%` }}
                  />
                </div>
              )}
            </div>
          </div>

          <Textarea
            label="Notes (optional)"
            rows={2}
            maxLength={400}
            placeholder="Hydration target, meal timing, or prep instructions…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <div className="flex justify-end gap-2.5 pt-2 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save Diet Plan'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
