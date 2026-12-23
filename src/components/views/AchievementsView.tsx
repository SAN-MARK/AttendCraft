import React, { useMemo, useRef, useState } from 'react';
import {
  Flame,
  Shield,
  PiggyBank,
  Zap,
  Award,
  Sunrise,
  Share2,
  Copy,
  Layers,
  Loader2,
} from 'lucide-react';
import { AttendanceLog, Profile, Semester, Subject } from '../../types/attendstack';
import { calculateAttendanceMetrics, calculateSubjectBreakdown } from '../../lib/attendance';
import { exportProgressCardPng } from '../../lib/exports';
import { DAY_NAMES } from '../../data/seedData';

interface AchievementsViewProps {
  profile: Profile;
  semester: Semester;
  subjects: Subject[];
  attendanceLogs: AttendanceLog[];
  streakDays: number;
  bestStreak: number;
  earlyBirdLogged: boolean;
  onNotify: (text: string, tone?: 'success' | 'warning' | 'info') => void;
}

export function AchievementsView({
  profile,
  semester,
  subjects,
  attendanceLogs,
  streakDays,
  bestStreak,
  earlyBirdLogged,
  onNotify,
}: AchievementsViewProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [exportingPng, setExportingPng] = useState(false);

  const overall = useMemo(
    () =>
      calculateAttendanceMetrics(attendanceLogs, {
        targetPercentage: profile.target_percentage,
        odCountsAsPresent: profile.od_counts_as_present,
        fineRule: profile.fine_rule,
      }),
    [attendanceLogs, profile],
  );

  const breakdown = useMemo(
    () =>
      calculateSubjectBreakdown(subjects, attendanceLogs, {
        targetPercentage: profile.target_percentage,
        odCountsAsPresent: profile.od_counts_as_present,
        fineRule: profile.fine_rule,
      }),
    [subjects, attendanceLogs, profile],
  );

  const badges = useMemo(() => {
    const isTargetMet = overall.conducted > 0 && overall.percent >= profile.target_percentage;
    const allSubjectsSafe =
      breakdown.length > 0 &&
      breakdown.every((b) => b.conducted === 0 || b.percent >= profile.target_percentage);
    const zeroFine = isTargetMet && allSubjectsSafe;
    const nearTarget = overall.percent >= profile.fine_rule.below;

    return [
      {
        id: 'warrior_75',
        title: `${profile.target_percentage}% Warrior`,
        status: isTargetMet ? 'unlocked' : 'in_progress',
        label: isTargetMet ? 'Unlocked' : 'In Progress',
        detail: `Reach ${profile.target_percentage}% overall attendance`,
        icon: Shield,
      },
      {
        id: 'zero_fine_club',
        title: 'Zero Fine Club',
        status: zeroFine ? 'unlocked' : nearTarget ? 'in_progress' : 'locked',
        label: zeroFine ? 'Unlocked' : nearTarget ? 'In Progress' : 'Locked',
        detail: `All subjects >= ${profile.target_percentage}% (₹0 fine)`,
        icon: PiggyBank,
      },
      {
        id: 'streak_10',
        title: '10-Day Streak',
        status: bestStreak >= 10 ? 'unlocked' : 'in_progress',
        label: bestStreak >= 10 ? 'Unlocked' : `${bestStreak}/10 days`,
        detail: '10 consecutive logged college days',
        icon: Zap,
      },
      {
        id: 'od_master',
        title: 'OD Master',
        status: overall.od >= 10 ? 'unlocked' : overall.od > 0 ? 'in_progress' : 'locked',
        label: overall.od >= 10 ? 'Unlocked' : `${overall.od}/10 hrs`,
        detail: 'Track & document On-Duty hours',
        icon: Award,
      },
      {
        id: 'early_bird',
        title: 'Early Bird',
        status: earlyBirdLogged || overall.present >= 50 ? 'unlocked' : 'in_progress',
        label: earlyBirdLogged || overall.present >= 50 ? 'Unlocked' : 'In Progress',
        detail: 'Log attendance before 9:00 AM',
        icon: Sunrise,
      },
      {
        id: 'topper_90',
        title: '90% Topper',
        status: overall.conducted > 0 && overall.percent >= 90 ? 'unlocked' : 'locked',
        label: overall.conducted > 0 && overall.percent >= 90 ? 'Unlocked' : 'Locked',
        detail: 'Achieve 90%+ overall attendance',
        icon: Flame,
      },
    ];
  }, [overall, breakdown, profile, bestStreak, earlyBirdLogged]);

  const unlockedCount = badges.filter((b) => b.status === 'unlocked').length;
  const shortfall = Math.max(0, profile.target_percentage - overall.percent);

  // Weekly hours chart computed from the last 6 logged working days
  const weeklyBars = useMemo(() => {
    const byDate = new Map<string, AttendanceLog[]>();
    attendanceLogs.forEach((l) => {
      if (l.status === 'holiday') return;
      const arr = byDate.get(l.date) ?? [];
      arr.push(l);
      byDate.set(l.date, arr);
    });

    const recentDates = Array.from(byDate.keys()).sort().slice(-6);
    if (recentDates.length === 0) {
      return [1, 2, 3, 4, 5, 6].map((dow) => ({
        day: DAY_NAMES[dow].slice(0, 1),
        attended: 0,
        total: profile.daily_hours,
        tone: 'bg-surface-high',
        label: `${DAY_NAMES[dow]}: No logs yet`,
      }));
    }

    return recentDates.map((iso) => {
      const dayLogs = byDate.get(iso) ?? [];
      const dt = new Date(`${iso}T00:00:00`);
      const dayLabel = dt.toLocaleDateString('en-IN', { weekday: 'short' });
      let attended = 0;
      let total = 0;
      dayLogs.forEach((l) => {
        total += l.hours;
        if (l.status === 'present' || (profile.od_counts_as_present && l.status === 'od')) {
          attended += l.hours;
        }
      });
      const ratio = total > 0 ? attended / total : 0;
      const tone =
        ratio >= 0.8 ? 'bg-success' : ratio >= 0.5 ? 'bg-warning' : 'bg-danger';
      return {
        day: dayLabel.slice(0, 1),
        attended,
        total: Math.max(1, total),
        tone,
        label: `${dayLabel} (${iso}): ${attended}/${total} hrs attended`,
      };
    });
  }, [attendanceLogs, profile.daily_hours, profile.od_counts_as_present]);

  const handleExportPng = async () => {
    if (!cardRef.current) return;
    setExportingPng(true);
    try {
      await exportProgressCardPng(
        cardRef.current,
        `AttendStack_${profile.degree}_${semester.name.replace(/\s+/g, '')}_Progress.png`,
      );
      onNotify('Progress card PNG downloaded!', 'success');
    } catch {
      onNotify('Could not export PNG card. Try copying summary instead.', 'warning');
    } finally {
      setExportingPng(false);
    }
  };

  const handleCopySummary = async () => {
    const text = `AttendStack (${profile.degree} · ${semester.name}): ${overall.percent.toFixed(1)}% attendance | ${streakDays}-day streak | ${unlockedCount}/${badges.length} badges unlocked.`;
    try {
      await navigator.clipboard.writeText(text);
      onNotify('Progress summary copied!', 'success');
    } catch {
      onNotify('Unable to copy automatically.', 'info');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <header className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-on-surface-variant">{semester.name} Milestones</span>
          <h1 className="font-display text-2xl font-bold text-on-surface tracking-tight">
            Streaks &amp; Badges
          </h1>
        </div>
        <span className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-surface-card border border-outline-variant text-xs font-semibold text-primary tabular-nums whitespace-nowrap">
          {unlockedCount} / {badges.length} Badges
        </span>
      </header>

      {/* Top Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Streak Banner */}
        <section className="lg:col-span-5 bg-warning-container border border-warning rounded-2xl p-6 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-warning text-on-warning flex items-center justify-center shrink-0">
            <Flame className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1">
            <h2 className="font-display text-lg font-bold text-on-warning-container tabular-nums">
              {streakDays}-Day Attendance Streak
            </h2>
            <p className="text-xs text-on-warning-container/90">
              {streakDays >= bestStreak && streakDays > 0
                ? 'Personal best this semester!'
                : `Best streak: ${bestStreak} days`}
            </p>
          </div>
        </section>

        {/* Goal Progress Bar */}
        <section className="lg:col-span-7 bg-surface-card border border-outline-variant rounded-2xl p-6 flex flex-col justify-center gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-on-surface tabular-nums">
              Semester Target {profile.target_percentage}%
            </span>
            <span className="font-display text-sm font-bold text-primary tabular-nums">
              Current {overall.percent.toFixed(1)}%
            </span>
          </div>
          <div className="w-full h-3 rounded-full bg-surface-high overflow-hidden relative">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300"
              style={{ width: `${Math.min(100, overall.percent)}%` }}
            />
          </div>
          <span className="text-xs text-on-surface-variant tabular-nums">
            {shortfall > 0
              ? `${shortfall.toFixed(1)}% away from unlocking ${profile.target_percentage}% Exam Safe`
              : `${profile.target_percentage}% Exam Safe target achieved!`}
          </span>
        </section>
      </div>

      {/* Bottom Grid: 3x2 Badges + Weekly Bar Chart & Share Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="lg:col-span-7 flex flex-col gap-3" aria-label="Achievement badges">
          <h2 className="font-display text-base font-semibold text-on-surface">Badges (3×2)</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 items-stretch">
            {badges.map((badge) => {
              const Icon = badge.icon;
              const borderClass =
                badge.status === 'unlocked'
                  ? 'border-primary bg-surface-card'
                  : badge.status === 'in_progress'
                    ? 'border-warning bg-surface-card'
                    : 'border-outline-variant bg-surface-low';
              const iconClass =
                badge.status === 'unlocked'
                  ? 'text-primary'
                  : badge.status === 'in_progress'
                    ? 'text-warning'
                    : 'text-on-surface-variant';
              const statusTextClass =
                badge.status === 'unlocked'
                  ? 'text-success'
                  : badge.status === 'in_progress'
                    ? 'text-warning'
                    : 'text-on-surface-variant';

              return (
                <div
                  key={badge.id}
                  className={`h-full border rounded-2xl p-4 flex flex-col items-center justify-center text-center gap-1.5 ${borderClass}`}
                >
                  <Icon className={`w-6 h-6 ${iconClass}`} aria-hidden="true" />
                  <span className="text-xs font-semibold text-on-surface">{badge.title}</span>
                  <span className={`text-[11px] font-semibold ${statusTextClass}`}>{badge.label}</span>
                  <span className="text-[11px] text-on-surface-variant leading-tight">{badge.detail}</span>
                </div>
              );
            })}
          </div>
        </section>

        <div className="lg:col-span-5 flex flex-col gap-4">
          <section className="bg-surface-card border border-outline-variant rounded-2xl p-6 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-on-surface">Recent Daily Hours</h2>
              <span className="text-xs text-on-surface-variant">Attended vs Scheduled</span>
            </div>
            <div className="grid grid-cols-6 gap-3 items-end h-32 pt-2">
              {weeklyBars.map((bar, idx) => (
                <div
                  key={`${bar.day}-${idx}`}
                  className="flex flex-col items-center gap-2 h-full justify-end"
                  title={bar.label}
                >
                  <div className="w-5 h-full flex items-end bg-surface-high rounded-md overflow-hidden">
                    <div
                      className={`w-full rounded-md ${bar.tone} transition-all duration-300`}
                      style={{
                        height: `${Math.max(8, Math.round((bar.attended / bar.total) * 100))}%`,
                      }}
                    />
                  </div>
                  <span className="text-xs font-semibold text-on-surface-variant">{bar.day}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Shareable Progress Card (exported to PNG via html-to-image) */}
          <section className="flex flex-col gap-3">
            <div
              ref={cardRef}
              className="rounded-2xl border border-primary/50 bg-[#0A0E17] text-white p-5 flex flex-col gap-3 shadow-lg"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-[#003344] border border-[#00E5FF] flex items-center justify-center text-[#00E5FF]">
                    <Layers className="w-4 h-4" />
                  </div>
                  <span className="font-display text-sm font-bold tracking-tight">AttendStack</span>
                </div>
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#131A26] border border-[#1F2A3C] text-[#00E5FF]">
                  {profile.degree} · {semester.name}
                </span>
              </div>

              <div>
                <div className="text-xs text-[#9CA3AF] truncate">{profile.full_name} · {profile.college}</div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-display text-3xl font-bold text-[#00E5FF] tabular-nums">
                    {overall.percent.toFixed(1)}%
                  </span>
                  <span className="text-xs text-[#9CA3AF] tabular-nums">
                    ({overall.effectivePresent}/{overall.conducted} hrs)
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#1F2A3C] text-xs">
                <span className="text-[#F59E0B] font-semibold tabular-nums">🔥 {streakDays}-Day Streak</span>
                <span className="text-[#10B981] font-semibold tabular-nums">
                  {unlockedCount}/{badges.length} Badges
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={exportingPng}
                onClick={handleExportPng}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:opacity-90 disabled:opacity-60"
              >
                {exportingPng ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
                <span>Share PNG Card</span>
              </button>
              <button
                type="button"
                onClick={handleCopySummary}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-surface-card border border-outline-variant text-on-surface text-xs font-semibold hover:border-primary"
              >
                <Copy className="w-4 h-4" />
                <span>Copy Summary</span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
