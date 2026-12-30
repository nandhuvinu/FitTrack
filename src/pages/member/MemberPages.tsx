import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { api, formatDate } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import {
  Button,
  Card,
  EmptyState,
  LoadingRows,
  PageHeader,
  StatTile,
  StatusText,
} from '../../components/ui/Primitives';

export function MemberDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<{
    todayName: string;
    todaysWorkouts: Array<{ title: string; exercise_name: string; muscle_group: string; sets: number; reps: string }>;
    attendance: { total: number; thisMonth: number };
    latestProgress: { weight_kg: number; bmi: number; recorded_at: string } | null;
    goal: { fitness_goal: string; target_weight_kg: number | null };
    upcomingAppointments: Array<{ id: string; trainer_name: string; appointment_date: string; start_time: string; session_type: string; status: string }>;
    recentProgress: Array<{ recorded_at: string; weight_kg: number; bmi: number }>;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/dashboards/member')
      .then((res) => setData(res.data))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingRows rows={6} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${user?.name || 'Member'}`}
        description="Track your daily training plan, attendance, upcoming sessions, and fitness progress."
        actions={
          <>
            <Link to="/member/attendance">
              <Button variant="outline">View QR Pass</Button>
            </Link>
            <Link to="/member/progress">
              <Button>Log Progress</Button>
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile
          label="Today's Exercises"
          value={data?.todaysWorkouts.length ?? 0}
          subtext={data?.todayName || 'Scheduled workout'}
        />
        <StatTile
          label="Visits This Month"
          value={data?.attendance.thisMonth ?? 0}
          subtext={`${data?.attendance.total ?? 0} total recorded check-ins`}
        />
        <StatTile
          label="Current Weight"
          value={data?.latestProgress ? `${data.latestProgress.weight_kg} kg` : '—'}
          subtext={data?.latestProgress ? `BMI ${data.latestProgress.bmi.toFixed(1)} (screening)` : 'No records yet'}
        />
        <StatTile
          label="Target Weight"
          value={data?.goal?.target_weight_kg ? `${data.goal.target_weight_kg} kg` : '—'}
          subtext={data?.goal?.fitness_goal || 'Set goal in profile'}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-bold">
              Today&apos;s Workout ({data?.todayName})
            </h2>
            <Link to="/member/workouts" className="text-xs underline underline-offset-4">
              All plans
            </Link>
          </div>
          {!data?.todaysWorkouts.length ? (
            <EmptyState
              title="Rest day or unassigned"
              description="No exercises are scheduled specifically for today. Check your full workout plans or templates."
            />
          ) : (
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {data.todaysWorkouts.map((w, idx) => (
                <div key={idx} className="py-3 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-medium">{w.exercise_name}</p>
                    <p className="text-xs text-neutral-500">{w.muscle_group} · {w.title}</p>
                  </div>
                  <span className="font-mono tabular-nums text-xs">{w.sets} × {w.reps}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-5 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-bold">Upcoming Appointments</h2>
            <Link to="/member/appointments" className="text-xs underline underline-offset-4">
              Book
            </Link>
          </div>
          {!data?.upcomingAppointments.length ? (
            <EmptyState
              title="No upcoming sessions"
              description="Book a personal training or assessment session with a coach."
            />
          ) : (
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {data.upcomingAppointments.map((a) => (
                <div key={a.id} className="py-3 flex items-center justify-between text-sm gap-3">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{a.trainer_name}</p>
                    <p className="text-xs text-neutral-500 font-mono tabular-nums">
                      {formatDate(a.appointment_date)} · {a.start_time}
                    </p>
                  </div>
                  <StatusText status={a.status} />
                </div>
              ))}
            </div>
          )}
        </Card>

        {data?.recentProgress && data.recentProgress.length > 0 && (
          <Card className="lg:col-span-12 p-6">
            <h2 className="font-display text-base font-bold mb-4">Recent Body Weight Trend (kg)</h2>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.recentProgress.map((r) => ({ date: formatDate(r.recorded_at), weight: r.weight_kg }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,120,120,0.2)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#888" />
                  <YAxis tick={{ fontSize: 11 }} stroke="#888" domain={['dataMin - 2', 'dataMax + 2']} />
                  <Tooltip contentStyle={{ backgroundColor: '#1E1E1E', border: '1px solid #333', borderRadius: 8, color: '#fff', fontSize: 12 }} />
                  <Line type="monotone" dataKey="weight" stroke="#C6FF00" strokeWidth={2.5} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

