import React, { useEffect, useState } from 'react';
import { X, Dumbbell, Eye, EyeOff } from 'lucide-react';

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] ${className}`}
    >
      {children}
    </div>
  );
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}) {
  const variants: Record<string, string> = {
    primary:
      'bg-[#C6FF00] text-[#111111] hover:bg-[#b5eb00] font-semibold focus-visible:ring-2 focus-visible:ring-[#111111] dark:focus-visible:ring-[#C6FF00]',
    secondary:
      'bg-[#111111] text-white hover:bg-[#2a2a2a] dark:bg-white dark:text-[#111111] dark:hover:bg-neutral-200 font-medium',
    outline:
      'border border-neutral-300 dark:border-neutral-700 text-[#111111] dark:text-[#F4F4F2] hover:bg-neutral-100 dark:hover:bg-neutral-800 font-medium',
    danger:
      'bg-red-600 text-white hover:bg-red-700 font-medium',
    ghost:
      'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-[#111111] dark:hover:text-white font-medium',
  };
  const sizes: Record<string, string> = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-6 py-3 text-sm',
  };
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Input({
  label,
  error,
  className = '',
  id,
  type,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  error?: string;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === 'password';
  const inputType = isPassword && showPassword ? 'text' : type;
  const inputId = id || (label ? `input-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : undefined);
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={inputId} className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          id={inputId}
          type={inputType}
          {...props}
          className={`w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#141414] px-3 py-2 text-sm text-[#111111] dark:text-[#F4F4F2] placeholder:text-neutral-400 focus:border-[#111111] dark:focus:border-[#C6FF00] focus:outline-none transition-colors ${
            isPassword ? 'pr-10' : ''
          } ${className}`}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-500 hover:text-[#111111] dark:text-neutral-400 dark:hover:text-white transition-colors cursor-pointer"
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        )}
      </div>
      {error && <span className="text-xs text-red-600 dark:text-red-400">{error}</span>}
    </div>
  );
}

export function Select({
  label,
  children,
  className = '',
  id,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & {
  label?: string;
}) {
  const selectId = id || (label ? `select-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : undefined);
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={selectId} className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
          {label}
        </label>
      )}
      <select
        id={selectId}
        {...props}
        className={`w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#141414] px-3 py-2 text-sm text-[#111111] dark:text-[#F4F4F2] focus:border-[#111111] dark:focus:border-[#C6FF00] focus:outline-none transition-colors ${className}`}
      >
        {children}
      </select>
    </div>
  );
}

export function Textarea({
  label,
  className = '',
  id,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string;
}) {
  const areaId = id || (label ? `textarea-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : undefined);
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={areaId} className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
          {label}
        </label>
      )}
      <textarea
        id={areaId}
        {...props}
        className={`w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#141414] px-3 py-2 text-sm text-[#111111] dark:text-[#F4F4F2] placeholder:text-neutral-400 focus:border-[#111111] dark:focus:border-[#C6FF00] focus:outline-none transition-colors ${className}`}
      />
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1E1E1E] shadow-2xl`}
      >
        <div className="flex items-center justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 px-6 py-4">
          <h3 className="text-base font-semibold text-[#111111] dark:text-white">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-md text-neutral-500 hover:text-[#111111] dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-neutral-200 dark:border-neutral-800">
      <div className="min-w-0">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111111] dark:text-white">
          {title}
        </h1>
        {description && (
          <p className="mt-1.5 text-sm text-neutral-600 dark:text-neutral-400 max-w-2xl">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2.5 shrink-0 flex-wrap">{actions}</div>}
    </div>
  );
}

export function StatTile({
  label,
  value,
  subtext,
}: {
  label: string;
  value: string | number;
  subtext?: string;
}) {
  return (
    <Card className="p-5 flex flex-col justify-between">
      <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">{label}</span>
      <span className="mt-2 font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-[#111111] dark:text-white">
        {value}
      </span>
      {subtext && (
        <span className="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400">{subtext}</span>
      )}
    </Card>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 px-6 py-12 text-center">
      <h3 className="text-base font-semibold text-[#111111] dark:text-white">{title}</h3>
      <p className="mt-1.5 text-sm text-neutral-500 dark:text-neutral-400 max-w-md mx-auto">
        {description}
      </p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function LoadingRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3 animate-pulse">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-12 rounded-lg bg-neutral-200/70 dark:bg-neutral-800/70"
        />
      ))}
    </div>
  );
}

// Plain unboxed text status label (zero-pill discipline)
export function StatusText({ status }: { status: string }) {
  const s = (status || '').toLowerCase();
  const color =
    s === 'active' || s === 'verified' || s === 'confirmed' || s === 'completed' || s === 'sent'
      ? 'text-emerald-700 dark:text-[#C6FF00]'
      : s === 'pending' || s === 'created'
        ? 'text-amber-700 dark:text-amber-400'
        : s === 'expired' || s === 'cancelled' || s === 'failed' || s === 'inactive'
          ? 'text-red-700 dark:text-red-400'
          : 'text-neutral-600 dark:text-neutral-400';
  const label = s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ') : '—';
  return <span className={`text-xs font-semibold whitespace-nowrap ${color}`}>{label}</span>;
}

export function SafeImage({
  src,
  alt,
  className = '',
}: {
  src?: string | null;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);
  if (!src || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-neutral-900 text-neutral-500 ${className}`}
        aria-label={alt}
      >
        <Dumbbell className="w-7 h-7 opacity-60" />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
