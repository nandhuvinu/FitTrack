import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

interface PublicSettings {
  gymName?: string;
  tagline?: string;
  address?: string;
  phone?: string;
  email?: string;
  openingHours?: string;
}

export function PublicLayout() {
  const { theme, toggleTheme } = useTheme();
  const { user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [settings, setSettings] = useState<PublicSettings>({});
  const location = useLocation();

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    api
      .get('/admin/public-settings')
      .then((res) => setSettings(res.data.settings || {}))
      .catch(() => {});
  }, []);

  const dashboardHref =
    user?.role === 'admin' ? '/admin' : user?.role === 'trainer' ? '/trainer' : '/member';

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F6F4] dark:bg-[#111111] text-[#111111] dark:text-[#F4F4F2]">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-neutral-200 dark:border-neutral-800 bg-[#F6F6F4]/95 dark:bg-[#111111]/95 backdrop-blur">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text wordmark */}
          <Link
            to="/"
            className="font-display text-xl font-extrabold tracking-tight text-[#111111] dark:text-white whitespace-nowrap shrink-0"
          >
            FitTrack
          </Link>

          {/* Zone 2: 3 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-neutral-600 dark:text-neutral-300">
            <Link
              to="/about"
              className="hover:text-[#111111] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              About
            </Link>
            <Link
              to="/trainers"
              className="hover:text-[#111111] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Trainers
            </Link>
            <Link
              to={user ? dashboardHref : '/login'}
              className="hover:text-[#111111] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {user ? 'Dashboard' : 'Login'}
            </Link>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <Link
              to={user ? dashboardHref : '/register'}
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#C6FF00] text-[#111111] text-sm font-semibold hover:bg-[#b5eb00] transition-colors whitespace-nowrap shrink-0"
            >
              {user ? 'Open App' : 'Join Now'}
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 rounded-lg text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-800 cursor-pointer"
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="md:hidden border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] px-5 py-4 space-y-3">
            <Link to="/about" className="block py-1.5 text-sm font-medium">
              About
            </Link>
            <Link to="/trainers" className="block py-1.5 text-sm font-medium">
              Trainers
            </Link>
            <Link to={user ? dashboardHref : '/login'} className="block py-1.5 text-sm font-medium">
              {user ? 'Dashboard' : 'Login'}
            </Link>
            <div className="pt-2 flex items-center justify-between border-t border-neutral-200 dark:border-neutral-800">
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-2 text-xs font-medium text-neutral-600 dark:text-neutral-300"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                {theme === 'dark' ? 'Light theme' : 'Dark theme'}
              </button>
              <Link
                to={user ? dashboardHref : '/register'}
                className="px-4 py-2 rounded-lg bg-[#C6FF00] text-[#111111] text-xs font-semibold"
              >
                {user ? 'Open App' : 'Join Now'}
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#161616]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-12 grid grid-cols-1 md:grid-cols-4 gap-8 text-sm">
          <div className="md:col-span-2">
            <span className="font-display text-lg font-extrabold text-[#111111] dark:text-white">
              {settings.gymName || 'FitTrack Performance Club'}
            </span>
            <p className="mt-2 text-neutral-600 dark:text-neutral-400 max-w-md">
              {settings.tagline || 'Strength, conditioning, and measurable progress under one roof.'}
            </p>
            {settings.openingHours && (
              <p className="mt-3 text-xs text-neutral-500 dark:text-neutral-400">
                {settings.openingHours}
              </p>
            )}
          </div>
          <div>
            <h4 className="font-semibold text-[#111111] dark:text-white mb-3">Platform</h4>
            <ul className="space-y-2 text-neutral-600 dark:text-neutral-400">
              <li><Link to="/about" className="hover:text-[#111111] dark:hover:text-white">About Gym</Link></li>
              <li><Link to="/trainers" className="hover:text-[#111111] dark:hover:text-white">Trainer Directory</Link></li>
              <li><Link to="/login" className="hover:text-[#111111] dark:hover:text-white">Member Login</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="font-semibold text-[#111111] dark:text-white mb-3">Contact</h4>
            <p className="text-neutral-600 dark:text-neutral-400 text-xs leading-relaxed">
              {settings.address || '42 Industrial Avenue, Indiranagar, Bengaluru 560038'}
            </p>
            {settings.phone && (
              <p className="mt-2 font-mono text-xs tabular-nums text-neutral-600 dark:text-neutral-400">
                {settings.phone}
              </p>
            )}
            {settings.email && (
              <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">{settings.email}</p>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              className="mt-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {theme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}
            </button>
          </div>
        </div>
        <div className="border-t border-neutral-200 dark:border-neutral-800 py-4 text-center text-xs text-neutral-500">
          © {new Date().getFullYear()} FitTrack. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
