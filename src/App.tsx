import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth, type UserRole } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { PublicLayout } from './layouts/PublicLayout';
import { DashboardLayout } from './layouts/DashboardLayout';
import { AboutPage, LandingPage, PublicTrainersPage } from './pages/public/PublicPages';
import { ForgotPasswordPage, LoginPage, RegisterPage } from './pages/public/AuthPages';
import { MemberDashboard } from './pages/member/MemberPages';
import { TrainerDashboard, TrainerMembersPage, TrainerProfilePage } from './pages/trainer/TrainerPages';
import {
  AdminDashboard,
  AdminMembersPage,
  AdminReportsPage,
  AdminSettingsPage,
  AdminTrainersPage,
} from './pages/admin/AdminPages';
import { ExerciseLibraryPage, WorkoutsPage } from './pages/modules/ExercisesAndWorkouts';
import { DietPlannerPage, FitnessProgressPage } from './pages/modules/ProgressAndDiet';
import { AttendancePage } from './pages/modules/AttendanceQr';
import {
  AppointmentsPage,
  NotificationsPage,
  ProfileSettingsPage,
} from './pages/modules/AppointmentsAndNotifications';

function RequireRole({
  roles,
  children,
}: {
  roles: UserRole[];
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F6F4] dark:bg-[#111111] text-sm text-neutral-500">
        Loading workspace…
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) {
    const target = user.role === 'admin' ? '/admin' : user.role === 'trainer' ? '/trainer' : '/member';
    return <Navigate to={target} replace />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              {/* Public Routes */}
              <Route element={<PublicLayout />}>
                <Route path="/" element={<LandingPage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/trainers" element={<PublicTrainersPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              </Route>

              {/* Member Portal */}
              <Route
                path="/member"
                element={
                  <RequireRole roles={['member']}>
                    <DashboardLayout />
                  </RequireRole>
                }
              >
                <Route index element={<MemberDashboard />} />
                <Route path="profile" element={<ProfileSettingsPage />} />
                <Route path="workouts" element={<WorkoutsPage />} />
                <Route path="exercises" element={<ExerciseLibraryPage />} />
                <Route path="progress" element={<FitnessProgressPage />} />
                <Route path="diet" element={<DietPlannerPage />} />
                <Route path="attendance" element={<AttendancePage />} />
                <Route path="appointments" element={<AppointmentsPage />} />
                <Route path="notifications" element={<NotificationsPage />} />
              </Route>

              {/* Trainer Portal */}
              <Route
                path="/trainer"
                element={
                  <RequireRole roles={['trainer']}>
                    <DashboardLayout />
                  </RequireRole>
                }
              >
                <Route index element={<TrainerDashboard />} />
                <Route path="members" element={<TrainerMembersPage />} />
                <Route path="workouts" element={<WorkoutsPage />} />
                <Route path="exercises" element={<ExerciseLibraryPage />} />
                <Route path="appointments" element={<AppointmentsPage />} />
                <Route path="progress" element={<FitnessProgressPage />} />
                <Route path="diet" element={<DietPlannerPage />} />
                <Route path="attendance" element={<AttendancePage />} />
                <Route path="profile" element={<TrainerProfilePage />} />
              </Route>

              {/* Admin Portal */}
              <Route
                path="/admin"
                element={
                  <RequireRole roles={['admin']}>
                    <DashboardLayout />
                  </RequireRole>
                }
              >
                <Route index element={<AdminDashboard />} />
                <Route path="members" element={<AdminMembersPage />} />
                <Route path="trainers" element={<AdminTrainersPage />} />
                <Route path="exercises" element={<ExerciseLibraryPage />} />
                <Route path="workouts" element={<WorkoutsPage />} />
                <Route path="attendance" element={<AttendancePage />} />
                <Route path="reports" element={<AdminReportsPage />} />
                <Route path="settings" element={<AdminSettingsPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
