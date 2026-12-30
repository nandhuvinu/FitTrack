import React, { useEffect, useState } from 'react';
import { Plus, Search, Trash2, CheckCircle2, Upload } from 'lucide-react';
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
  SafeImage,
  Select,
  Textarea,
} from '../../components/ui/Primitives';

interface Exercise {
  id: string;
  name: string;
  category: string;
  muscle_group: string;
  difficulty: string;
  equipment: string;
  description: string;
  instructions: string;
  media_url: string;
}

interface WorkoutItem {
  id: string;
  exercise_id: string;
  exercise_name: string;
  muscle_group: string;
  day_of_week: string;
  sets: number;
  reps: string;
  duration_minutes: number;
  rest_seconds: number;
  notes: string;
}

interface WorkoutPlan {
  id: string;
  title: string;
  description: string;
  goal: string;
  difficulty: string;
  member_id: string | null;
  member_name: string | null;
  trainer_id: string | null;
  trainer_name: string | null;
  is_template: number;
  items: WorkoutItem[];
  sessions: Array<{ id: string; session_date: string; completed: number; duration_minutes: number; notes: string }>;
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const EXERCISE_IMAGE_BY_MUSCLE: Record<string, string> = {
  Chest: '/assets/exercises/flat-barbell-bench-press.png',
  Back: '/assets/exercises/barbell-bent-over-row.png',
  Legs: '/assets/exercises/barbell-back-squat.jpg',
  Shoulders: '/assets/exercises/overhead-barbell-press.png',
  Arms: '/assets/exercises/ez-bar-bicep-curl.png',
  Core: '/assets/exercises/plank-hold.png',
  'Full Body': '/assets/exercises/kettlebell-swing.png',
};

const FULL_BLEED_EXERCISE_IMAGES = new Set<string>();

function isStudioDiagramImage(url?: string): boolean {
  if (!url) return false;
  return url.startsWith('/assets/exercises/') && !FULL_BLEED_EXERCISE_IMAGES.has(url);
}

function resolveSpecificExerciseImage(name: string, muscleGroup: string): string {
  const n = name.toLowerCase();
  if (n.includes('kickback')) return '/assets/exercises/tricep-dumbbell-kickback.png';
  if (n.includes('tricep') || n.includes('pushdown')) return '/assets/exercises/tricep-rope-pushdown.png';
  if (n.includes('lunge')) return '/assets/exercises/walking-dumbbell-lunge.png';
  if (n.includes('split squat')) return '/assets/exercises/bulgarian-split-squat.jpg';
  if (n.includes('step-up') || n.includes('step up')) return '/assets/exercises/dumbbell-step-up.png';
  if (n.includes('leg press')) return '/assets/exercises/leg-press.webp';
  if (n.includes('hack squat')) return '/assets/exercises/hack-squat.png';
  if (n.includes('leg extension')) return '/assets/exercises/leg-extension.webp';
  if (n.includes('leg curl')) return '/assets/exercises/lying-leg-curl.webp';
  if (n.includes('lateral raise')) return '/assets/exercises/dumbbell-lateral-raise.png';
  if (n.includes('front raise')) return '/assets/exercises/dumbbell-front-raise.png';
  if (n.includes('shrug')) return '/assets/exercises/dumbbell-shrug.png';
  if (n.includes('battle rope')) return '/assets/exercises/battle-rope-waves.png';
  if (n.includes('sled')) return '/assets/exercises/sled-push.png';
  if (n.includes('box jump')) return '/assets/exercises/box-jump.png';
  if (n.includes('jumping jack')) return '/assets/exercises/jumping-jack.png';
  if (n.includes('fly')) return '/assets/exercises/dumbbell-chest-flye.png';
  if (n.includes('push-up') || n.includes('pushup')) return '/assets/exercises/push-up.png';
  if (n.includes('dip')) return '/assets/exercises/chest-dip.png';
  if (n.includes('burpee')) return '/assets/exercises/burpee.png';
  if (n.includes('pull-up') || n.includes('pullup')) return '/assets/exercises/pull-up.png';
  if (n.includes('chin-up')) return '/assets/exercises/chin-up.png';
  if (n.includes('deadlift')) return '/assets/exercises/conventional-deadlift.png';
  if (n.includes('hip thrust')) return '/assets/exercises/barbell-hip-thrust.webp';
  if (n.includes('clean')) return '/assets/exercises/barbell-clean-and-press.webp';
  if (n.includes('pulldown')) return '/assets/exercises/lat-pulldown.png';
  if (n.includes('kettlebell')) return '/assets/exercises/kettlebell-swing.png';
  if (n.includes('carry')) return '/assets/exercises/farmer-carry.png';
  if (n.includes('slam')) return '/assets/exercises/medicine-ball-slam.png';
  if (n.includes('side plank')) return '/assets/exercises/side-plank.png';
  if (n.includes('plank')) return '/assets/exercises/plank-hold.png';
  if (n.includes('dead bug')) return '/assets/exercises/dead-bug.png';
  return EXERCISE_IMAGE_BY_MUSCLE[muscleGroup] || '/assets/exercises/flat-barbell-bench-press.png';
}

export function ExerciseLibraryPage() {
  const { user } = useAuth();
  const toast = useToast();
  const canManage = user?.role === 'admin' || user?.role === 'trainer';

  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [muscleFilter, setMuscleFilter] = useState('all');
  const [diffFilter, setDiffFilter] = useState('all');
  const [selected, setSelected] = useState<Exercise | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  const [form, setForm] = useState({
    name: '',
    category: 'Strength',
    muscleGroup: 'Legs',
    difficulty: 'intermediate',
    equipment: '',
    description: '',
    instructions: '',
    mediaUrl: '',
  });
  const [uploading, setUploading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/exercises', {
        params: { search, muscleGroup: muscleFilter, difficulty: diffFilter },
      });
      setExercises(data.exercises || []);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [muscleFilter, diffFilter]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const { data } = await api.post('/uploads/image', fd);
      setForm((f) => ({ ...f, mediaUrl: data.url }));
      toast.success(`Image uploaded (${data.provider}).`);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...form,
        mediaUrl: form.mediaUrl || resolveSpecificExerciseImage(form.name, form.muscleGroup),
      };
      await api.post('/exercises', payload);
      toast.success('Exercise added to library.');
      setAddOpen(false);
      setForm({
        name: '',
        category: 'Strength',
        muscleGroup: 'Legs',
        difficulty: 'intermediate',
        equipment: '',
        description: '',
        instructions: '',
        mediaUrl: '',
      });
      load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/exercises/${id}`);
      toast.success('Exercise removed.');
      setSelected(null);
      load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Exercise Library"
        description="Browse form cues, muscle groups, difficulty ratings, and equipment requirements."
        actions={
          canManage && (
            <Button onClick={() => setAddOpen(true)}>
              <Plus className="w-4 h-4" />
              Add Exercise
            </Button>
          )
        }
      />

      <Card className="p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search exercises or muscle groups…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#141414] text-sm focus:outline-none focus:border-[#111111] dark:focus:border-[#C6FF00]"
          />
        </div>
        <Select value={muscleFilter} onChange={(e) => setMuscleFilter(e.target.value)} aria-label="Filter by muscle group">
          <option value="all">All Muscles</option>
          <option value="Chest">Chest</option>
          <option value="Back">Back</option>
          <option value="Legs">Legs</option>
          <option value="Shoulders">Shoulders</option>
          <option value="Arms">Arms</option>
          <option value="Core">Core</option>
          <option value="Full Body">Full Body</option>
        </Select>
        <Select value={diffFilter} onChange={(e) => setDiffFilter(e.target.value)} aria-label="Filter by difficulty">
          <option value="all">All Levels</option>
          <option value="beginner">Beginner</option>
          <option value="intermediate">Intermediate</option>
          <option value="advanced">Advanced</option>
        </Select>
        <Button variant="secondary" onClick={load}>
          Search
        </Button>
      </Card>

      {loading ? (
        <LoadingRows rows={5} />
      ) : exercises.length === 0 ? (
        <EmptyState title="No exercises found" description="Try adjusting your search or muscle group filter." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {exercises.map((ex) => {
            const imgSrc = ex.media_url || resolveSpecificExerciseImage(ex.name, ex.muscle_group);
            const diagramMode = isStudioDiagramImage(imgSrc);
            return (
              <Card key={ex.id} className="overflow-hidden flex flex-col">
                <div className={`aspect-[4/3] overflow-hidden ${diagramMode ? 'bg-white border-b border-neutral-100 dark:border-neutral-800' : 'bg-neutral-900'}`}>
                  <SafeImage
                    src={imgSrc}
                    alt={ex.name}
                    className={`w-full h-full ${diagramMode ? 'object-contain p-2' : 'object-cover object-[center_25%]'}`}
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col">
                  <h3 className="font-display text-base font-bold text-[#111111] dark:text-white">
                    {ex.name}
                  </h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                    {ex.muscle_group} · {ex.category} · {ex.difficulty}
                  </p>
                  <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-2.5 line-clamp-2 flex-1">
                    {ex.description}
                  </p>
                  <div className="mt-4 flex items-center justify-between gap-2">
                    <Button variant="outline" size="sm" onClick={() => setSelected(ex)}>
                      View Instructions
                    </Button>
                    {user?.role === 'admin' && (
                      <button
                        type="button"
                        onClick={() => handleDelete(ex.id)}
                        aria-label={`Delete ${ex.name}`}
                        className="p-1.5 text-neutral-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={selected?.name || ''}>
        {selected && (() => {
          const modalSrc = selected.media_url || resolveSpecificExerciseImage(selected.name, selected.muscle_group);
          const diagramMode = isStudioDiagramImage(modalSrc);
          return (
            <div className="space-y-4">
              <div className={`aspect-[16/10] rounded-lg overflow-hidden ${diagramMode ? 'bg-white border border-neutral-200 dark:border-neutral-800' : 'bg-neutral-900'}`}>
                <SafeImage
                  src={modalSrc}
                  alt={selected.name}
                  className={`w-full h-full ${diagramMode ? 'object-contain p-3' : 'object-cover object-[center_25%]'}`}
                />
              </div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                {selected.muscle_group} · {selected.category} · {selected.difficulty}
                {selected.equipment ? ` · ${selected.equipment}` : ''}
              </div>
              <div>
                <h4 className="text-xs font-semibold text-[#111111] dark:text-white mb-1">Overview</h4>
                <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">{selected.description}</p>
              </div>
              <div>
                <h4 className="text-xs font-semibold text-[#111111] dark:text-white mb-1">Step-by-step instructions</h4>
                <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">{selected.instructions}</p>
              </div>
            </div>
          );
        })()}
      </Modal>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Exercise">
        <form onSubmit={handleCreate} className="space-y-4">
          <Input label="Exercise name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select label="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              <option>Strength</option>
              <option>Hypertrophy</option>
              <option>Conditioning</option>
              <option>Calisthenics</option>
              <option>Core</option>
              <option>Mobility</option>
            </Select>
            <Select label="Muscle group" value={form.muscleGroup} onChange={(e) => setForm({ ...form, muscleGroup: e.target.value })}>
              <option>Chest</option>
              <option>Back</option>
              <option>Legs</option>
              <option>Shoulders</option>
              <option>Arms</option>
              <option>Core</option>
              <option>Full Body</option>
            </Select>
            <Select label="Difficulty" value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value })}>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </Select>
          </div>
          <Input label="Equipment" placeholder="Barbell, Dumbbells, Cable..." value={form.equipment} onChange={(e) => setForm({ ...form, equipment: e.target.value })} />
          <Textarea label="Description" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <Textarea label="Instructions" rows={3} value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} />
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">Exercise photo (optional)</label>
            <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 text-xs cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-800">
              <Upload className="w-4 h-4" />
              <span>{uploading ? 'Uploading…' : form.mediaUrl ? 'Image uploaded (click to replace)' : 'Upload JPEG, PNG, or WEBP'}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={handleImageUpload} />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit">Save Exercise</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function WorkoutsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const canCreate = user?.role === 'admin' || user?.role === 'trainer';

  const [workouts, setWorkouts] = useState<WorkoutPlan[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [members, setMembers] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [assignTarget, setAssignTarget] = useState<WorkoutPlan | null>(null);
  const [assignMemberId, setAssignMemberId] = useState('');
  const [assignIsTemplate, setAssignIsTemplate] = useState(false);
  const [assigning, setAssigning] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [goal, setGoal] = useState('Strength & Hypertrophy');
  const [difficulty, setDifficulty] = useState<'beginner' | 'intermediate' | 'advanced'>('intermediate');
  const [memberId, setMemberId] = useState('');
  const [isTemplate, setIsTemplate] = useState(false);
  const [items, setItems] = useState<
    Array<{ exerciseId: string; dayOfWeek: string; sets: number; reps: string; restSeconds: number; durationMinutes: number }>
  >([]);

  const load = async () => {
    setLoading(true);
    try {
      const [wRes, eRes] = await Promise.all([api.get('/workouts'), api.get('/exercises')]);
      setWorkouts(wRes.data.workouts || []);
      const exList: Exercise[] = eRes.data.exercises || [];
      setExercises(exList);
      if (canCreate) {
        const mRes = await api.get('/users/members');
        setMembers(mRes.data.members || []);
      }
      if (items.length === 0 && exList.length > 0) {
        setItems([
          { exerciseId: exList[0].id, dayOfWeek: 'Monday', sets: 4, reps: '8-10', restSeconds: 90, durationMinutes: 0 },
        ]);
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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/workouts', {
        title,
        description,
        goal,
        difficulty,
        memberId: memberId || null,
        isTemplate,
        items,
      });
      toast.success('Workout plan created.');
      setCreateOpen(false);
      setTitle('');
      setDescription('');
      setMemberId('');
      setIsTemplate(false);
      load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const openAssignModal = (plan: WorkoutPlan) => {
    setAssignTarget(plan);
    setAssignMemberId(plan.member_id || '');
    setAssignIsTemplate(Boolean(plan.is_template));
  };

  const handleAssignSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget) return;
    setAssigning(true);
    try {
      await api.patch(`/workouts/${assignTarget.id}`, {
        memberId: assignMemberId || null,
        isTemplate: assignIsTemplate,
      });
      toast.success('Workout assignment updated.');
      setAssignTarget(null);
      load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setAssigning(false);
    }
  };

  const logSession = async (planId: string) => {
    try {
      await api.post(`/workouts/${planId}/sessions`, {
        completed: true,
        durationMinutes: 50,
        notes: 'Logged from FitTrack portal',
      });
      toast.success('Workout session logged as complete.');
      load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Workout Plans"
        description={
          canCreate
            ? 'Design weekly training splits, assign sets and reps, and monitor completion.'
            : 'Follow your assigned weekly workout schedule and log completed sessions.'
        }
        actions={
          canCreate && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="w-4 h-4" />
              New Workout Plan
            </Button>
          )
        }
      />

      {loading ? (
        <LoadingRows rows={4} />
      ) : workouts.length === 0 ? (
        <EmptyState
          title="No workout plans yet"
          description={
            canCreate
              ? 'Create your first structured plan and assign it to a member or save it as a reusable template.'
              : 'Your coach will assign a personalized workout plan here once scheduled.'
          }
          action={canCreate ? <Button onClick={() => setCreateOpen(true)}>Create Plan</Button> : undefined}
        />
      ) : (
        <div className="space-y-6">
          {workouts.map((plan) => (
            <Card key={plan.id} className="p-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#111111] dark:text-white">
                    {plan.title}
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                    {plan.goal} · {plan.difficulty}
                    {plan.member_name ? ` · Assigned to ${plan.member_name}` : ''}
                    {plan.is_template ? ' · Shared template' : ''}
                    {!plan.member_name && !plan.is_template && (
                      <span className="text-amber-700 dark:text-amber-400 font-medium">
                        {' '}· Draft (not visible to members)
                      </span>
                    )}
                    {plan.trainer_name ? ` · By ${plan.trainer_name}` : ''}
                  </p>
                  {plan.description && (
                    <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-2">{plan.description}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {canCreate && (user?.role === 'admin' || plan.trainer_id === user?.id) && (
                    <Button variant="outline" size="sm" onClick={() => openAssignModal(plan)}>
                      Assign
                    </Button>
                  )}
                  <Button size="sm" onClick={() => logSession(plan.id)}>
                    <CheckCircle2 className="w-4 h-4" />
                    Mark Completed Today
                  </Button>
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-neutral-500 dark:text-neutral-400 border-b border-neutral-200 dark:border-neutral-800">
                      <th className="pb-2 pr-4 font-medium">Day</th>
                      <th className="pb-2 pr-4 font-medium">Exercise</th>
                      <th className="pb-2 pr-4 font-medium">Muscle</th>
                      <th className="pb-2 pr-4 font-medium text-right">Sets × Reps</th>
                      <th className="pb-2 font-medium text-right">Rest</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/70">
                    {plan.items.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2.5 pr-4 font-medium">{item.day_of_week}</td>
                        <td className="py-2.5 pr-4">{item.exercise_name}</td>
                        <td className="py-2.5 pr-4 text-neutral-500">{item.muscle_group}</td>
                        <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                          {item.sets} × {item.reps}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-neutral-500">
                          {item.rest_seconds}s
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {plan.sessions.length > 0 && (
                <div className="mt-4 pt-4 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap gap-x-6 gap-y-1 text-xs text-neutral-500 dark:text-neutral-400">
                  <span>Recent completions:</span>
                  {plan.sessions.slice(0, 5).map((s) => (
                    <span key={s.id} className="font-mono tabular-nums">
                      {formatDate(s.session_date)} ({s.duration_minutes}m)
                    </span>
                  ))}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Workout Plan" maxWidth="max-w-2xl">
        <form onSubmit={handleCreate} className="space-y-4">
          <Input label="Plan title" required placeholder="e.g. 4-Day Upper/Lower Strength" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Goal" value={goal} onChange={(e) => setGoal(e.target.value)} />
            <Select label="Difficulty" value={difficulty} onChange={(e) => setDifficulty(e.target.value as 'beginner' | 'intermediate' | 'advanced')}>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </Select>
          </div>
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <Select label="Assign to member (optional)" value={memberId} onChange={(e) => setMemberId(e.target.value)}>
                <option value="">Not assigned to a specific member</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </Select>
              <label className="flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300 pb-2.5 cursor-pointer">
                <input type="checkbox" checked={isTemplate} onChange={(e) => setIsTemplate(e.target.checked)} />
                Share as visible template for all members
              </label>
            </div>
            {!memberId && !isTemplate && (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Select a member or check the shared template box so members can view this plan.
              </p>
            )}
          </div>
          <Textarea label="Description" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />

          <div className="space-y-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold text-[#111111] dark:text-white">Scheduled exercises</h4>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  exercises[0] &&
                  setItems([
                    ...items,
                    { exerciseId: exercises[0].id, dayOfWeek: 'Wednesday', sets: 3, reps: '10-12', restSeconds: 60, durationMinutes: 0 },
                  ])
                }
              >
                <Plus className="w-3.5 h-3.5" /> Add Row
              </Button>
            </div>
            {items.map((item, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                <div className="sm:col-span-4">
                  <Select
                    label={idx === 0 ? 'Exercise' : undefined}
                    value={item.exerciseId}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], exerciseId: e.target.value };
                      setItems(next);
                    }}
                  >
                    {exercises.map((ex) => (
                      <option key={ex.id} value={ex.id}>{ex.name}</option>
                    ))}
                  </Select>
                </div>
                <div className="sm:col-span-3">
                  <Select
                    label={idx === 0 ? 'Day' : undefined}
                    value={item.dayOfWeek}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], dayOfWeek: e.target.value };
                      setItems(next);
                    }}
                  >
                    {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Input
                    label={idx === 0 ? 'Sets' : undefined}
                    type="number"
                    min={1}
                    max={20}
                    value={item.sets}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], sets: Number(e.target.value) };
                      setItems(next);
                    }}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    label={idx === 0 ? 'Reps' : undefined}
                    value={item.reps}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], reps: e.target.value };
                      setItems(next);
                    }}
                  />
                </div>
                <div className="sm:col-span-1">
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setItems(items.filter((_, i) => i !== idx))}
                      className="p-2 text-neutral-400 hover:text-red-600 cursor-pointer"
                      aria-label="Remove row"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Save Workout Plan</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(assignTarget)}
        onClose={() => setAssignTarget(null)}
        title={assignTarget ? `Assign "${assignTarget.title}"` : 'Assign Workout Plan'}
      >
        <form onSubmit={handleAssignSave} className="space-y-4">
          <Select
            label="Assign to member"
            value={assignMemberId}
            onChange={(e) => setAssignMemberId(e.target.value)}
          >
            <option value="">Not assigned to a specific member</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </Select>
          <label className="flex items-start gap-2.5 text-sm text-neutral-700 dark:text-neutral-300 cursor-pointer">
            <input
              type="checkbox"
              checked={assignIsTemplate}
              onChange={(e) => setAssignIsTemplate(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#111111] dark:accent-[#C6FF00] cursor-pointer"
            />
            <span>
              Share as visible template for all members
              <span className="block text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Every member will see this plan in their Workout Plans list.
              </span>
            </span>
          </label>
          {!assignMemberId && !assignIsTemplate && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              Without a member or shared template enabled, this plan stays hidden from members.
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAssignTarget(null)} disabled={assigning}>
              Cancel
            </Button>
            <Button type="submit" disabled={assigning}>
              {assigning ? 'Saving…' : 'Save Assignment'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
