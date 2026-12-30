import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, Plus, Trash2, Upload } from 'lucide-react';
import { api, extractErrorMessage, formatDate, formatDateTime, formatInr } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  Button,
  Card,
  EmptyState,
  Input,
  LoadingRows,
  PageHeader,
  SafeImage,
  Select,
  StatTile,
  StatusText,
  Textarea,
} from '../../components/ui/Primitives';

export function TrainerDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<{
    assignedMembers: Array<{ id: string; name: string; email: string; fitness_goal: string; latest_weight_kg: number | null; latest_bmi: number | null }>;
    todaysAppointments: Array<{ id: string; member_name: string; start_time: string; end_time: string; session_type: string; status: string }>;
    upcomingAppointments: Array<{ id: string; member_name: string; appointment_date: string; start_time: string; session_type: string; status: string }>;
    workoutPlansCount: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/dashboards/trainer')
      .then((res) => setData(res.data))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingRows rows={5} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Coach ${user?.name || ''}`}
        description="Monitor assigned members, today's sessions, workout plans, and progress check-ins."
        actions={
          <Link to="/trainer/workouts">
            <Button>Create Workout Plan</Button>
          </Link>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile label="Assigned Members" value={data?.assignedMembers.length ?? 0} />
        <StatTile label="Today's Sessions" value={data?.todaysAppointments.length ?? 0} />
        <StatTile label="Upcoming Bookings" value={data?.upcomingAppointments.length ?? 0} />
        <StatTile label="Workout Plans Created" value={data?.workoutPlansCount ?? 0} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-6 p-6">
          <h2 className="font-display text-base font-bold mb-4">Today&apos;s Appointments</h2>
          {!data?.todaysAppointments.length ? (
            <EmptyState title="No sessions today" description="Confirmed and pending bookings for today appear here." />
          ) : (
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {data.todaysAppointments.map((a) => (
                <div key={a.id} className="py-3 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-medium">{a.member_name}</p>
                    <p className="text-xs text-neutral-500 font-mono tabular-nums">
                      {a.start_time} – {a.end_time} · {a.session_type}
                    </p>
                  </div>
                  <StatusText status={a.status} />
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-6 p-6">
          <h2 className="font-display text-base font-bold mb-4">Assigned Members Progress</h2>
          {!data?.assignedMembers.length ? (
            <EmptyState title="No members assigned yet" description="Administrators can assign members to your roster from Admin → Members." />
          ) : (
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {data.assignedMembers.map((m) => (
                <div key={m.id} className="py-3 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-medium">{m.name}</p>
                    <p className="text-xs text-neutral-500">{m.fitness_goal || 'General Fitness'}</p>
                  </div>
                  <span className="font-mono tabular-nums text-xs text-neutral-600 dark:text-neutral-300">
                    {m.latest_weight_kg ? `${m.latest_weight_kg} kg · BMI ${m.latest_bmi?.toFixed(1)}` : 'No logs'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-12 p-6 overflow-x-auto">
          <h2 className="font-display text-base font-bold mb-4">Upcoming Schedule</h2>
          {!data?.upcomingAppointments.length ? (
            <p className="text-sm text-neutral-500">No upcoming appointments scheduled.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                  <th className="pb-2 pr-4 font-medium">Date</th>
                  <th className="pb-2 pr-4 font-medium">Time</th>
                  <th className="pb-2 pr-4 font-medium">Member</th>
                  <th className="pb-2 pr-4 font-medium">Session</th>
                  <th className="pb-2 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/70">
                {data.upcomingAppointments.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2.5 pr-4 font-mono tabular-nums">{formatDate(a.appointment_date)}</td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums">{a.start_time}</td>
                    <td className="py-2.5 pr-4 font-medium">{a.member_name}</td>
                    <td className="py-2.5 pr-4">{a.session_type}</td>
                    <td className="py-2.5 text-right"><StatusText status={a.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </div>
  );
}

export function TrainerMembersPage() {
  const [members, setMembers] = useState<
    Array<{ id: string; name: string; email: string; phone: string; fitness_goal: string; is_active: number }>
  >([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/users/members')
      .then((res) => setMembers(res.data.members || []))
      .catch(() => setMembers([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader title="My Assigned Members" description="View goals, contact details, and account status of members assigned to you." />
      {loading ? (
        <LoadingRows rows={4} />
      ) : members.length === 0 ? (
        <EmptyState title="No members assigned" description="Once an administrator assigns members to your coaching roster, they appear here." />
      ) : (
        <Card className="p-6 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                <th className="pb-2 pr-4 font-medium">Name</th>
                <th className="pb-2 pr-4 font-medium">Email</th>
                <th className="pb-2 pr-4 font-medium">Phone</th>
                <th className="pb-2 pr-4 font-medium">Goal</th>
                <th className="pb-2 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/70">
              {members.map((m) => (
                <tr key={m.id}>
                  <td className="py-3 pr-4 font-medium">{m.name}</td>
                  <td className="py-3 pr-4 text-neutral-500">{m.email}</td>
                  <td className="py-3 pr-4 font-mono text-xs text-neutral-500">{m.phone || '—'}</td>
                  <td className="py-3 pr-4">{m.fitness_goal || '—'}</td>
                  <td className="py-3 text-right"><StatusText status={m.is_active ? 'active' : 'inactive'} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

interface AvailabilitySlot {
  day: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
  start: string;
  end: string;
}

interface TrainerProfileForm {
  phone: string;
  avatarUrl: string;
  specialization: string;
  experienceYears: number;
  certifications: string;
  bio: string;
  hourlyRateInr: number;
  isAvailable: boolean;
  availability: AvailabilitySlot[];
}

const WEEKDAYS: AvailabilitySlot['day'][] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const PRESET_PORTRAITS = [
  { label: 'Studio 1', url: '/src/assets/images/trainer_portrait_one_1798510592535.jpg' },
  { label: 'Studio 2', url: '/src/assets/images/trainer_portrait_two_1798510592514.jpg' },
];

const DEFAULT_AVAILABILITY: AvailabilitySlot[] = [
  { day: 'Mon', start: '06:00', end: '14:00' },
  { day: 'Wed', start: '06:00', end: '14:00' },
  { day: 'Fri', start: '06:00', end: '14:00' },
];

const DEFAULT_TRAINER_PROFILE: TrainerProfileForm = {
  phone: '',
  avatarUrl: '',
  specialization: '',
  experienceYears: 0,
  certifications: '',
  bio: '',
  hourlyRateInr: 1200,
  isAvailable: true,
  availability: DEFAULT_AVAILABILITY,
};

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || 'C';
}

function normalizeAvailability(raw: unknown): AvailabilitySlot[] {
  if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_AVAILABILITY;
  const cleaned = raw
    .map((item) => {
      const slot = item as Partial<AvailabilitySlot>;
      const day = WEEKDAYS.includes(slot.day as AvailabilitySlot['day'])
        ? (slot.day as AvailabilitySlot['day'])
        : 'Mon';
      return {
        day,
        start: typeof slot.start === 'string' && slot.start ? slot.start : '06:00',
        end: typeof slot.end === 'string' && slot.end ? slot.end : '14:00',
      };
    });
  return cleaned.length ? cleaned : DEFAULT_AVAILABILITY;
}

export function TrainerProfilePage() {
  const { user } = useAuth();
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [identity, setIdentity] = useState({ name: user?.name || '', email: user?.email || '' });
  const [form, setForm] = useState<TrainerProfileForm>(DEFAULT_TRAINER_PROFILE);
  const [initialForm, setInitialForm] = useState<TrainerProfileForm>(DEFAULT_TRAINER_PROFILE);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  useEffect(() => {
    api
      .get('/trainers/my-profile')
      .then((res) => {
        const p = res.data.profile;
        if (p) {
          setIdentity({
            name: p.name || user?.name || '',
            email: p.email || user?.email || '',
          });
          const loaded: TrainerProfileForm = {
            phone: p.phone || '',
            avatarUrl: p.avatar_url || '',
            specialization: p.specialization || '',
            experienceYears: Number(p.experience_years || 0),
            certifications: p.certifications || '',
            bio: p.bio || '',
            hourlyRateInr: Number(p.hourly_rate_inr || 0),
            isAvailable: Boolean(p.is_available),
            availability: normalizeAvailability(p.availability),
          };
          setForm(loaded);
          setInitialForm(loaded);
          setUpdatedAt(p.updated_at || null);
        }
      })
      .catch((err) => {
        toast.error(extractErrorMessage(err));
      })
      .finally(() => setLoading(false));
  }, []);

  const isDirty = JSON.stringify(form) !== JSON.stringify(initialForm);

  const handleDiscard = () => {
    setForm(initialForm);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      toast.error('Please upload a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image must be 5 MB or smaller.');
      return;
    }

    setUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.append('image', file);
      const { data } = await api.post('/uploads/image', formData);
      if (!data?.url) {
        throw new Error('Upload succeeded without an image URL.');
      }
      setForm((prev) => ({ ...prev, avatarUrl: String(data.url) }));
      toast.success('Photo uploaded. Save your profile to publish it.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Could not upload photo. Please try again.'));
    } finally {
      setUploadingPhoto(false);
    }
  };

  const updateSlot = (index: number, patch: Partial<AvailabilitySlot>) => {
    setForm((prev) => ({
      ...prev,
      availability: prev.availability.map((slot, idx) =>
        idx === index ? { ...slot, ...patch } : slot
      ),
    }));
  };

  const addSlot = () => {
    const usedDays = new Set(form.availability.map((s) => s.day));
    const nextDay = WEEKDAYS.find((d) => !usedDays.has(d)) || 'Mon';
    setForm((prev) => ({
      ...prev,
      availability: [...prev.availability, { day: nextDay, start: '06:00', end: '14:00' }],
    }));
  };

  const removeSlot = (index: number) => {
    setForm((prev) => ({
      ...prev,
      availability: prev.availability.filter((_, idx) => idx !== index),
    }));
  };

  const save = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (form.specialization.trim().length < 2) {
      toast.error('Please enter your specialization.');
      return;
    }
    for (const slot of form.availability) {
      if (!slot.start || !slot.end || slot.end <= slot.start) {
        toast.error(`Check the ${slot.day} schedule: end time must be after start time.`);
        return;
      }
    }

    setSaving(true);
    try {
      const payload: TrainerProfileForm = {
        ...form,
        phone: form.phone.trim(),
        avatarUrl: form.avatarUrl.trim(),
        specialization: form.specialization.trim(),
        experienceYears: Math.max(0, Math.round(Number(form.experienceYears) || 0)),
        certifications: form.certifications.trim(),
        bio: form.bio.trim(),
        hourlyRateInr: Math.max(0, Math.round(Number(form.hourlyRateInr) || 0)),
      };
      const { data } = await api.put('/trainers/profile', payload);
      const p = data?.profile;
      const saved: TrainerProfileForm = p
        ? {
            phone: p.phone || '',
            avatarUrl: p.avatar_url || '',
            specialization: p.specialization || payload.specialization,
            experienceYears: Number(p.experience_years ?? payload.experienceYears),
            certifications: p.certifications || '',
            bio: p.bio || '',
            hourlyRateInr: Number(p.hourly_rate_inr ?? payload.hourlyRateInr),
            isAvailable: Boolean(p.is_available),
            availability: normalizeAvailability(p.availability),
          }
        : payload;
      setForm(saved);
      setInitialForm(saved);
      setUpdatedAt(p?.updated_at || new Date().toISOString());
      toast.success('Trainer profile updated.');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Trainer Profile & Availability"
          description="Update how your portrait, coaching credentials, and schedule appear in the directory."
        />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8">
            <LoadingRows rows={6} />
          </div>
          <div className="lg:col-span-4">
            <LoadingRows rows={4} />
          </div>
        </div>
      </div>
    );
  }

  const displayName = identity.name || user?.name || 'Coach';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Trainer Profile & Availability"
        description="Update how your portrait, coaching credentials, and schedule appear in the directory."
        actions={
          <>
            {isDirty && (
              <span className="text-xs font-medium text-amber-700 dark:text-amber-400 mr-1 whitespace-nowrap">
                Unsaved changes
              </span>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={handleDiscard}
              disabled={!isDirty || saving || uploadingPhoto}
            >
              Discard
            </Button>
            <Button
              type="button"
              onClick={() => save()}
              disabled={!isDirty || saving || uploadingPhoto}
            >
              {saving ? 'Saving…' : 'Save Profile'}
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <Card className="lg:col-span-8 overflow-hidden">
          <form onSubmit={save} className="divide-y divide-neutral-200 dark:divide-neutral-800">
            <section className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6">
              <div className="md:col-span-4">
                <h2 className="font-display text-base font-bold text-[#111111] dark:text-white">
                  Profile Photo
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                  Shown on your public coach card when members browse trainers and book sessions.
                </p>
              </div>
              <div className="md:col-span-8 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                  <div className="relative w-24 h-24 shrink-0 rounded-xl overflow-hidden bg-[#111111] border border-neutral-200 dark:border-neutral-700">
                    {form.avatarUrl ? (
                      <SafeImage
                        src={form.avatarUrl}
                        alt={displayName}
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-white select-none">
                        <span className="font-display text-2xl font-bold tracking-tight">
                          {getInitials(displayName)}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5 min-w-0">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoUpload}
                      className="sr-only"
                      aria-label="Upload trainer photo"
                    />
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadingPhoto || saving}
                      >
                        {uploadingPhoto ? (
                          <>
                            <Upload className="w-3.5 h-3.5 animate-pulse" />
                            Uploading…
                          </>
                        ) : (
                          <>
                            <Camera className="w-3.5 h-3.5" />
                            {form.avatarUrl ? 'Replace Photo' : 'Upload Photo'}
                          </>
                        )}
                      </Button>
                      {form.avatarUrl && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setForm((prev) => ({ ...prev, avatarUrl: '' }))}
                          disabled={uploadingPhoto || saving}
                          className="text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      Square portrait recommended. JPG, PNG, or WebP up to 5 MB.
                    </p>
                  </div>
                </div>

                <div className="pt-1 flex flex-wrap items-center gap-3">
                  <span className="text-xs text-neutral-500 dark:text-neutral-400">
                    Or use a studio portrait:
                  </span>
                  <div className="flex items-center gap-2.5">
                    {PRESET_PORTRAITS.map((preset) => {
                      const selected = form.avatarUrl === preset.url;
                      return (
                        <button
                          key={preset.url}
                          type="button"
                          onClick={() => setForm((prev) => ({ ...prev, avatarUrl: preset.url }))}
                          aria-label={`Use ${preset.label} portrait`}
                          aria-pressed={selected}
                          className={`group flex items-center gap-2 pr-2.5 py-1 pl-1 rounded-lg border text-xs transition-colors cursor-pointer ${
                            selected
                              ? 'border-[#111111] dark:border-[#C6FF00] bg-neutral-100 dark:bg-neutral-800 font-medium text-[#111111] dark:text-white'
                              : 'border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400 hover:border-neutral-400 dark:hover:border-neutral-500'
                          }`}
                        >
                          <img
                            src={preset.url}
                            alt={preset.label}
                            className="w-7 h-7 rounded-md object-cover object-top"
                          />
                          <span>{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            <section className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6">
              <div className="md:col-span-4">
                <h2 className="font-display text-base font-bold text-[#111111] dark:text-white">
                  Coaching Credentials
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                  Core expertise, verified certifications, session rate, and biography visible to members.
                </p>
              </div>
              <div className="md:col-span-8 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Specialization"
                    required
                    minLength={2}
                    maxLength={120}
                    placeholder="Strength & Conditioning"
                    value={form.specialization}
                    onChange={(e) => setForm({ ...form, specialization: e.target.value })}
                  />
                  <Input
                    label="Experience (years)"
                    type="number"
                    min={0}
                    max={50}
                    required
                    className="font-mono tabular-nums"
                    value={form.experienceYears}
                    onChange={(e) => setForm({ ...form, experienceYears: Number(e.target.value) })}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Certifications"
                    maxLength={300}
                    placeholder="NSCA-CSCS, ACE-CPT"
                    value={form.certifications}
                    onChange={(e) => setForm({ ...form, certifications: e.target.value })}
                  />
                  <Input
                    label="Hourly rate (INR)"
                    type="number"
                    min={0}
                    max={50000}
                    className="font-mono tabular-nums"
                    value={form.hourlyRateInr}
                    onChange={(e) => setForm({ ...form, hourlyRateInr: Number(e.target.value) })}
                  />
                </div>
                <Input
                  label="Contact phone"
                  maxLength={30}
                  placeholder="+91 98765 43210"
                  className="font-mono tabular-nums sm:max-w-[calc(50%-0.5rem)]"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
                <div className="space-y-1">
                  <Textarea
                    label="Coach bio"
                    rows={4}
                    maxLength={800}
                    placeholder="Share your coaching philosophy, client focus areas, and training methodology."
                    value={form.bio}
                    onChange={(e) => setForm({ ...form, bio: e.target.value })}
                  />
                  <div className="flex justify-end">
                    <span className="font-mono text-[11px] tabular-nums text-neutral-400 dark:text-neutral-500">
                      {form.bio.length} / 800
                    </span>
                  </div>
                </div>
              </div>
            </section>

            <section className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6">
              <div className="md:col-span-4">
                <h2 className="font-display text-base font-bold text-[#111111] dark:text-white">
                  Availability & Schedule
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                  Control whether members can request new sessions and list your regular floor hours.
                </p>
              </div>
              <div className="md:col-span-8 space-y-5">
                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={form.isAvailable}
                    onChange={(e) => setForm({ ...form, isAvailable: e.target.checked })}
                    className="mt-0.5 h-4 w-4 rounded border-neutral-300 dark:border-neutral-600 accent-[#111111] dark:accent-[#C6FF00] cursor-pointer"
                  />
                  <span>
                    <span className="block text-sm font-medium text-[#111111] dark:text-white">
                      Accepting new appointment requests
                    </span>
                    <span className="block mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                      Turn off temporarily if your coaching roster is full or you are away.
                    </span>
                  </span>
                </label>

                <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                      Weekly coaching hours
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={addSlot}
                      disabled={form.availability.length >= 21}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Slot
                    </Button>
                  </div>

                  {form.availability.length === 0 ? (
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 py-2">
                      No weekly hours added yet. Click &ldquo;Add Slot&rdquo; to publish your coaching windows.
                    </p>
                  ) : (
                    <div className="divide-y divide-neutral-200/80 dark:divide-neutral-800">
                      {form.availability.map((slot, idx) => (
                        <div
                          key={idx}
                          className="py-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                        >
                          <div className="sm:col-span-4">
                            <Select
                              label={idx === 0 ? 'Day' : undefined}
                              aria-label={`Day for slot ${idx + 1}`}
                              value={slot.day}
                              onChange={(e) =>
                                updateSlot(idx, { day: e.target.value as AvailabilitySlot['day'] })
                              }
                            >
                              {WEEKDAYS.map((day) => (
                                <option key={day} value={day}>
                                  {day}
                                </option>
                              ))}
                            </Select>
                          </div>
                          <div className="sm:col-span-3">
                            <Input
                              label={idx === 0 ? 'Start' : undefined}
                              aria-label={`Start time for slot ${idx + 1}`}
                              type="time"
                              className="font-mono tabular-nums"
                              value={slot.start}
                              onChange={(e) => updateSlot(idx, { start: e.target.value })}
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <Input
                              label={idx === 0 ? 'End' : undefined}
                              aria-label={`End time for slot ${idx + 1}`}
                              type="time"
                              className="font-mono tabular-nums"
                              value={slot.end}
                              onChange={(e) => updateSlot(idx, { end: e.target.value })}
                            />
                          </div>
                          <div className="sm:col-span-2 flex sm:justify-end">
                            <button
                              type="button"
                              onClick={() => removeSlot(idx)}
                              aria-label={`Remove ${slot.day} slot`}
                              className="h-[38px] px-2.5 inline-flex items-center justify-center rounded-lg text-neutral-500 hover:text-red-600 hover:bg-red-50 dark:text-neutral-400 dark:hover:text-red-400 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>

            <div className="px-6 py-4 sm:px-8 bg-neutral-50/70 dark:bg-[#161616] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {updatedAt ? `Last updated ${formatDateTime(updatedAt)}` : 'Changes apply immediately after saving.'}
              </p>
              <div className="flex items-center justify-end gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleDiscard}
                  disabled={!isDirty || saving || uploadingPhoto}
                >
                  Discard
                </Button>
                <Button type="submit" disabled={!isDirty || saving || uploadingPhoto}>
                  {saving ? 'Saving…' : 'Save Profile'}
                </Button>
              </div>
            </div>
          </form>
        </Card>

        <aside className="lg:col-span-4 lg:sticky lg:top-24">
          <Card className="overflow-hidden">
            <div className="px-5 py-3 bg-[#111111] dark:bg-[#141414] flex items-center justify-between">
              <p className="text-[11px] font-medium text-[#C6FF00] tracking-wide">
                Directory Preview
              </p>
              <span
                className={`text-xs font-semibold whitespace-nowrap ${
                  form.isAvailable ? 'text-emerald-400' : 'text-neutral-400'
                }`}
              >
                {form.isAvailable ? 'Available' : 'Paused'}
              </span>
            </div>

            <div className="aspect-square bg-[#161616] overflow-hidden relative">
              {form.avatarUrl ? (
                <SafeImage
                  src={form.avatarUrl}
                  alt={displayName}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-neutral-400 px-6 text-center select-none">
                  <span className="font-display text-5xl font-bold text-white/90 tracking-tight">
                    {getInitials(displayName)}
                  </span>
                  <span className="mt-3 text-xs text-neutral-500">
                    Upload a coach portrait to complete your card
                  </span>
                </div>
              )}
            </div>

            <div className="p-6 space-y-4">
              <div>
                <h3 className="font-display text-xl font-bold text-[#111111] dark:text-white leading-snug">
                  {displayName}
                </h3>
                <p className="mt-1 text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  {form.specialization.trim() || 'Specialization'} ·{' '}
                  <span className="font-mono tabular-nums">{form.experienceYears || 0} yrs</span> exp
                </p>
              </div>

              {form.certifications.trim() && (
                <p className="text-xs font-medium text-[#111111] dark:text-neutral-200">
                  {form.certifications.trim()}
                </p>
              )}

              <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-400 line-clamp-3">
                {form.bio.trim() || 'Add a brief coaching bio to help members understand your specialty and training style.'}
              </p>

              <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-neutral-500 dark:text-neutral-400 block">Session rate</span>
                  <span className="mt-1 font-mono tabular-nums font-semibold text-sm text-[#111111] dark:text-white block">
                    {formatInr(form.hourlyRateInr)}/hr
                  </span>
                </div>
                <div>
                  <span className="text-neutral-500 dark:text-neutral-400 block">Bookings</span>
                  <span className="mt-1 font-medium text-sm text-[#111111] dark:text-white block">
                    {form.isAvailable ? 'Open' : 'Paused'}
                  </span>
                </div>
              </div>

              <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
                <p className="text-xs text-neutral-500 dark:text-neutral-400">Weekly schedule</p>
                {form.availability.length === 0 ? (
                  <p className="text-xs text-neutral-400 dark:text-neutral-500">By appointment only</p>
                ) : (
                  <div className="space-y-1.5">
                    {form.availability.slice(0, 5).map((slot, idx) => (
                      <div key={idx} className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#111111] dark:text-neutral-200">{slot.day}</span>
                        <span className="font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                          {slot.start} – {slot.end}
                        </span>
                      </div>
                    ))}
                    {form.availability.length > 5 && (
                      <p className="text-[11px] font-mono text-neutral-400 dark:text-neutral-500">
                        +{form.availability.length - 5} more slots
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
