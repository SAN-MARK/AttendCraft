import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  AlertTriangle,
  Download,
  Trophy,
  ArrowRight,
} from 'lucide-react';
import {
  AppView,
  AttendanceLog,
  ExportRecord,
  Profile,
  Semester,
  Subject,
} from '../../types/attendstack';
import { calculateAttendanceMetrics, calculateSubjectBreakdown } from '../../lib/attendance';
import { exportSemesterReportPdf, formatShortDate } from '../../lib/exports';
import { StandingTag } from '../ui/Primitives';

interface SemesterReportViewProps {
  profile: Profile;
  semester: Semester;
  subjects: Subject[];
  attendanceLogs: AttendanceLog[];
  streakDays: number;
  onAddExport: (record: ExportRecord) => void;
  onNavigate: (view: AppView) => void;
  onNotify: (text: string, tone?: 'success' | 'warning' | 'info') => void;
}

interface HeatmapCell {
  date: string;
  label: string;
  dayName: string;
  status: 'full' | 'partial' | 'absent' | 'od' | 'holiday' | 'empty';
  presentCount: number;
  odCount: number;
  absentCount: number;
  holidayCount: number;
}

export function SemesterReportView({
  profile,
  semester,
  subjects,
  attendanceLogs,
  streakDays,
  onAddExport,
  onNavigate,
  onNotify,
}: SemesterReportViewProps) {
  const [selectedDay, setSelectedDay] = useState<HeatmapCell | null>(null);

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

  // Build 14x5 (70 working days) GitHub-style heatmap dynamically from attendanceLogs
  const heatmap = useMemo<HeatmapCell[]>(() => {
    const byDate = new Map<string, AttendanceLog[]>();
    attendanceLogs.forEach((log) => {
      const list = byDate.get(log.date) ?? [];
      list.push(log);
      byDate.set(log.date, list);
    });

    const workingDates: Date[] = [];
    const cursor = new Date();
    cursor.setHours(0, 0, 0, 0);
    while (workingDates.length < 70) {
      const dow = cursor.getDay();
      if (dow >= 1 && dow <= 5) {
        workingDates.unshift(new Date(cursor));
      }
      cursor.setDate(cursor.getDate() - 1);
    }

    return workingDates.map((dt) => {
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const d = String(dt.getDate()).padStart(2, '0');
      const iso = `${y}-${m}-${d}`;
      const dayLogs = byDate.get(iso) ?? [];

      let presentCount = 0;
      let odCount = 0;
      let absentCount = 0;
      let holidayCount = 0;

      dayLogs.forEach((l) => {
        if (l.status === 'present') presentCount += l.hours;
        else if (l.status === 'od') odCount += l.hours;
        else if (l.status === 'absent') absentCount += l.hours;
        else if (l.status === 'holiday') holidayCount += l.hours;
      });

      let status: HeatmapCell['status'] = 'empty';
      if (dayLogs.length > 0) {
        if (holidayCount === dayLogs.length) status = 'holiday';
        else if (absentCount === 0 && odCount > 0) status = 'od';
        else if (absentCount === 0) status = 'full';
        else if (presentCount + odCount === 0) status = 'absent';
        else status = 'partial';
      }

      return {
        date: iso,
        label: dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
        dayName: dt.toLocaleDateString('en-IN', { weekday: 'short' }),
        status,
        presentCount,
        odCount,
        absentCount,
        holidayCount,
      };
    });
  }, [attendanceLogs]);

  const handleDownloadPdf = () => {
    const { fileName, sizeLabel } = exportSemesterReportPdf(profile, semester, subjects, attendanceLogs);
    onAddExport({
      id: `exp-${Date.now()}`,
      fileName,
      format: 'pdf',
      dateLabel: formatShortDate(),
      sizeLabel,
      category: 'Report',
    });
    onNotify(`Downloaded ${fileName}.`, 'success');
  };

  const cellColor = (status: HeatmapCell['status']) => {
    if (status === 'full') return 'bg-success';
    if (status === 'partial') return 'bg-warning';
    if (status === 'absent') return 'bg-danger';
    if (status === 'od') return 'bg-primary';
    if (status === 'holiday') return 'bg-outline';
    return 'bg-surface-high';
  };

  const isEligible = overall.examEligibility === 'ELIGIBLE';
  const statusBorder = isEligible
    ? 'border-success'
    : overall.status === 'Warning'
      ? 'border-warning'
      : 'border-danger';

  const statusChip = isEligible
    ? 'bg-success-container text-on-success-container'
    : overall.status === 'Warning'
      ? 'bg-warning-container text-on-warning-container'
      : 'bg-danger-container text-on-danger-container';

  const directMetrics = useMemo(
    () =>
      calculateAttendanceMetrics(attendanceLogs, {
        targetPercentage: profile.target_percentage,
        odCountsAsPresent: false,
        fineRule: profile.fine_rule,
      }),
    [attendanceLogs, profile],
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <header className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-on-surface-variant">
            {profile.university} · {profile.degree}
          </span>
          <h1 className="font-display text-2xl font-bold text-on-surface tracking-tight">
            Semester Report
          </h1>
        </div>
        <span className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-surface-card border border-outline-variant text-xs font-semibold text-primary whitespace-nowrap">
          {semester.name}
        </span>
      </header>

      {/* Eligibility Card */}
      <section className={`bg-surface-card border rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 ${statusBorder}`}>
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-on-surface-variant">Exam status</span>
          <h2 className="font-display text-lg font-bold text-on-surface">
            {semester.name} Exam Eligibility: {overall.examEligibility}
          </h2>
          <p className="text-xs text-on-surface-variant tabular-nums">
            {overall.percent.toFixed(1)}% effective (includes {overall.od} OD hours) · Direct {directMetrics.percent.toFixed(1)}%
            {overall.projectedFine > 0 ? ` · Est. Condonation Fine: ₹${overall.projectedFine.toLocaleString('en-IN')}` : ''}
          </p>
        </div>

        <span className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 ${statusChip}`}>
          {isEligible ? <BadgeCheck className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          <span>{overall.examEligibility}</span>
        </span>
      </section>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Monthly Heatmap */}
        <section className="lg:col-span-6 bg-surface-card border border-outline-variant rounded-2xl p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-on-surface">
              Attendance Heatmap
            </h2>
            <span className="text-xs text-on-surface-variant">Past 14 Weeks (Mon–Fri)</span>
          </div>

          <div
            className="grid gap-1.5"
            style={{ gridTemplateColumns: 'repeat(14, minmax(0, 1fr))' }}
            aria-label="Attendance consistency heatmap"
          >
            {heatmap.map((cell) => {
              const active = selectedDay?.date === cell.date;
              return (
                <button
                  key={cell.date}
                  type="button"
                  onClick={() => setSelectedDay(cell)}
                  title={`${cell.dayName} ${cell.label}: ${cell.presentCount}P, ${cell.odCount}OD, ${cell.absentCount}A`}
                  aria-label={`${cell.dayName} ${cell.label}: ${cell.status}`}
                  className={`aspect-square rounded-md transition-transform hover:scale-110 ${cellColor(cell.status)} ${
                    active ? 'ring-2 ring-on-surface ring-offset-2 ring-offset-surface-card' : ''
                  }`}
                />
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3 text-xs text-on-surface-variant">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-success" aria-hidden="true" /> Full P
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-warning" aria-hidden="true" /> Partial
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-danger" aria-hidden="true" /> Absent
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-primary" aria-hidden="true" /> OD
              </span>
            </div>

            {selectedDay && (
              <span className="text-xs font-medium text-on-surface tabular-nums">
                {selectedDay.dayName}, {selectedDay.label}: {selectedDay.presentCount}P · {selectedDay.odCount}OD · {selectedDay.absentCount}A
                {selectedDay.holidayCount > 0 ? ` · Holiday` : ''}
              </span>
            )}
          </div>
        </section>

        {/* Subject Summary Table */}
        <section className="lg:col-span-6 bg-surface-card border border-outline-variant rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-outline-variant flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-on-surface">
              Subject Summary
            </h2>
            <span className="text-xs text-on-surface-variant tabular-nums">
              {overall.conducted} Conducted Hrs
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-outline-variant bg-surface-low text-xs font-semibold text-on-surface-variant">
                  <th className="py-2.5 px-4">Subject</th>
                  <th className="py-2.5 px-3 text-right">Conducted</th>
                  <th className="py-2.5 px-3 text-right">%</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right">Fine Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {breakdown.map((s) => (
                  <tr key={s.subject.id}>
                    <td className="py-3 px-4">
                      <div className="text-sm text-on-surface font-medium">{s.subject.name}</div>
                      <div className="text-[11px] font-mono text-on-surface-variant">{s.subject.code}</div>
                    </td>
                    <td className="py-3 px-3 text-xs text-on-surface-variant text-right tabular-nums">
                      {s.effectivePresent}/{s.conducted}
                    </td>
                    <td className="py-3 px-3 font-display text-sm font-semibold text-right tabular-nums text-on-surface">
                      {s.percent.toFixed(1)}%
                    </td>
                    <td className="py-3 px-3">
                      <StandingTag standing={s.status} />
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold text-right tabular-nums">
                      {s.projectedFine > 0 ? (
                        <span className="text-danger">₹{s.projectedFine.toLocaleString('en-IN')}</span>
                      ) : (
                        <span className="text-success">Nil</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Actions & Achievements Link */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        <button
          type="button"
          onClick={handleDownloadPdf}
          className="lg:col-span-7 min-h-[52px] inline-flex items-center justify-center gap-2.5 px-6 rounded-2xl bg-primary text-on-primary font-display text-sm sm:text-base font-semibold hover:opacity-90 transition-opacity"
        >
          <Download className="w-5 h-5" />
          <span>Download Semester Attendance PDF</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('achievements')}
          className="lg:col-span-5 min-h-[52px] px-5 rounded-2xl bg-surface-card border border-outline-variant flex items-center justify-between gap-3 hover:border-warning transition-colors"
        >
          <div className="flex items-center gap-3">
            <Trophy className="w-5 h-5 text-warning shrink-0" />
            <span className="font-display text-sm font-semibold text-on-surface tabular-nums">
              Streaks &amp; Badges ({streakDays}d streak)
            </span>
          </div>
          <ArrowRight className="w-4 h-4 text-on-surface-variant shrink-0" />
        </button>
      </div>

      <p className="text-center text-xs text-on-surface-variant">
        {profile.college} · {profile.daily_hours} hrs/day · {profile.target_percentage}% eligibility rule
      </p>
    </div>
  );
}
