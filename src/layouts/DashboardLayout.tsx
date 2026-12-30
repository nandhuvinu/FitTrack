import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  UserCog,
  Dumbbell,
  ClipboardList,
  QrCode,
  BarChart3,
  Settings,
  Bell,
  CalendarDays,
  TrendingUp,
  Apple,
  UserCircle,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { api } from '../services/api';

interface NavEntry {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
}

const ADMIN_NAV: NavEntry[] = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/members', label: 'Members', icon: Users },
  { to: '/admin/trainers', label: 'Trainers', icon: UserCog },
  { to: '/admin/exercises', label: 'Exercises', icon: Dumbbell },
  { to: '/admin/workouts', label: 'Workouts', icon: ClipboardList },
  { to: '/admin/attendance', label: 'Attendance QR', icon: QrCode },
  { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];

const TRAINER_NAV: NavEntry[] = [
  { to: '/trainer', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/trainer/members', label: 'My Members', icon: Users },
  { to: '/trainer/workouts', label: 'Workouts', icon: ClipboardList },
  { to: '/trainer/exercises', label: 'Exercises', icon: Dumbbell },
  { to: '/trainer/appointments', label: 'Appointments', icon: CalendarDays },
  { to: '/trainer/progress', label: 'Progress Monitor', icon: TrendingUp },
  { to: '/trainer/diet', label: 'Diet Plans', icon: Apple },
  { to: '/trainer/attendance', label: 'QR Scanner', icon: QrCode },
  { to: '/trainer/profile', label: 'Trainer Profile', icon: UserCircle },
];

const MEMBER_NAV: NavEntry[] = [
  { to: '/member', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/member/workouts', label: 'Workout Plans', icon: ClipboardList },
  { to: '/member/exercises', label: 'Exercise Library', icon: Dumbbell },
  { to: '/member/progress', label: 'Fitness Progress', icon: TrendingUp },
  { to: '/member/diet', label: 'Diet Planner', icon: Apple },
  { to: '/member/attendance', label: 'Attendance & QR', icon: QrCode },
  { to: '/member/appointments', label: 'Appointments', icon: CalendarDays },
  { to: '/member/notifications', label: 'Notifications', icon: Bell },
  { to: '/member/profile', label: 'My Profile', icon: UserCircle },
];

export function DashboardLayout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!user) return;
    api
      .get('/notifications')
      .then((res) => setUnreadCount(Number(res.data.unreadCount || 0)))
      .catch(() => {});
  }, [user, location.pathname]);

  if (!user) return null;

  const navItems =
    user.role === 'admin' ? ADMIN_NAV : user.role === 'trainer' ? TRAINER_NAV : MEMBER_NAV;
  const roleLabel =
    user.role === 'admin' ? 'Administrator' : user.role === 'trainer' ? 'Coach' : 'Member';

  const notifLink =
    user.role === 'member' ? '/member/notifications' : user.role === 'admin' ? '/admin/settings' : '/trainer/appointments';

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="h-full flex flex-col bg-[#111111] text-neutral-200 border-r border-neutral-800">
      <div className="h-16 px-5 flex items-center justify-between border-b border-neutral-800 shrink-0">
        <Link to="/" className="font-display text-lg font-extrabold tracking-tight text-white">
          FitTrack
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1.5 rounded-md text-neutral-400 hover:text-white"
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-5 py-3 border-b border-neutral-800/80">
        <p className="text-xs text-neutral-400">{roleLabel} Workspace</p>
        <p className="text-sm font-medium text-white truncate mt-0.5">{user.name}</p>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#C6FF00] text-[#111111] font-semibold'
                    : 'text-neutral-300 hover:bg-neutral-800/80 hover:text-white'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
              {item.label === 'Notifications' && unreadCount > 0 && (
                <span className="ml-auto font-mono text-[11px] tabular-nums opacity-80">
                  {unreadCount}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="p-3 border-t border-neutral-800 space-y-1 shrink-0">
        <button
          type="button"
          onClick={toggleTheme}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-neutral-300 hover:bg-neutral-800 hover:text-white transition-colors cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
        </button>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-neutral-300 hover:bg-neutral-800 hover:text-white transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F6F6F4] dark:bg-[#111111] text-[#111111] dark:text-[#F4F4F2]">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile sidebar drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">{sidebarContent}</div>
          <div
            className="flex-1 bg-black/60"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      {/* Main content area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 border-b border-neutral-200 dark:border-neutral-800 bg-white/95 dark:bg-[#161616]/95 backdrop-blur px-4 sm:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 rounded-lg text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-neutral-500 dark:text-neutral-400 truncate">
              <span>{roleLabel}</span>
              <span className="mx-2">/</span>
              <span className="font-medium text-[#111111] dark:text-white">
                {navItems.find((n) =>
                  n.end ? location.pathname === n.to : location.pathname.startsWith(n.to)
                )?.label || 'Overview'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {user.role === 'member' && (
              <Link
                to={notifLink}
                aria-label="Notifications"
                className="relative p-2 rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 font-mono text-[10px] font-bold bg-[#C6FF00] text-[#111111] rounded px-1">
                    {unreadCount}
                  </span>
                )}
              </Link>
            )}
            <Link
              to={user.role === 'member' ? '/member/profile' : user.role === 'trainer' ? '/trainer/profile' : '/admin/settings'}
              className="text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:text-[#111111] dark:hover:text-white truncate max-w-[140px]"
            >
              {user.email}
            </Link>
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-8 max-w-[1400px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
