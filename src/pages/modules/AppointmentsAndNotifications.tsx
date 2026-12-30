import React, { useEffect, useState } from 'react';
import { Plus, Upload, CheckCheck } from 'lucide-react';
import { api, extractErrorMessage, formatDate, formatDateTime } from '../../services/api';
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
  StatusText,
  Textarea,
} from '../../components/ui/Primitives';

interface Appointment {
  id: string;
  member_name: string;
  trainer_name: string;
  trainer_specialization: string;
  appointment_date: string;
  start_time: string;
  end_time: string;
  session_type: string;
  notes: string;
  status: string;
}

export function AppointmentsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isMember = user?.role === 'member';

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [trainers, setTrainers] = useState<Array<{ user_id: string; name: string; specialization: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  const [form, setForm] = useState({
    trainerId: '',
    appointmentDate: new Date().toISOString().slice(0, 10),
    startTime: '08:00',
    endTime: '09:00',
    sessionType: 'Personal Training',
    notes: '',
  });

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/appointments');
      setAppointments(data.appointments || []);
      if (isMember) {
        const tRes = await api.get('/trainers');
        const list = tRes.data.trainers || [];
        setTrainers(list);
        if (!form.trainerId && list.length > 0) {
          setForm((f) => ({ ...f, trainerId: list[0].user_id }));
        }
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

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/appointments', form);
      toast.success('Appointment requested.');
      setOpen(false);
      load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const updateStatus = async (id: string, status: 'confirmed' | 'completed' | 'cancelled') => {
    try {
      await api.patch(`/appointments/${id}/status`, { status });
      toast.success(`Appointment marked ${status}.`);
      load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Trainer Appointments"
        description={
          isMember
            ? 'Book personal training sessions with conflict checking and manage upcoming bookings.'
            : 'Confirm, complete, or cancel scheduled training sessions.'
        }
        actions={
          isMember && (
            <Button onClick={() => setOpen(true)} disabled={trainers.length === 0}>
              <Plus className="w-4 h-4" />
              Book Session
            </Button>
          )
        }
      />

      {loading ? (
        <LoadingRows rows={4} />
      ) : appointments.length === 0 ? (
        <EmptyState
          title="No appointments scheduled"
          description={
            isMember
              ? trainers.length === 0
                ? 'No trainers have been added by the administrator yet.'
                : 'Request your first 1-on-1 coaching session using the button above.'
              : 'Member appointment requests appear here automatically.'
          }
        />
      ) : (
        <Card className="p-6 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                <th className="pb-2 pr-4 font-medium">Date</th>
                <th className="pb-2 pr-4 font-medium">Time</th>
                <th className="pb-2 pr-4 font-medium">{isMember ? 'Trainer' : 'Member'}</th>
                <th className="pb-2 pr-4 font-medium">Session Type</th>
                <th className="pb-2 pr-4 font-medium">Status</th>
                <th className="pb-2 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/70">
              {appointments.map((a) => (
                <tr key={a.id}>
                  <td className="py-3 pr-4 font-mono tabular-nums">{formatDate(a.appointment_date)}</td>
                  <td className="py-3 pr-4 font-mono tabular-nums text-neutral-500">
                    {a.start_time} – {a.end_time}
                  </td>
                  <td className="py-3 pr-4 font-medium">
                    {isMember ? a.trainer_name : a.member_name}
                  </td>
                  <td className="py-3 pr-4">{a.session_type}</td>
                  <td className="py-3 pr-4"><StatusText status={a.status} /></td>
                  <td className="py-3 text-right">
                    <div className="inline-flex gap-2">
                      {!isMember && a.status === 'pending' && (
                        <Button size="sm" onClick={() => updateStatus(a.id, 'confirmed')}>Confirm</Button>
                      )}
                      {!isMember && a.status === 'confirmed' && (
                        <Button size="sm" variant="secondary" onClick={() => updateStatus(a.id, 'completed')}>Complete</Button>
                      )}
                      {(a.status === 'pending' || a.status === 'confirmed') && (
                        <Button size="sm" variant="outline" onClick={() => updateStatus(a.id, 'cancelled')}>Cancel</Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Book Trainer Appointment">
        <form onSubmit={handleBook} className="space-y-4">
          <Select label="Trainer" required value={form.trainerId} onChange={(e) => setForm({ ...form, trainerId: e.target.value })}>
            {trainers.map((t) => (
              <option key={t.user_id} value={t.user_id}>{t.name} ({t.specialization})</option>
            ))}
          </Select>
          <Input label="Date" type="date" required value={form.appointmentDate} onChange={(e) => setForm({ ...form, appointmentDate: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Start time" type="time" required value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
            <Input label="End time" type="time" required value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} />
          </div>
          <Select label="Session type" value={form.sessionType} onChange={(e) => setForm({ ...form, sessionType: e.target.value })}>
            <option>Personal Training</option>
            <option>Form Assessment</option>
            <option>Program Review</option>
            <option>Nutrition Check-In</option>
          </Select>
          <Textarea label="Notes (optional)" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Request Booking</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function NotificationsPage() {
  const toast = useToast();
  const [items, setItems] = useState<
    Array<{
      id: string;
      type: string;
      title: string;
      message: string;
      is_read: number;
      email_status: string;
      created_at: string;
    }>
  >([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/notifications');
      setItems(data.notifications || []);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markRead = async (id: string) => {
    await api.patch(`/notifications/${id}/read`);
    load();
  };

  const markAllRead = async () => {
    await api.patch('/notifications/read-all');
    toast.success('All notifications marked read.');
    load();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description="Workout assignments, coaching reminders, and appointment updates."
        actions={
          items.some((i) => !i.is_read) && (
            <Button variant="outline" onClick={markAllRead}>
              <CheckCheck className="w-4 h-4" />
              Mark All Read
            </Button>
          )
        }
      />
      {loading ? (
        <LoadingRows rows={4} />
      ) : items.length === 0 ? (
        <EmptyState title="No notifications yet" description="Updates from FitTrack will appear here." />
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <Card
              key={n.id}
              className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                n.is_read ? 'opacity-75' : 'border-[#111111] dark:border-[#C6FF00]'
              }`}
            >
              <div>
                <h3 className="text-sm font-semibold text-[#111111] dark:text-white">{n.title}</h3>
                <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">{n.message}</p>
                <p className="text-xs text-neutral-500 mt-1.5 font-mono tabular-nums">
                  {formatDateTime(n.created_at)}
                  {n.email_status !== 'not_requested' && ` · Email: ${n.email_status.replace('_', ' ')}`}
                </p>
              </div>
              {!n.is_read && (
                <Button size="sm" variant="outline" onClick={() => markRead(n.id)}>
                  Mark Read
                </Button>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function ProfileSettingsPage() {
  const { user, setUser } = useAuth();
  const toast = useToast();

  const [form, setForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    gender: user?.gender || '',
    dateOfBirth: user?.date_of_birth || '',
    address: user?.address || '',
    emergencyContact: user?.emergency_contact || '',
    fitnessGoal: user?.fitness_goal || '',
    targetWeightKg: user?.target_weight_kg ? String(user.target_weight_kg) : '',
    avatarUrl: user?.avatar_url || '',
  });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [uploading, setUploading] = useState(false);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const { data } = await api.post('/uploads/image', fd);
      setForm((f) => ({ ...f, avatarUrl: data.url }));
      toast.success(`Profile image uploaded (${data.provider}). Save profile to keep.`);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { data } = await api.put('/users/me', {
        ...form,
        targetWeightKg: form.targetWeightKg ? Number(form.targetWeightKg) : null,
      });
      setUser(data.user);
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/auth/change-password', pw);
      toast.success('Password changed successfully.');
      setPw({ currentPassword: '', newPassword: '' });
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="My Profile" description="Manage your personal information, fitness target, photo, and password." />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-8 p-6">
          <form onSubmit={saveProfile} className="space-y-4">
            <div className="flex items-center gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
              <div className="w-16 h-16 rounded-xl overflow-hidden bg-neutral-900 shrink-0">
                <SafeImage src={form.avatarUrl} alt={form.name} className="w-full h-full object-cover" />
              </div>
              <div>
                <p className="text-sm font-semibold">{user?.email}</p>
                <label className="mt-1 inline-flex items-center gap-2 text-xs font-medium underline underline-offset-4 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {uploading ? 'Uploading…' : 'Upload profile photo'}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={handleUpload} />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input label="Full name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <Input label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <Select label="Gender" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                <option value="">Not specified</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </Select>
              <Input label="Date of birth" type="date" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} />
              <Input label="Fitness goal" value={form.fitnessGoal} onChange={(e) => setForm({ ...form, fitnessGoal: e.target.value })} />
              <Input label="Target weight (kg)" type="number" step="0.1" value={form.targetWeightKg} onChange={(e) => setForm({ ...form, targetWeightKg: e.target.value })} />
            </div>
            <Input label="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            <Input label="Emergency contact" value={form.emergencyContact} onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })} />
            <div className="pt-2">
              <Button type="submit">Save Profile</Button>
            </div>
          </form>
        </Card>

        <Card className="lg:col-span-4 p-6 h-fit">
          <h2 className="font-display text-base font-bold mb-4">Change Password</h2>
          <form onSubmit={changePassword} className="space-y-4">
            <Input
              label="Current password"
              type="password"
              required
              value={pw.currentPassword}
              onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })}
            />
            <Input
              label="New password"
              type="password"
              minLength={8}
              required
              value={pw.newPassword}
              onChange={(e) => setPw({ ...pw, newPassword: e.target.value })}
            />
            <Button type="submit" variant="secondary" className="w-full">
              Update Password
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
