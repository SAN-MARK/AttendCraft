import React, { useMemo, useRef, useState } from 'react';
import {
  Sun,
  Moon,
  Smartphone,
  Download,
  Upload,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Cloud,
  LogIn,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  AppView,
  AttendStackStoreState,
  Profile,
  Semester,
  ThemeMode,
  UserPreferences,
} from '../../types/attendstack';
import { calculateAttendanceMetrics } from '../../lib/attendance';
import { triggerFileDownload } from '../../lib/exports';
import { useTheme } from '../../context/ThemeContext';
import { ProgressRing, PWAInstallButton, ToggleSwitch } from '../ui/Primitives';

interface SettingsViewProps {
  state: AttendStackStoreState;
  authUser: User | null;
  cloudSyncing: boolean;
  onGoogleSignIn: () => void;
  onSignOut: () => void;
  onSyncNow: () => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onUpdateProfile: (patch: Partial<Profile>) => void;
  onUpdateSemester: (patch: Partial<Semester>) => void;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onLoadDemoData: () => void;
  onImportState: (next: AttendStackStoreState) => void;
  onResetSemester: () => void;
  onNavigate: (view: AppView) => void;
  onNotify: (text: string, tone?: 'success' | 'warning' | 'info') => void;
}

export function SettingsView({
  state,
  authUser,
  cloudSyncing,
  onGoogleSignIn,
  onSignOut,
  onSyncNow,
  onChangeTheme,
  onUpdateProfile,
  onUpdateSemester,
  onUpdatePreferences,
  onLoadDemoData,
  onImportState,
  onResetSemester,
  onNavigate,
  onNotify,
}: SettingsViewProps) {
  const { profile, semester, preferences, attendanceLogs } = state;
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  const overall = useMemo(
    () =>
      calculateAttendanceMetrics(attendanceLogs, {
        targetPercentage: profile.target_percentage,
        odCountsAsPresent: profile.od_counts_as_present,
        fineRule: profile.fine_rule,
      }),
    [attendanceLogs, profile],
  );

  const handleSelectTheme = (mode: ThemeMode) => {
    setTheme(mode);
    onChangeTheme(mode);
  };

  const handleExportBackup = () => {
    const json = JSON.stringify(state, null, 2);
    const fileName = `AttendStack_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    triggerFileDownload(fileName, json, 'application/json;charset=utf-8');
    onNotify(`Backup exported as ${fileName}`, 'success');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as AttendStackStoreState;
      if (!parsed.profile || !Array.isArray(parsed.subjects)) {
        onNotify('Invalid backup file format.', 'warning');
        return;
      }
      onImportState(parsed);
      onNotify('Backup restored successfully!', 'success');
    } catch {
      onNotify('Could not read backup JSON file.', 'warning');
    }
  };

  const themeOptions: Array<{
    id: ThemeMode;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'light', label: 'Light Theme', icon: Sun },
    { id: 'dark', label: 'Dark Theme', icon: Moon },
    { id: 'system', label: 'System Default', icon: Smartphone },
  ];

  return (
    <div className="flex flex-col gap-6">
      <input
        ref={importRef}
        type="file"
        accept="application/json"
        onChange={handleImportFile}
        className="hidden"
      />

      {/* Header */}
      <header className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-on-surface-variant">Preferences &amp; Storage</span>
          <h1 className="font-display text-2xl font-bold text-on-surface tracking-tight">
            Settings &amp; Appearance
          </h1>
        </div>
        <span className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-surface-card border border-outline-variant text-xs font-semibold text-primary whitespace-nowrap">
          {semester.name} · {profile.degree}
        </span>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column */}
        <div className="lg:col-span-6 flex flex-col gap-5">
          {/* Appearance */}
          <section className="flex flex-col gap-3" aria-label="Appearance">
            <h2 className="font-display text-base font-semibold text-on-surface">Appearance</h2>
            <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label="Theme mode">
              {themeOptions.map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => handleSelectTheme(opt.id)}
                    className={`min-h-[82px] rounded-2xl border p-3 flex flex-col items-center justify-center gap-2 transition-colors ${
                      active
                        ? 'bg-primary-container border-primary text-primary'
                        : 'bg-surface-card border-outline-variant text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <Icon className="w-5 h-5" aria-hidden="true" />
                    <span className="text-xs font-semibold text-center leading-tight">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Live Preview Card */}
            <div className="bg-surface-card border border-outline-variant rounded-2xl p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <ProgressRing
                  percent={overall.percent}
                  size={56}
                  strokeWidth={5}
                  colorClass="text-primary"
                  label={`${Math.round(overall.percent)}%`}
                />
                <div className="flex flex-col gap-0.5">
                  <span className="font-display text-sm font-semibold text-on-surface">
                    Live Preview
                  </span>
                  <span className="text-xs text-on-surface-variant">
                    {theme === 'system'
                      ? `System (${resolvedTheme === 'dark' ? 'Dark' : 'Light'}) active`
                      : theme === 'light'
                        ? 'Light Theme active'
                        : 'Dark Theme active'}
                  </span>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full bg-primary text-on-primary text-xs font-semibold">
                Active
              </span>
            </div>
          </section>

          {/* Notifications */}
          <section className="flex flex-col gap-3" aria-label="Notifications">
            <h2 className="font-display text-base font-semibold text-on-surface">Notifications</h2>
            <div className="bg-surface-card border border-outline-variant rounded-2xl divide-y divide-outline-variant px-5">
              <div className="py-4 flex items-center justify-between gap-4">
                <span className="text-sm text-on-surface">Low attendance alert</span>
                <ToggleSwitch
                  checked={preferences.notify_low_attendance}
                  onChange={(next) => onUpdatePreferences({ notify_low_attendance: next })}
                  ariaLabel="Low attendance alert"
                />
              </div>
              <div className="py-4 flex items-center justify-between gap-4">
                <span className="text-sm text-on-surface">Class reminder 10 mins before</span>
                <ToggleSwitch
                  checked={preferences.notify_class_reminder}
                  onChange={(next) => onUpdatePreferences({ notify_class_reminder: next })}
                  ariaLabel="Class reminder 10 mins before"
                />
              </div>
              <div className="py-4 flex items-center justify-between gap-4">
                <span className="text-sm text-on-surface">OD deadline reminder</span>
                <ToggleSwitch
                  checked={preferences.notify_od_deadline}
                  onChange={(next) => onUpdatePreferences({ notify_od_deadline: next })}
                  ariaLabel="OD deadline reminder"
                />
              </div>
            </div>
          </section>

          {/* Google Login & Firebase Cloud Storage */}
          <section className="flex flex-col gap-3" aria-label="Google Account and Firebase Storage">
            <h2 className="font-display text-base font-semibold text-on-surface">
              Google Login &amp; Firebase Cloud
            </h2>
            <div className="bg-surface-card border border-outline-variant rounded-2xl p-5 flex flex-col gap-4">
              {authUser ? (
                <>
                  <div className="flex items-center gap-3">
                    {authUser.photoURL ? (
                      <img
                        src={authUser.photoURL}
                        alt={authUser.displayName || 'Google profile'}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-full object-cover border border-primary shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-primary-container text-primary flex items-center justify-center shrink-0">
                        <Cloud className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-on-surface truncate">
                        {authUser.displayName || 'Google User'}
                      </div>
                      <div className="text-xs text-on-surface-variant truncate">
                        {authUser.email}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={cloudSyncing}
                      onClick={onSyncNow}
                      className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-primary-container text-primary text-xs font-semibold hover:opacity-90 disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${cloudSyncing ? 'animate-spin' : ''}`} />
                      <span>{cloudSyncing ? 'Syncing...' : 'Sync Now'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-surface-low border border-outline-variant text-xs font-semibold text-danger hover:border-danger"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="text-xs text-on-surface-variant leading-relaxed">
                    Sign in with Google to save your attendance logs, semester dates, and shareable Timetable URLs to Firebase Firestore.
                  </div>
                  <button
                    type="button"
                    onClick={onGoogleSignIn}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:opacity-90"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Sign in with Google</span>
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Right Column */}
        <div className="lg:col-span-6 flex flex-col gap-5">
          {/* Academic Rules */}
          <section className="flex flex-col gap-3" aria-label="Academic Rules">
            <h2 className="font-display text-base font-semibold text-on-surface">Academic Rules</h2>
            <div className="bg-surface-card border border-outline-variant rounded-2xl p-5 flex flex-col gap-5">
              {/* Semester Dates */}
              <div className="grid grid-cols-2 gap-3 pb-4 border-b border-outline-variant">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-on-surface-variant">Date of Sem Start</span>
                  <input
                    type="date"
                    value={semester.start_date}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) return;
                      onUpdateSemester({
                        start_date: val,
                        end_date: semester.end_date < val ? val : semester.end_date,
                      });
                    }}
                    className="min-h-[40px] px-3 rounded-xl bg-surface-high border border-outline-variant font-display text-xs sm:text-sm font-semibold text-on-surface tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-on-surface-variant">Date of Sem End</span>
                  <input
                    type="date"
                    min={semester.start_date}
                    value={semester.end_date}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) return;
                      onUpdateSemester({
                        end_date: val < semester.start_date ? semester.start_date : val,
                      });
                    }}
                    className="min-h-[40px] px-3 rounded-xl bg-surface-high border border-outline-variant font-display text-xs sm:text-sm font-semibold text-on-surface tabular-nums"
                  />
                </label>
              </div>

              {/* Daily Hours Stepper */}
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-on-surface">Daily class hours</div>
                  <div className="text-xs text-on-surface-variant">Hours per college day</div>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    aria-label="Decrease daily hours"
                    onClick={() =>
                      onUpdateProfile({ daily_hours: Math.max(1, profile.daily_hours - 1) })
                    }
                    className="w-9 h-9 rounded-xl bg-surface-high border border-outline-variant text-on-surface font-semibold hover:border-primary"
                  >
                    −
                  </button>
                  <span className="w-6 text-center font-display text-base font-bold text-primary tabular-nums">
                    {profile.daily_hours}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase daily hours"
                    onClick={() =>
                      onUpdateProfile({ daily_hours: Math.min(8, profile.daily_hours + 1) })
                    }
                    className="w-9 h-9 rounded-xl bg-surface-high border border-outline-variant text-on-surface font-semibold hover:border-primary"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Target Attendance Slider */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-on-surface">Required attendance</span>
                  <span className="font-display text-base font-bold text-primary tabular-nums">
                    {profile.target_percentage}%
                  </span>
                </div>
                <input
                  type="range"
                  min={65}
                  max={90}
                  value={profile.target_percentage}
                  onChange={(e) =>
                    onUpdateProfile({ target_percentage: Number(e.target.value) })
                  }
                  className="w-full attend-slider cursor-pointer"
                />
              </div>

              {/* Fine Rule */}
              <div className="grid grid-cols-2 gap-3 pt-4 border-t border-outline-variant">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-on-surface-variant">Fine Amount (₹)</span>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={profile.fine_rule.fine}
                    onChange={(e) =>
                      onUpdateProfile({
                        fine_rule: {
                          ...profile.fine_rule,
                          fine: Math.max(0, Number(e.target.value)),
                        },
                      })
                    }
                    className="min-h-[38px] px-3 rounded-xl bg-surface-high border border-outline-variant font-display text-sm font-semibold text-warning tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-on-surface-variant">Fine Below (%)</span>
                  <input
                    type="number"
                    min={50}
                    max={80}
                    value={profile.fine_rule.below}
                    onChange={(e) =>
                      onUpdateProfile({
                        fine_rule: {
                          ...profile.fine_rule,
                          below: Math.min(80, Math.max(50, Number(e.target.value))),
                        },
                      })
                    }
                    className="min-h-[38px] px-3 rounded-xl bg-surface-high border border-outline-variant font-display text-sm font-semibold text-on-surface tabular-nums"
                  />
                </label>
              </div>

              {/* OD Counts as Present */}
              <div className="flex items-center justify-between gap-4 pt-4 border-t border-outline-variant">
                <span className="text-sm font-semibold text-on-surface">OD counts as Present</span>
                <ToggleSwitch
                  checked={profile.od_counts_as_present}
                  onChange={(next) => onUpdateProfile({ od_counts_as_present: next })}
                  ariaLabel="OD counts as Present"
                />
              </div>
            </div>
          </section>

          {/* Account & Data */}
          <section className="flex flex-col gap-3" aria-label="Account and Data">
            <h2 className="font-display text-base font-semibold text-on-surface">Data &amp; Actions</h2>
            <div className="bg-surface-card border border-outline-variant rounded-2xl divide-y divide-outline-variant overflow-hidden">
              <button
                type="button"
                onClick={onLoadDemoData}
                className="w-full px-5 py-4 flex items-center justify-between text-sm font-medium text-on-surface hover:bg-surface-high transition-colors"
              >
                <span>Load Demo Data (Sem 4 BCA)</span>
                <Sparkles className="w-4 h-4 text-primary" />
              </button>
              <button
                type="button"
                onClick={handleExportBackup}
                className="w-full px-5 py-4 flex items-center justify-between text-sm font-medium text-on-surface hover:bg-surface-high transition-colors"
              >
                <span>Export backup (JSON)</span>
                <Download className="w-4 h-4 text-primary" />
              </button>
              <button
                type="button"
                onClick={() => importRef.current?.click()}
                className="w-full px-5 py-4 flex items-center justify-between text-sm font-medium text-on-surface hover:bg-surface-high transition-colors"
              >
                <span>Restore backup (JSON)</span>
                <Upload className="w-4 h-4 text-success" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('setup')}
                className="w-full px-5 py-4 flex items-center justify-between text-sm font-medium text-on-surface hover:bg-surface-high transition-colors"
              >
                <span>Open Setup Wizard &amp; Subjects</span>
                <SlidersHorizontal className="w-4 h-4 text-on-surface-variant" />
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                className="w-full px-5 py-4 flex items-center justify-between text-sm font-medium text-danger hover:bg-surface-high transition-colors"
              >
                <span>Reset semester</span>
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            <PWAInstallButton />
          </section>
        </div>
      </div>

      {/* Confirm Reset Modal */}
      {confirmResetOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-surface-card border border-outline-variant rounded-2xl p-6 flex flex-col gap-4 shadow-2xl">
            <h2 className="font-display text-lg font-bold text-on-surface">Reset semester logs?</h2>
            <p className="text-sm text-on-surface-variant">
              This clears attendance logs, OD requests, and badges for a fresh {semester.name} start while keeping your subjects. You can restore Sem 4 sample data anytime via &ldquo;Load Demo Data&rdquo;.
            </p>
            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="px-4 py-2 rounded-xl bg-surface-low border border-outline-variant text-sm font-semibold text-on-surface"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetSemester();
                  setConfirmResetOpen(false);
                }}
                className="px-4 py-2 rounded-xl bg-danger text-on-danger text-sm font-semibold hover:opacity-90"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
