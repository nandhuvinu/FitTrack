import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Plus, Download, Printer } from 'lucide-react';
import { api, extractErrorMessage, formatDate, formatDateTime, formatInr } from '../../services/api';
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
  StatusText,
  Textarea,
} from '../../components/ui/Primitives';

export function AdminDashboard() {
  const [data, setData] = useState<{
    metrics: {
      totalMembers: number;
      activeMembers: number;
      totalTrainers: number;
      dailyAttendance: number;
      currentlyCheckedIn: number;
      totalWorkouts: number;
      upcomingAppointments: number;
    };
    attendanceSeries: Array<{ date: string; checkIns: number }>;
    recentAttendance: Array<{ id: string; member_name: string; check_in_time: string; check_out_time: string | null; method: string }>;
    upcomingAppointments: Array<{ id: string; appointment_date: string; start_time: string; session_type: string; status: string; member_name: string; trainer_name: string }>;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/admin/dashboard')
      .then((res) => setData(res.data))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingRows rows={6} />;
  const m = data?.metrics;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin Overview"
        description="Live operational metrics calculated directly from gym database records."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile label="Total Members" value={m?.totalMembers ?? 0} subtext={`${m?.activeMembers ?? 0} active accounts`} />
        <StatTile label="Active Trainers" value={m?.totalTrainers ?? 0} subtext={`${m?.upcomingAppointments ?? 0} upcoming sessions`} />
        <StatTile label="Daily Attendance" value={m?.dailyAttendance ?? 0} subtext={`${m?.currentlyCheckedIn ?? 0} currently inside`} />
        <StatTile label="Workout Plans" value={m?.totalWorkouts ?? 0} subtext="Active training programs" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-6 p-6">
          <h2 className="font-display text-base font-bold mb-4">7-Day Attendance</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.attendanceSeries || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,120,120,0.2)" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#888" />
                <YAxis tick={{ fontSize: 11 }} stroke="#888" allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: '#1E1E1E', border: '1px solid #333', borderRadius: 8, color: '#fff', fontSize: 12 }} />
                <Bar dataKey="checkIns" fill="#C6FF00" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-6 p-6 overflow-x-auto">
          <h2 className="font-display text-base font-bold mb-4">Upcoming Appointments</h2>
          {!data?.upcomingAppointments.length ? (
            <EmptyState title="No upcoming sessions" description="Member bookings with coaches appear here automatically." />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                  <th className="pb-2 pr-3 font-medium">Date</th>
                  <th className="pb-2 pr-3 font-medium">Member</th>
                  <th className="pb-2 pr-3 font-medium">Coach</th>
                  <th className="pb-2 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/70">
                {data.upcomingAppointments.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2.5 pr-3 font-mono text-xs tabular-nums">{formatDate(a.appointment_date)} {a.start_time}</td>
                    <td className="py-2.5 pr-3">{a.member_name}</td>
                    <td className="py-2.5 pr-3 text-neutral-500">{a.trainer_name}</td>
                    <td className="py-2.5 text-right"><StatusText status={a.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card className="lg:col-span-12 p-6 overflow-x-auto">
          <h2 className="font-display text-base font-bold mb-4">Recent Check-Ins</h2>
          {!data?.recentAttendance.length ? (
            <EmptyState title="No check-ins recorded yet" description="QR and manual front-desk check-ins appear here." />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                  <th className="pb-2 pr-4 font-medium">Member</th>
                  <th className="pb-2 pr-4 font-medium">Check In</th>
                  <th className="pb-2 pr-4 font-medium">Check Out</th>
                  <th className="pb-2 pr-4 font-medium">Method</th>
                  <th className="pb-2 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/70">
                {data.recentAttendance.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-4 font-medium">{r.member_name}</td>
                    <td className="py-2.5 pr-4 font-mono text-xs tabular-nums">{formatDateTime(r.check_in_time)}</td>
                    <td className="py-2.5 pr-4 font-mono text-xs tabular-nums text-neutral-500">
                      {r.check_out_time ? formatDateTime(r.check_out_time) : 'Still inside'}
                    </td>
                    <td className="py-2.5 pr-4 uppercase text-xs text-neutral-500">{r.method}</td>
                    <td className="py-2.5 text-right"><StatusText status={r.check_out_time ? 'completed' : 'active'} /></td>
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

export function AdminMembersPage() {
  const toast = useToast();
  const [members, setMembers] = useState<Array<{
    id: string; name: string; email: string; phone: string; gender: string; fitness_goal: string;
    assigned_trainer_id: string | null; trainer_name: string | null; is_active: number; qr_token: string;
  }>>([]);
  const [trainers, setTrainers] = useState<Array<{ user_id: string; name: string }>>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '', fitnessGoal: 'General Fitness', assignedTrainerId: '' });

  const load = async () => {
    setLoading(true);
    try {
      const [mRes, tRes] = await Promise.all([
        api.get('/users/members', { params: { search } }),
        api.get('/trainers'),
      ]);
      setMembers(mRes.data.members || []);
      setTrainers(tRes.data.trainers || []);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/users/members', form);
      toast.success('Member account created.');
      setAddOpen(false);
      setForm({ name: '', email: '', password: '', phone: '', fitnessGoal: 'General Fitness', assignedTrainerId: '' });
      load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const toggleActive = async (m: (typeof members)[number]) => {
    try {
      await api.put(`/users/members/${m.id}`, {
        name: m.name,
        phone: m.phone,
        gender: m.gender || '',
        fitnessGoal: m.fitness_goal,
        assignedTrainerId: m.assigned_trainer_id,
        isActive: !m.is_active,
      });
      toast.success(m.is_active ? 'Member deactivated.' : 'Member reactivated.');
      load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const assignTrainer = async (m: (typeof members)[number], trainerId: string) => {
    try {
      await api.put(`/users/members/${m.id}`, {
        name: m.name,
        phone: m.phone,
        gender: m.gender || '',
        fitnessGoal: m.fitness_goal,
        assignedTrainerId: trainerId || null,
        isActive: Boolean(m.is_active),
      });
      toast.success('Trainer assignment updated.');
      load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Member Management"
        description="Register members, assign coaches, review QR codes, and deactivate or restore accounts."
        actions={<Button onClick={() => setAddOpen(true)}><Plus className="w-4 h-4" /> Add Member</Button>}
      />

      <Card className="p-4 flex gap-3">
        <Input placeholder="Search name, email, or phone…" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} className="flex-1" />
        <Button variant="secondary" onClick={load}>Filter</Button>
      </Card>

      {loading ? (
        <LoadingRows rows={5} />
      ) : members.length === 0 ? (
        <EmptyState title="No members registered" description="Add your first member or share the public registration page." />
      ) : (
        <Card className="p-6 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                <th className="pb-2 pr-4 font-medium">Member</th>
                <th className="pb-2 pr-4 font-medium">QR Token</th>
                <th className="pb-2 pr-4 font-medium">Goal</th>
                <th className="pb-2 pr-4 font-medium">Assigned Trainer</th>
                <th className="pb-2 pr-4 font-medium">Account</th>
                <th className="pb-2 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/70">
              {members.map((m) => (
                <tr key={m.id}>
                  <td className="py-3 pr-4">
                    <div className="font-medium">{m.name}</div>
                    <div className="text-xs text-neutral-500">{m.email}</div>
                  </td>
                  <td className="py-3 pr-4 font-mono text-xs text-neutral-500">{m.qr_token}</td>
                  <td className="py-3 pr-4 text-neutral-600 dark:text-neutral-300">{m.fitness_goal || '—'}</td>
                  <td className="py-3 pr-4">
                    <select
                      value={m.assigned_trainer_id || ''}
                      onChange={(e) => assignTrainer(m, e.target.value)}
                      aria-label={`Assign trainer to ${m.name}`}
                      className="rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#141414] px-2 py-1 text-xs"
                    >
                      <option value="">Unassigned</option>
                      {trainers.map((t) => <option key={t.user_id} value={t.user_id}>{t.name}</option>)}
                    </select>
                  </td>
                  <td className="py-3 pr-4"><StatusText status={m.is_active ? 'active' : 'inactive'} /></td>
                  <td className="py-3 text-right">
                    <Button size="sm" variant="outline" onClick={() => toggleActive(m)}>
                      {m.is_active ? 'Deactivate' : 'Activate'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add New Member">
        <form onSubmit={handleAdd} className="space-y-4">
          <Input label="Full name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input label="Email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input label="Temporary password (min 8 chars)" type="password" minLength={8} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <Input label="Fitness goal" value={form.fitnessGoal} onChange={(e) => setForm({ ...form, fitnessGoal: e.target.value })} />
          </div>
          <Select label="Assign trainer (optional)" value={form.assignedTrainerId} onChange={(e) => setForm({ ...form, assignedTrainerId: e.target.value })}>
            <option value="">Unassigned</option>
            {trainers.map((t) => <option key={t.user_id} value={t.user_id}>{t.name}</option>)}
          </Select>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit">Create Member</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function AdminTrainersPage() {
  const toast = useToast();
  const [trainers, setTrainers] = useState<Array<{ user_id: string; name: string; email: string; specialization: string; experience_years: number; hourly_rate_inr: number; assigned_members_count: number; is_available: boolean; is_active: boolean }>>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [togglingFor, setTogglingFor] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '', email: '', password: '', phone: '', specialization: 'Strength & Conditioning',
    experienceYears: 4, certifications: '', bio: '', hourlyRateInr: 1200,
    avatarUrl: '/src/assets/images/trainer_portrait_one_1798510592535.jpg',
  });

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/trainers/manage');
      setTrainers(data.trainers || []);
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
      await api.post('/trainers', form);
      toast.success('Trainer account created.');
      setOpen(false);
      setForm({ ...form, name: '', email: '', password: '', phone: '', certifications: '', bio: '' });
      load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const toggleActive = async (t: (typeof trainers)[number]) => {
    setTogglingFor(t.user_id);
    try {
      await api.patch(`/trainers/${t.user_id}/status`, { isActive: !t.is_active });
      toast.success(t.is_active ? 'Trainer deactivated.' : 'Trainer reactivated.');
      load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setTogglingFor(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Trainer Management"
        description="Onboard coaches with login credentials, specializations, and directory portraits."
        actions={<Button onClick={() => setOpen(true)}><Plus className="w-4 h-4" /> Add Trainer</Button>}
      />
      {loading ? (
        <LoadingRows rows={4} />
      ) : trainers.length === 0 ? (
        <EmptyState title="No trainers onboarded" description="Create trainer accounts so members can book sessions and receive workout plans." action={<Button onClick={() => setOpen(true)}>Add First Trainer</Button>} />
      ) : (
        <Card className="p-6 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                <th className="pb-2 pr-4 font-medium">Coach</th>
                <th className="pb-2 pr-4 font-medium">Specialization</th>
                <th className="pb-2 pr-4 font-medium text-right">Experience</th>
                <th className="pb-2 pr-4 font-medium text-right">Members</th>
                <th className="pb-2 pr-4 font-medium text-right">Rate/hr</th>
                <th className="pb-2 pr-4 font-medium text-right">Status</th>
                <th className="pb-2 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/70">
              {trainers.map((t) => (
                <tr key={t.user_id}>
                  <td className="py-3 pr-4">
                    <div className="font-medium">{t.name}</div>
                    <div className="text-xs text-neutral-500">{t.email}</div>
                  </td>
                  <td className="py-3 pr-4">{t.specialization}</td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums">{t.experience_years} yrs</td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums">{t.assigned_members_count}</td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums">{formatInr(t.hourly_rate_inr)}</td>
                  <td className="py-3 pr-4 text-right"><StatusText status={t.is_active ? 'active' : 'inactive'} /></td>
                  <td className="py-3 text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={togglingFor === t.user_id}
                      onClick={() => toggleActive(t)}
                    >
                      {t.is_active ? 'Deactivate' : 'Activate'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Register Trainer Account">
        <form onSubmit={handleCreate} className="space-y-4">
          <Input label="Full name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <Input label="Password" type="password" minLength={8} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Specialization" required value={form.specialization} onChange={(e) => setForm({ ...form, specialization: e.target.value })} />
            <Input label="Experience (yrs)" type="number" min={0} required value={form.experienceYears} onChange={(e) => setForm({ ...form, experienceYears: Number(e.target.value) })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Hourly rate (INR)" type="number" min={0} value={form.hourlyRateInr} onChange={(e) => setForm({ ...form, hourlyRateInr: Number(e.target.value) })} />
            <Select label="Portrait preset" value={form.avatarUrl} onChange={(e) => setForm({ ...form, avatarUrl: e.target.value })}>
              <option value="/src/assets/images/trainer_portrait_one_1798510592535.jpg">Studio Portrait A</option>
              <option value="/src/assets/images/trainer_portrait_two_1798510592514.jpg">Studio Portrait B</option>
            </Select>
          </div>
          <Input label="Certifications" placeholder="CSCS, ACE, Precision Nutrition..." value={form.certifications} onChange={(e) => setForm({ ...form, certifications: e.target.value })} />
          <Textarea label="Bio" rows={2} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Create Trainer</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function AdminReportsPage() {
  const toast = useToast();
  const downloadCsv = async (type: 'members' | 'attendance') => {
    try {
      const res = await api.get(`/admin/reports/export?type=${type}`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fittrack-${type}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${type} CSV report.`);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Exports"
        description="Download live CSV exports for member audits and attendance reviews."
        actions={<Button variant="outline" onClick={() => window.print()}><Printer className="w-4 h-4" /> Print Page</Button>}
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {[
          { key: 'members' as const, title: 'Members Directory CSV', desc: 'Names, emails, phone numbers, goals, account status, and registration timestamps.' },
          { key: 'attendance' as const, title: 'Attendance Log CSV', desc: 'Complete check-in and check-out history across QR and manual front-desk scans.' },
        ].map((rep) => (
          <Card key={rep.key} className="p-6 flex flex-col justify-between">
            <div>
              <h2 className="font-display text-lg font-bold">{rep.title}</h2>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-2">{rep.desc}</p>
            </div>
            <Button className="mt-6 w-full" variant="secondary" onClick={() => downloadCsv(rep.key)}>
              <Download className="w-4 h-4" /> Download CSV
            </Button>
          </Card>
        ))}
      </div>
    </div>
  );
}

const CURRENCY_OPTIONS = [
  { code: 'INR', label: 'INR — Indian Rupee' },
  { code: 'USD', label: 'USD — US Dollar' },
  { code: 'EUR', label: 'EUR — Euro' },
  { code: 'GBP', label: 'GBP — British Pound' },
  { code: 'AED', label: 'AED — UAE Dirham' },
  { code: 'SGD', label: 'SGD — Singapore Dollar' },
  { code: 'AUD', label: 'AUD — Australian Dollar' },
];

interface GymSettingsForm {
  gymName: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  openingHours: string;
  currency: string;
  taxPercent: number;
  maxDailyCapacity: number;
}

const DEFAULT_GYM_SETTINGS: GymSettingsForm = {
  gymName: '',
  tagline: '',
  address: '',
  phone: '',
  email: '',
  openingHours: '',
  currency: 'INR',
  taxPercent: 18,
  maxDailyCapacity: 120,
};

export function AdminSettingsPage() {
  const toast = useToast();
  const [settings, setSettings] = useState<GymSettingsForm>(DEFAULT_GYM_SETTINGS);
  const [initialSettings, setInitialSettings] = useState<GymSettingsForm>(DEFAULT_GYM_SETTINGS);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get('/admin/settings')
      .then((res) => {
        const merged: GymSettingsForm = {
          ...DEFAULT_GYM_SETTINGS,
          ...(res.data.settings || {}),
        };
        setSettings(merged);
        setInitialSettings(merged);
        setUpdatedAt(res.data.updatedAt || null);
      })
      .catch((err) => {
        toast.error(extractErrorMessage(err));
      })
      .finally(() => setLoading(false));
  }, []);

  const isDirty = JSON.stringify(settings) !== JSON.stringify(initialSettings);

  const handleDiscard = () => {
    setSettings(initialSettings);
  };

  const save = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!settings.gymName.trim() || settings.gymName.trim().length < 2) {
      toast.error('Please enter a gym name of at least 2 characters.');
      return;
    }
    setSaving(true);
    try {
      const payload: GymSettingsForm = {
        ...settings,
        gymName: settings.gymName.trim(),
        tagline: settings.tagline.trim(),
        address: settings.address.trim(),
        phone: settings.phone.trim(),
        email: settings.email.trim(),
        openingHours: settings.openingHours.trim(),
        currency: settings.currency.trim().toUpperCase(),
        taxPercent: Number(settings.taxPercent),
        maxDailyCapacity: Math.round(Number(settings.maxDailyCapacity)),
      };
      const { data } = await api.put('/admin/settings', payload);
      const saved: GymSettingsForm = { ...DEFAULT_GYM_SETTINGS, ...(data.settings || payload) };
      setSettings(saved);
      setInitialSettings(saved);
      setUpdatedAt(data.updatedAt || new Date().toISOString());
      toast.success('Gym settings saved.');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const currencyChoices = CURRENCY_OPTIONS.some((c) => c.code === settings.currency)
    ? CURRENCY_OPTIONS
    : [{ code: settings.currency, label: settings.currency }, ...CURRENCY_OPTIONS];

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Gym Settings"
          description="Manage your studio identity, contact directory, operating hours, and regional defaults."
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gym Settings"
        description="Manage your studio identity, contact directory, operating hours, and regional defaults."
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
              disabled={!isDirty || saving}
            >
              Discard
            </Button>
            <Button
              type="button"
              onClick={() => save()}
              disabled={!isDirty || saving}
            >
              {saving ? 'Saving…' : 'Save Changes'}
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
                  Studio Identity
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                  Displayed across the header, receipts, and member onboarding confirmations.
                </p>
              </div>
              <div className="md:col-span-8 space-y-4">
                <Input
                  label="Gym name"
                  required
                  minLength={2}
                  maxLength={120}
                  placeholder="FitTrack Performance Club"
                  value={settings.gymName}
                  onChange={(e) => setSettings({ ...settings, gymName: e.target.value })}
                />
                <div className="space-y-1">
                  <Textarea
                    label="Tagline"
                    rows={2}
                    maxLength={240}
                    placeholder="Strength, conditioning, and measurable progress under one roof."
                    value={settings.tagline}
                    onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
                  />
                  <div className="flex justify-end">
                    <span className="font-mono text-[11px] tabular-nums text-neutral-400 dark:text-neutral-500">
                      {settings.tagline.length} / 240
                    </span>
                  </div>
                </div>
              </div>
            </section>

            <section className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6">
              <div className="md:col-span-4">
                <h2 className="font-display text-base font-bold text-[#111111] dark:text-white">
                  Contact & Schedule
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                  Front-desk contact details and staffed training hours shown to members and coaches.
                </p>
              </div>
              <div className="md:col-span-8 space-y-4">
                <Input
                  label="Address"
                  maxLength={300}
                  placeholder="42 Industrial Avenue, Indiranagar, Bengaluru 560038"
                  value={settings.address}
                  onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Phone"
                    maxLength={40}
                    placeholder="+91 80 4120 8840"
                    className="font-mono tabular-nums"
                    value={settings.phone}
                    onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                  />
                  <Input
                    label="Email"
                    type="email"
                    placeholder="frontdesk@fittrackclub.in"
                    value={settings.email}
                    onChange={(e) => setSettings({ ...settings, email: e.target.value })}
                  />
                </div>
                <Input
                  label="Opening hours"
                  maxLength={200}
                  placeholder="Mon–Sat: 5:30 AM – 10:30 PM · Sun: 7:00 AM – 6:00 PM"
                  value={settings.openingHours}
                  onChange={(e) => setSettings({ ...settings, openingHours: e.target.value })}
                />
              </div>
            </section>

            <section className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6">
              <div className="md:col-span-4">
                <h2 className="font-display text-base font-bold text-[#111111] dark:text-white">
                  Regional & Capacity
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                  Currency formatting, default tax percentage, and safe daily floor capacity limit.
                </p>
              </div>
              <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Select
                  label="Currency"
                  value={settings.currency}
                  onChange={(e) => setSettings({ ...settings, currency: e.target.value })}
                >
                  {currencyChoices.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </Select>
                <Input
                  label="GST / Tax (%)"
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  className="font-mono tabular-nums"
                  value={settings.taxPercent}
                  onChange={(e) => setSettings({ ...settings, taxPercent: Number(e.target.value) })}
                />
                <Input
                  label="Daily capacity"
                  type="number"
                  min={10}
                  max={2000}
                  step={1}
                  className="font-mono tabular-nums"
                  value={settings.maxDailyCapacity}
                  onChange={(e) => setSettings({ ...settings, maxDailyCapacity: Number(e.target.value) })}
                />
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
                  disabled={!isDirty || saving}
                >
                  Discard
                </Button>
                <Button type="submit" disabled={!isDirty || saving}>
                  {saving ? 'Saving…' : 'Save Changes'}
                </Button>
              </div>
            </div>
          </form>
        </Card>

        <aside className="lg:col-span-4 lg:sticky lg:top-24">
          <Card className="overflow-hidden">
            <div className="bg-[#111111] dark:bg-[#141414] px-6 py-6 text-white">
              <p className="text-[11px] font-medium text-[#C6FF00] tracking-wide">
                Studio Profile Preview
              </p>
              <h3 className="mt-2 font-display text-xl font-bold leading-snug text-balance">
                {settings.gymName.trim() || 'Your Gym Name'}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-neutral-300">
                {settings.tagline.trim() || 'Add a concise tagline describing your studio focus.'}
              </p>
            </div>

            <div className="px-6 divide-y divide-neutral-200 dark:divide-neutral-800 text-sm">
              <div className="py-3.5">
                <p className="text-xs text-neutral-500 dark:text-neutral-400">Address</p>
                <p className="mt-1 text-xs leading-relaxed text-[#111111] dark:text-neutral-200">
                  {settings.address.trim() || 'Not specified'}
                </p>
              </div>
              <div className="py-3.5">
                <p className="text-xs text-neutral-500 dark:text-neutral-400">Phone</p>
                <p className="mt-1 font-mono text-xs tabular-nums text-[#111111] dark:text-neutral-200">
                  {settings.phone.trim() || 'Not specified'}
                </p>
              </div>
              <div className="py-3.5">
                <p className="text-xs text-neutral-500 dark:text-neutral-400">Email</p>
                <p className="mt-1 text-xs text-[#111111] dark:text-neutral-200 break-all">
                  {settings.email.trim() || 'Not specified'}
                </p>
              </div>
              <div className="py-3.5">
                <p className="text-xs text-neutral-500 dark:text-neutral-400">Opening hours</p>
                <p className="mt-1 text-xs leading-relaxed text-[#111111] dark:text-neutral-200">
                  {settings.openingHours.trim() || 'Not specified'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 divide-x divide-neutral-200 dark:divide-neutral-800 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#161616]">
              <div className="px-4 py-4">
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">Currency</p>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#111111] dark:text-white">
                  {settings.currency || '—'}
                </p>
              </div>
              <div className="px-4 py-4">
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">Tax rate</p>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#111111] dark:text-white">
                  {Number.isFinite(settings.taxPercent) ? `${settings.taxPercent}%` : '—'}
                </p>
              </div>
              <div className="px-4 py-4">
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">Capacity</p>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#111111] dark:text-white">
                  {Number.isFinite(settings.maxDailyCapacity) ? settings.maxDailyCapacity : '—'}
                </p>
              </div>
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
