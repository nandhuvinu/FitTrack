import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api, extractErrorMessage } from '../../services/api';
import { Button, Card, Input, Select } from '../../components/ui/Primitives';

export function LoginPage() {
  const { login, adminExists, setupAdmin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'setup'>('login');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      toast.success(`Welcome back, ${user.name}.`);
      navigate(user.role === 'admin' ? '/admin' : user.role === 'trainer' ? '/trainer' : '/member');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetupAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const user = await setupAdmin({ name, email, password, phone });
      toast.success('Administrator account created and locked to your credentials.');
      navigate(user.role === 'admin' ? '/admin' : '/');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-5 py-16">
      <div className="mb-8">
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#111111] dark:text-white">
          {mode === 'setup' ? 'First-Run Admin Setup' : 'Sign in to FitTrack'}
        </h1>
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
          {mode === 'setup'
            ? 'Claim the single administrator account for this gym instance. Once created, this setup form locks permanently.'
            : 'Access your Admin, Trainer, or Member workspace.'}
        </p>
      </div>

      {!adminExists && (
        <div className="mb-5 flex gap-1 p-1 rounded-lg bg-neutral-200/80 dark:bg-neutral-800">
          <button
            type="button"
            onClick={() => { setMode('login'); setError(''); }}
            className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              mode === 'login' ? 'bg-white dark:bg-[#1E1E1E] text-[#111111] dark:text-white shadow-sm' : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => { setMode('setup'); setError(''); }}
            className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              mode === 'setup' ? 'bg-white dark:bg-[#1E1E1E] text-[#111111] dark:text-white shadow-sm' : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            Claim Admin Account
          </button>
        </div>
      )}

      <Card className="p-6">
        {mode === 'login' ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <Input
              label="Email address"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              label="Password"
              type="password"
              required
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
            <Button type="submit" disabled={submitting} className="w-full" size="lg">
              {submitting ? 'Signing in…' : 'Sign In'}
            </Button>
            <div className="flex items-center justify-between text-xs pt-2 text-neutral-600 dark:text-neutral-400">
              <Link to="/forgot-password" className="hover:text-[#111111] dark:hover:text-white underline underline-offset-2">
                Forgot password?
              </Link>
              <Link to="/register" className="hover:text-[#111111] dark:hover:text-white underline underline-offset-2">
                Create member account
              </Link>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSetupAdmin} className="space-y-4">
            <Input
              label="Full name"
              required
              placeholder="Gym Owner"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Input
              label="Admin email"
              type="email"
              required
              placeholder="admin@yourgym.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              label="Phone (optional)"
              type="tel"
              placeholder="+91 98000 00000"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <Input
              label="Password (min. 8 characters)"
              type="password"
              minLength={8}
              required
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Input
              label="Confirm password"
              type="password"
              minLength={8}
              required
              autoComplete="new-password"
              placeholder="Re-enter your password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
            <Button type="submit" disabled={submitting} className="w-full" size="lg">
              {submitting ? 'Creating Admin…' : 'Create Administrator Account'}
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState('');
  const [fitnessGoal, setFitnessGoal] = useState('Strength & Conditioning');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await register({ name, email, password, phone, gender, fitnessGoal });
      toast.success('Account created. Welcome to FitTrack!');
      navigate('/member');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-5 py-16">
      <div className="mb-8">
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#111111] dark:text-white">
          Join FitTrack
        </h1>
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
          Register your member profile to get your QR check-in code, follow workouts, and track training progress.
        </p>
      </div>

      <Card className="p-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input label="Full name" required value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Email address" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Select label="Gender" value={gender} onChange={(e) => setGender(e.target.value)}>
              <option value="">Prefer not to say</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </Select>
          </div>
          <Select label="Primary fitness goal" value={fitnessGoal} onChange={(e) => setFitnessGoal(e.target.value)}>
            <option>Strength & Conditioning</option>
            <option>Fat Loss</option>
            <option>Muscle Hypertrophy</option>
            <option>Endurance & Stamina</option>
            <option>Mobility & Recovery</option>
          </Select>
          <Input
            label="Password (min. 8 characters)"
            type="password"
            minLength={8}
            required
            autoComplete="new-password"
            placeholder="Enter a password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Input
            label="Confirm password"
            type="password"
            minLength={8}
            required
            autoComplete="new-password"
            placeholder="Re-enter your password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
          <Button type="submit" disabled={submitting} className="w-full" size="lg">
            {submitting ? 'Creating Account…' : 'Create Account'}
          </Button>
          <p className="text-xs text-center text-neutral-600 dark:text-neutral-400 pt-2">
            Already registered?{' '}
            <Link to="/login" className="underline underline-offset-2 hover:text-[#111111] dark:hover:text-white">
              Sign in here
            </Link>
          </p>
        </form>
      </Card>
    </div>
  );
}

export function ForgotPasswordPage() {
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [message, setMessage] = useState('');
  const [requestSent, setRequestSent] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const switchStep = (next: 'request' | 'reset') => {
    setStep(next);
    setError('');
    setMessage('');
    setRequestSent(false);
    setResetDone(false);
  };

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setRequestSent(false);
    setBusy(true);
    try {
      const { data } = await api.post('/auth/forgot-password', { email });
      setMessage(data.message);
      setRequestSent(true);
      if (data.emailStatus === 'sent') {
        setStep('reset');
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    if (!/^\d{6}$/.test(token.trim())) {
      setError('Please enter the 6-digit OTP.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const { data } = await api.post('/auth/reset-password', {
        email,
        token: token.trim(),
        newPassword,
      });
      setMessage(data.message);
      setResetDone(true);
      setToken('');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-5 py-10 sm:py-14">
      <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#111111] dark:text-white mb-2">
        Reset Password
      </h1>
      <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-6">
        Request a 6-digit OTP to your email or enter a 6-digit OTP you already received.
      </p>

      <div className="mb-4 flex gap-1 p-1 rounded-lg bg-neutral-200/80 dark:bg-neutral-800">
        <button
          type="button"
          onClick={() => switchStep('request')}
          className={`flex-1 py-2 text-xs font-medium rounded-md cursor-pointer ${
            step === 'request' ? 'bg-white dark:bg-[#1E1E1E] text-[#111111] dark:text-white' : 'text-neutral-500'
          }`}
        >
          1. Request OTP
        </button>
        <button
          type="button"
          onClick={() => switchStep('reset')}
          className={`flex-1 py-2 text-xs font-medium rounded-md cursor-pointer ${
            step === 'reset' ? 'bg-white dark:bg-[#1E1E1E] text-[#111111] dark:text-white' : 'text-neutral-500'
          }`}
        >
          2. Enter OTP
        </button>
      </div>

      <Card className="p-6">
        {step === 'request' ? (
          <form onSubmit={handleRequest} className="space-y-4">
            <Input
              label="Account email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
            {message && (
              <p className="text-xs leading-relaxed text-emerald-700 dark:text-[#C6FF00]">{message}</p>
            )}
            <Button type="submit" disabled={busy} className="w-full" size="lg">
              {busy ? 'Sending OTP…' : 'Send 6-Digit OTP'}
            </Button>
            {requestSent && (
              <Button
                type="button"
                variant="outline"
                onClick={() => switchStep('reset')}
                className="w-full"
              >
                Enter 6-Digit OTP
              </Button>
            )}
          </form>
        ) : (
          <form onSubmit={handleReset} className="space-y-4">
            <Input
              label="Account email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              label="6-digit OTP"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              placeholder="123456"
              value={token}
              onChange={(e) => setToken(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
            <Input
              label="New password"
              type="password"
              minLength={8}
              required
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <Input
              label="Confirm new password"
              type="password"
              minLength={8}
              required
              autoComplete="new-password"
              placeholder="Re-enter your new password"
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
            />
            {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
            {message && <p className="text-xs text-emerald-700 dark:text-[#C6FF00]">{message}</p>}
            {resetDone ? (
              <Link to="/login" className="block">
                <Button type="button" className="w-full" size="lg">
                  Sign In with New Password
                </Button>
              </Link>
            ) : (
              <Button type="submit" disabled={busy} className="w-full" size="lg">
                {busy ? 'Resetting…' : 'Update Password'}
              </Button>
            )}
          </form>
        )}
        <p className="text-xs text-center mt-4 text-neutral-500">
          <Link to="/login" className="underline underline-offset-2">Back to sign in</Link>
        </p>
      </Card>
    </div>
  );
}
