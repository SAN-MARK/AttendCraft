import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, AlertTriangle, Info, X, Download, WifiOff, Share } from 'lucide-react';
import { StandingStatus } from '../../lib/attendance';
import { useOnlineStatus, usePWAInstall } from '../../hooks/usePWAInstall';

interface ProgressRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  colorClass?: string;
  targetPct?: number;
  label?: string;
  sublabel?: string;
}

export function ProgressRing({
  percent,
  size = 112,
  strokeWidth = 9,
  colorClass = 'text-primary',
  targetPct,
  label,
  sublabel,
}: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const targetAngle = targetPct !== undefined ? (targetPct / 100) * 360 - 90 : null;
  const targetRad = targetAngle !== null ? (targetAngle * Math.PI) / 180 : null;
  const cx = size / 2;
  const cy = size / 2;
  const tickInner = targetRad !== null ? radius - strokeWidth / 2 - 2 : 0;
  const tickOuter = targetRad !== null ? radius + strokeWidth / 2 + 2 : 0;

  return (
    <div
      className="relative shrink-0 inline-flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg className="w-full h-full" viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-surface-high"
        />
        <motion.circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={false}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          transform={`rotate(-90 ${cx} ${cy})`}
          className={colorClass}
        />
        {targetRad !== null && (
          <line
            x1={cx + Math.cos(targetRad) * tickInner}
            y1={cy + Math.sin(targetRad) * tickInner}
            x2={cx + Math.cos(targetRad) * tickOuter}
            y2={cy + Math.sin(targetRad) * tickOuter}
            stroke="currentColor"
            strokeWidth={2.5}
            strokeLinecap="round"
            className="text-success"
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <span
          className={`font-display font-bold tabular-nums leading-none ${
            size >= 96 ? 'text-xl' : size >= 72 ? 'text-base' : 'text-xs'
          } text-on-surface`}
        >
          {label ?? `${clamped.toFixed(1)}%`}
        </span>
        {sublabel && (
          <span className="mt-1 text-[11px] font-medium text-on-surface-variant tabular-nums">
            {sublabel}
          </span>
        )}
      </div>
    </div>
  );
}

interface StandingTagProps {
  standing: StandingStatus;
  label?: string;
}

export function StandingTag({ standing, label }: StandingTagProps) {
  const styles: Record<StandingStatus, string> = {
    Safe: 'bg-success-container text-on-success-container',
    Warning: 'bg-warning-container text-on-warning-container',
    Danger: 'bg-danger-container text-on-danger-container',
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 ${styles[standing]}`}
    >
      {label ?? standing}
    </span>
  );
}

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
}

export function ToggleSwitch({ checked, onChange, ariaLabel }: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors duration-150 ${
        checked ? 'bg-primary' : 'bg-surface-high border border-outline-variant'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full transition-transform duration-150 ${
          checked ? 'translate-x-5 bg-on-primary' : 'translate-x-0 bg-on-surface-variant'
        }`}
      />
    </button>
  );
}

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'success' | 'warning' | 'info';
}

export function ToastBanner({
  toast,
  onDismiss,
}: {
  toast: ToastMessage | null;
  onDismiss: () => void;
}) {
  const tone = toast?.tone ?? 'success';
  const Icon = tone === 'warning' ? AlertTriangle : tone === 'info' ? Info : CheckCircle2;
  const color =
    tone === 'warning'
      ? 'bg-warning-container text-on-warning-container border-warning'
      : tone === 'info'
        ? 'bg-primary-container text-on-primary-container border-primary'
        : 'bg-success-container text-on-success-container border-success';

  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          key={toast.id}
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          transition={{ duration: 0.18 }}
          role="status"
          aria-live="polite"
          className={`fixed top-4 right-4 left-4 lg:left-auto z-50 lg:max-w-sm flex items-center gap-3 px-4 py-3 rounded-2xl border shadow-lg ${color}`}
        >
          <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="text-sm font-medium flex-1">{toast.text}</span>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="p-1 rounded-md opacity-80 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function SkeletonCard({ rows = 3 }: { rows?: number }) {
  return (
    <div className="bg-surface-card border border-outline-variant rounded-2xl p-5 flex flex-col gap-3 animate-pulse">
      <div className="h-4 w-1/3 rounded-md bg-surface-high" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-3 w-full rounded-md bg-surface-high" />
      ))}
    </div>
  );
}

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-primary text-on-primary font-semibold transition-opacity hover:opacity-90 whitespace-nowrap ${
          compact ? 'px-3 py-1.5 text-xs' : 'w-full min-h-[44px] px-4 py-2.5 text-sm'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-xl bg-surface-card border border-outline-variant text-on-surface font-semibold hover:border-primary transition-colors whitespace-nowrap ${
            compact ? 'px-3 py-1.5 text-xs' : 'w-full min-h-[44px] px-4 py-2.5 text-sm'
          }`}
        >
          <Share className="w-4 h-4 text-primary shrink-0" />
          <span>Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl bg-surface-card border border-outline-variant p-6 shadow-2xl flex flex-col gap-4">
              <h3 className="font-display text-lg font-bold text-on-surface">Install AttendStack</h3>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                1. Tap the <strong>Share</strong> icon in your Safari toolbar.
                <br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="min-h-[42px] rounded-xl bg-primary text-on-primary text-sm font-semibold"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-4 left-4 z-40 inline-flex items-center gap-2 rounded-xl bg-warning-container border border-warning px-3 py-2 text-xs font-semibold text-on-warning-container shadow-lg">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline Mode — Saved locally</span>
    </div>
  );
}
