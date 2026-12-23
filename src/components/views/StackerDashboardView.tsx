import React, { useMemo } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Sparkles,
  Trophy,
  ArrowRight,
} from 'lucide-react';
import { AppView, AttendanceLog, Profile, Subject } from '../../types/attendstack';
import { calculateAttendanceMetrics, calculateSubjectBreakdown } from '../../lib/attendance';
import { ProgressRing, StandingTag } from '../ui/Primitives';

interface StackerDashboardViewProps {
  profile: Profile;
  subjects: Subject[];
  attendanceLogs: AttendanceLog[];
  streakDays: number;
  onNavigate: (view: AppView) => void;
}

export function StackerDashboardView({
  profile,
  subjects,
  attendanceLogs,
  streakDays,
  onNavigate,
}: StackerDashboardViewProps) {
  const overall = useMemo(
    () =>
      calculateAttendanceMetrics(attendanceLogs, {
        targetPercentage: profile.target_percentage,
        odCountsAsPresent: profile.od_counts_as_present,
        fineRule: profile.fine_rule,
      }),
    [attendanceLogs, profile],
  );

  const subjectBreakdown = useMemo(
    () =>
      calculateSubjectBreakdown(subjects, attendanceLogs, {
        targetPercentage: profile.target_percentage,
        odCountsAsPresent: profile.od_counts_as_present,
        fineRule: profile.fine_rule,
      }),
    [subjects, attendanceLogs, profile],
  );

  const oneDayProjected = useMemo(
    () =>
      calculateAttendanceMetrics(attendanceLogs, {
        targetPercentage: profile.target_percentage,
        odCountsAsPresent: profile.od_counts_as_present,
        fineRule: profile.fine_rule,
        simulateAttendExtra: profile.daily_hours,
      }),
    [attendanceLogs, profile],
  );

  const shortfall = Math.max(0, profile.target_percentage - overall.percent);
  const ringColor =
    overall.status === 'Safe'
      ? 'text-success'
      : overall.status === 'Warning'
        ? 'text-primary'
        : 'text-danger';

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <header className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-on-surface-variant">
            {profile.college} · {profile.degree}
          </span>
          <h1 className="font-display text-2xl font-bold text-on-surface tracking-tight">
            Stacker Dashboard
          </h1>
        </div>
        <span className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-surface-card border border-outline-variant text-xs font-semibold text-primary whitespace-nowrap">
          Sem {profile.current_semester}
        </span>
      </header>

      {/* Top Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Overall Ring Card */}
        <section className="lg:col-span-6 bg-surface-card border border-outline-variant rounded-2xl p-6 flex items-center gap-6">
          <ProgressRing
            percent={overall.percent}
            size={120}
            strokeWidth={10}
            colorClass={ringColor}
            targetPct={profile.target_percentage}
            sublabel={`Goal ${profile.target_percentage}%`}
          />

          <div className="flex-1 min-w-0 flex flex-col gap-2">
            <span className="text-xs font-semibold text-primary">Overall standing</span>
            <p className="text-sm text-on-surface leading-relaxed">
              {shortfall > 0
                ? `${shortfall.toFixed(1)}% short of the ${profile.target_percentage}% ${profile.university} requirement.`
                : `You are ${(overall.percent - profile.target_percentage).toFixed(1)}% above the ${profile.target_percentage}% requirement.`}
            </p>
            <div className="flex items-center gap-2 text-xs font-semibold text-success tabular-nums">
              <span className="w-2 h-2 rounded-full bg-success" aria-hidden="true" />
              <span>{profile.target_percentage}% target marker</span>
            </div>
          </div>
        </section>

        {/* Fine Risk + Bunk Calculator */}
        <div className="lg:col-span-6 flex flex-col gap-4">
          {overall.status !== 'Safe' ? (
            <section
              className={`rounded-2xl border p-5 flex items-start gap-3.5 ${
                overall.status === 'Danger'
                  ? 'bg-danger-container border-danger text-on-danger-container'
                  : 'bg-warning-container border-warning text-on-warning-container'
              }`}
            >
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="flex flex-col gap-1">
                <h2 className="font-display text-base font-semibold tabular-nums">
                  Below {profile.target_percentage}% — Est. Fine: ₹{overall.projectedFine.toLocaleString('en-IN')} · {overall.examEligibility}
                </h2>
                <p className="text-xs opacity-90 leading-relaxed">
                  Condonation fine (₹{profile.fine_rule.fine.toLocaleString('en-IN')}) applies if semester closes below {profile.fine_rule.below}%. Attend upcoming classes to stay eligible.
                </p>
              </div>
            </section>
          ) : (
            <section className="bg-success-container border border-success rounded-2xl p-5 flex items-start gap-3.5 text-on-success-container">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="flex flex-col gap-1">
                <h2 className="font-display text-base font-semibold">
                  Exam Safe — Zero Fine Risk ({overall.examEligibility})
                </h2>
                <p className="text-xs opacity-90 leading-relaxed">
                  You meet the {profile.target_percentage}% threshold with zero condonation fine risk.
                </p>
              </div>
            </section>
          )}

          <section className="bg-surface-card border border-outline-variant rounded-2xl p-5 flex items-center justify-between gap-4 flex-1">
            <div className="flex flex-col gap-1 min-w-0">
              <span className="text-xs font-semibold text-primary">Bunk calculator</span>
              <h2 className="font-display text-base font-semibold text-on-surface tabular-nums">
                {overall.classesNeeded > 0
                  ? `Attend next ${overall.classesNeeded} classes continuously to reach ${profile.target_percentage}%`
                  : `You can safely skip ${overall.canSkip} classes`}
              </h2>
              <p className="text-xs text-on-surface-variant tabular-nums">
                {overall.classesNeeded > 0
                  ? `1 full day of ${profile.daily_hours}/${profile.daily_hours} Present brings you to ${oneDayProjected.percent.toFixed(1)}%.`
                  : `Skipping ${overall.canSkip} hours keeps you above ${profile.target_percentage}%.`}
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-primary-container text-primary flex items-center justify-center shrink-0">
              <Calculator className="w-5 h-5" aria-hidden="true" />
            </div>
          </section>
        </div>
      </div>

      {/* Totals Summary */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-stretch" aria-label="Attendance totals">
        <div className="bg-surface-card border border-outline-variant rounded-2xl p-4 flex flex-col items-center gap-1">
          <span className="font-display text-2xl font-bold text-success tabular-nums">{overall.present}</span>
          <span className="text-xs font-medium text-on-surface-variant">Present</span>
        </div>
        <div className="bg-surface-card border border-outline-variant rounded-2xl p-4 flex flex-col items-center gap-1">
          <span className="font-display text-2xl font-bold text-danger tabular-nums">{overall.absent}</span>
          <span className="text-xs font-medium text-on-surface-variant">Absent</span>
        </div>
        <div className="bg-surface-card border border-outline-variant rounded-2xl p-4 flex flex-col items-center gap-1">
          <span className="font-display text-2xl font-bold text-primary tabular-nums">{overall.od}</span>
          <span className="text-xs font-medium text-on-surface-variant">OD</span>
        </div>
        <div className="bg-surface-card border border-outline-variant rounded-2xl p-4 flex flex-col items-center gap-1">
          <span className="font-display text-2xl font-bold text-on-surface tabular-nums">{overall.conducted}</span>
          <span className="text-xs font-medium text-on-surface-variant">Conducted Hrs</span>
        </div>
      </section>

      {/* Bottom Grid: Subject Breakdown + Feature Shortcuts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-7 bg-surface-card border border-outline-variant rounded-2xl p-6 flex flex-col gap-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-on-surface">
              Subject Breakdown
            </h2>
            <span className="text-xs font-medium text-on-surface-variant tabular-nums">
              {profile.target_percentage}% Rule
            </span>
          </div>

          <div className="flex flex-col gap-4">
            {subjectBreakdown.map((item) => {
              const barColor =
                item.status === 'Safe'
                  ? 'bg-success'
                  : item.status === 'Warning'
                    ? 'bg-warning'
                    : 'bg-danger';

              return (
                <div key={item.subject.id} className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-sm font-medium text-on-surface truncate block">
                        {item.subject.name}
                      </span>
                      <span className="text-xs text-on-surface-variant tabular-nums">
                        {item.effectivePresent}/{item.conducted} hrs ·{' '}
                        {item.classesNeeded > 0 ? `Need ${item.classesNeeded}` : `Skip ${item.canSkip}`}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-display text-sm font-semibold text-on-surface tabular-nums">
                        {item.percent.toFixed(1)}%
                      </span>
                      <StandingTag standing={item.status} />
                    </div>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-surface-high overflow-hidden relative">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                      style={{ width: `${Math.min(100, item.percent)}%` }}
                    />
                    <div
                      aria-hidden="true"
                      className="absolute top-0 bottom-0 w-0.5 bg-on-surface/50"
                      style={{ left: `${profile.target_percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <div className="lg:col-span-5 flex flex-col gap-4">
          <button
            type="button"
            onClick={() => onNavigate('advisor')}
            className="bg-primary-container border border-primary rounded-2xl p-5 flex items-center justify-between gap-4 text-left hover:opacity-95 transition-opacity"
          >
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-primary text-on-primary flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-base font-semibold text-on-primary-container">
                  AI Advisor &amp; Simulator
                </div>
                <p className="text-xs text-on-primary-container/90 mt-1">
                  Test bunk and recovery sliders, get Tanglish AI advice, and export calendar plans.
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-primary shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('achievements')}
            className="bg-surface-card border border-outline-variant rounded-2xl p-5 flex items-center justify-between gap-4 text-left hover:border-warning transition-colors"
          >
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-warning-container text-warning flex items-center justify-center shrink-0">
                <Trophy className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-base font-semibold text-on-surface tabular-nums">
                  {streakDays}-Day Attendance Streak
                </div>
                <p className="text-xs text-on-surface-variant mt-1">
                  Track badges, weekly hours chart, and shareable PNG progress cards.
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-on-surface-variant shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
}
