import React, { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  AlertTriangle,
  Download,
  Trophy,
  ArrowRight,
  CalendarRange,
  ArrowUpDown,
  PencilLine,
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
  onUpdateSemester: (patch: Partial<Semester>) => void;
  onOpenDate: (dateIso: string) => void;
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

type DayFilter = 'all' | 'present' | 'absent' | 'od' | 'holiday' | 'unmarked';

interface SemDayRow {
  date: string;
  label: string;
  dayName: string;
  present: number;
  absent: number;
  od: number;
  holiday: number;
  isFuture: boolean;
  dayCategory: 'present' | 'absent' | 'od' | 'holiday' | 'mixed' | 'unmarked';
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function SemesterReportView({
  profile,
  semester,
  subjects,
  attendanceLogs,
  streakDays,
  onUpdateSemester,
  onOpenDate,
  onAddExport,
  onNavigate,
  onNotify,
}: SemesterReportViewProps) {
  const todayIso = useMemo(() => toIsoDate(new Date()), []);
  const [selectedDay, setSelectedDay] = useState<HeatmapCell | null>(null);
  const [rangeStart, setRangeStart] = useState<string>(semester.start_date);
  const [rangeEnd, setRangeEnd] = useState<string>(
    semester.end_date < todayIso ? semester.end_date : todayIso,
  );
  const [dayFilter, setDayFilter] = useState<DayFilter>('all');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  useEffect(() => {
    setRangeStart(semester.start_date);
    setRangeEnd(semester.end_date);
  }, [semester.start_date, semester.end_date]);

  const scopedLogs = useMemo(
    () => attendanceLogs.filter((l) => l.date >= rangeStart && l.date <= rangeEnd),
    [attendanceLogs, rangeStart, rangeEnd],
  );

  const overall = useMemo(
    () =>
      calculateAttendanceMetrics(scopedLogs, {
        targetPercentage: profile.target_percentage,
        odCountsAsPresent: profile.od_counts_as_present,
        fineRule: profile.fine_rule,
      }),
    [scopedLogs, profile],
  );

  const breakdown = useMemo(
    () =>
      calculateSubjectBreakdown(subjects, scopedLogs, {
        targetPercentage: profile.target_percentage,
        odCountsAsPresent: profile.od_counts_as_present,
        fineRule: profile.fine_rule,
      }),
    [subjects, scopedLogs, profile],
  );

  // Build day-by-day rows from Date of Sem Start to End Date
  const semesterDays = useMemo<SemDayRow[]>(() => {
    if (!rangeStart || !rangeEnd || rangeEnd < rangeStart) return [];

    const byDate = new Map<string, AttendanceLog[]>();
    attendanceLogs.forEach((log) => {
      const list = byDate.get(log.date) ?? [];
      list.push(log);
      byDate.set(log.date, list);
    });

    const rows: SemDayRow[] = [];
    const cursor = new Date(`${rangeStart}T00:00:00`);
    const endDateObj = new Date(`${rangeEnd}T00:00:00`);
    const maxWorkingDays = profile.working_days >= 6 ? 6 : 5;
    let safety = 0;

    while (cursor <= endDateObj && safety < 260) {
      safety += 1;
      const iso = toIsoDate(cursor);
      const jsDow = cursor.getDay(); // 0=Sun..6=Sat
      const dayLogs = byDate.get(iso) ?? [];
      const isWorkingDay = jsDow >= 1 && jsDow <= maxWorkingDays;

      if (isWorkingDay || dayLogs.length > 0) {
        let present = 0;
        let absent = 0;
        let od = 0;
        let holiday = 0;

        dayLogs.forEach((l) => {
          const hrs = Number(l.hours) || 1;
          if (l.status === 'present') present += hrs;
          else if (l.status === 'absent') absent += hrs;
          else if (l.status === 'od') od += hrs;
          else if (l.status === 'holiday') holiday += hrs;
        });

        let dayCategory: SemDayRow['dayCategory'] = 'unmarked';
        if (dayLogs.length > 0) {
          if (holiday > 0 && present === 0 && absent === 0 && od === 0) dayCategory = 'holiday';
          else if (od > 0 && absent === 0 && present === 0) dayCategory = 'od';
          else if (absent > 0 && present === 0 && od === 0) dayCategory = 'absent';
          else if (present > 0 && absent === 0 && od === 0 && holiday === 0) dayCategory = 'present';
          else dayCategory = 'mixed';
        }

        rows.push({
          date: iso,
          label: cursor.toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          }),
          dayName: cursor.toLocaleDateString('en-IN', { weekday: 'short' }),
          present,
          absent,
          od,
          holiday,
          isFuture: iso > todayIso,
          dayCategory,
        });
      }

      cursor.setDate(cursor.getDate() + 1);
    }

    return rows;
  }, [attendanceLogs, rangeStart, rangeEnd, profile.working_days, todayIso]);

  const dayTotals = useMemo(() => {
    let presentDays = 0;
    let absentDays = 0;
    let odDays = 0;
    let holidayDays = 0;
    let unmarkedDays = 0;

    semesterDays.forEach((d) => {
      if (d.present > 0) presentDays += 1;
      if (d.absent > 0) absentDays += 1;
      if (d.od > 0) odDays += 1;
      if (d.holiday > 0) holidayDays += 1;
      if (d.dayCategory === 'unmarked' && !d.isFuture) unmarkedDays += 1;
    });

    return { presentDays, absentDays, odDays, holidayDays, unmarkedDays };
  }, [semesterDays]);

  const visibleDays = useMemo(() => {
    const filtered = semesterDays.filter((d) => {
      if (dayFilter === 'all') return true;
      if (dayFilter === 'present') return d.present > 0;
      if (dayFilter === 'absent') return d.absent > 0;
      if (dayFilter === 'od') return d.od > 0;
      if (dayFilter === 'holiday') return d.holiday > 0;
      return d.dayCategory === 'unmarked';
    });
    return sortOrder === 'desc' ? filtered.slice().reverse() : filtered;
  }, [semesterDays, dayFilter, sortOrder]);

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
      const iso = toIsoDate(dt);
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
    const activeSemester: Semester = {
      ...semester,
      start_date: rangeStart,
      end_date: rangeEnd,
    };
    const { fileName, sizeLabel } = exportSemesterReportPdf(
      profile,
      activeSemester,
      subjects,
      attendanceLogs,
    );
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
      calculateAttendanceMetrics(scopedLogs, {
        targetPercentage: profile.target_percentage,
        odCountsAsPresent: false,
        fineRule: profile.fine_rule,
      }),
    [scopedLogs, profile],
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <header className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-on-surface-variant">
            {profile.university} · {profile.degree} · {semester.name}
          </span>
          <h1 className="font-display text-2xl font-bold text-on-surface tracking-tight">
            Semester Report
          </h1>
        </div>
        <div className="text-xs font-medium text-on-surface-variant tabular-nums">
          Sem Span: {semester.start_date} → {semester.end_date}
        </div>
      </header>

      {/* Date of Sem Start -> End Selector + Status Totals (Present, Absent, OD, Holiday) */}
      <section
        className="bg-surface-card border border-outline-variant rounded-2xl p-5 flex flex-col gap-4"
        aria-label="Semester Start to End Summary"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CalendarRange className="w-5 h-5 text-primary shrink-0" />
            <div>
              <h2 className="font-display text-base font-semibold text-on-surface">
                Sem Start to End Attendance Breakdown
              </h2>
              <p className="text-xs text-on-surface-variant">
                Counts Present, Absent, OD, and Holiday from Sem Start Date to End Date
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRangeStart(semester.start_date);
                setRangeEnd(todayIso >= semester.start_date ? todayIso : semester.end_date);
              }}
              className="min-h-[36px] px-3 rounded-xl bg-surface-low border border-outline-variant text-xs font-semibold text-on-surface hover:border-primary transition-colors"
            >
              Sem Start → Today
            </button>
            <button
              type="button"
              onClick={() => {
                setRangeStart(semester.start_date);
                setRangeEnd(semester.end_date);
              }}
              className="min-h-[36px] px-3 rounded-xl bg-surface-low border border-outline-variant text-xs font-semibold text-on-surface hover:border-primary transition-colors"
            >
              Full Semester
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-on-surface-variant">
              Date of Sem Start
            </span>
            <input
              type="date"
              value={rangeStart}
              onChange={(e) => {
                const val = e.target.value;
                if (!val) return;
                setRangeStart(val);
                const nextEnd = rangeEnd < val ? val : rangeEnd;
                if (nextEnd !== rangeEnd) setRangeEnd(nextEnd);
                onUpdateSemester({
                  start_date: val,
                  end_date: semester.end_date < val ? val : semester.end_date,
                });
              }}
              className="min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-variant text-sm font-semibold text-on-surface tabular-nums focus:outline-none focus:border-primary"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-on-surface-variant">
              To Date (Sem End / Cutoff)
            </span>
            <input
              type="date"
              min={rangeStart}
              value={rangeEnd}
              onChange={(e) => {
                const val = e.target.value;
                if (!val) return;
                const safeEnd = val < rangeStart ? rangeStart : val;
                setRangeEnd(safeEnd);
                onUpdateSemester({ end_date: safeEnd });
              }}
              className="min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-variant text-sm font-semibold text-on-surface tabular-nums focus:outline-none focus:border-primary"
            />
          </label>
        </div>

        {/* 4 Status Totals: Present, Absent, OD, Holiday */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-surface-low border border-outline-variant rounded-xl p-3.5 flex flex-col gap-1">
            <span className="text-xs font-medium text-on-surface-variant">Present</span>
            <div className="font-display text-xl font-bold text-success tabular-nums">
              {overall.present} hrs
            </div>
            <span className="text-[11px] text-on-surface-variant tabular-nums">
              Across {dayTotals.presentDays} days
            </span>
          </div>
          <div className="bg-surface-low border border-outline-variant rounded-xl p-3.5 flex flex-col gap-1">
            <span className="text-xs font-medium text-on-surface-variant">Absent</span>
            <div className="font-display text-xl font-bold text-danger tabular-nums">
              {overall.absent} hrs
            </div>
            <span className="text-[11px] text-on-surface-variant tabular-nums">
              Across {dayTotals.absentDays} days
            </span>
          </div>
          <div className="bg-surface-low border border-outline-variant rounded-xl p-3.5 flex flex-col gap-1">
            <span className="text-xs font-medium text-on-surface-variant">OD (On Duty)</span>
            <div className="font-display text-xl font-bold text-primary tabular-nums">
              {overall.od} hrs
            </div>
            <span className="text-[11px] text-on-surface-variant tabular-nums">
              Across {dayTotals.odDays} days
            </span>
          </div>
          <div className="bg-surface-low border border-outline-variant rounded-xl p-3.5 flex flex-col gap-1">
            <span className="text-xs font-medium text-on-surface-variant">Holiday</span>
            <div className="font-display text-xl font-bold text-warning tabular-nums">
              {overall.holiday} hrs
            </div>
            <span className="text-[11px] text-on-surface-variant tabular-nums">
              Across {dayTotals.holidayDays} days
            </span>
          </div>
        </div>
      </section>

      {/* Eligibility Card */}
      <section className={`bg-surface-card border rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 ${statusBorder}`}>
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-on-surface-variant">Exam status ({rangeStart} → {rangeEnd})</span>
          <h2 className="font-display text-lg font-bold text-on-surface">
            {semester.name} Exam Eligibility: {overall.examEligibility}
          </h2>
          <p className="text-xs text-on-surface-variant tabular-nums">
            {overall.percent.toFixed(1)}% effective (Present {overall.present}h + OD {overall.od}h) · Direct {directMetrics.percent.toFixed(1)}%
            {overall.projectedFine > 0 ? ` · Est. Condonation Fine: ₹${overall.projectedFine.toLocaleString('en-IN')}` : ''}
          </p>
        </div>

        <span className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 ${statusChip}`}>
          {isEligible ? <BadgeCheck className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          <span>{overall.examEligibility}</span>
        </span>
      </section>

      {/* Day-by-Day Register from Sem Start Date to End */}
      <section className="bg-surface-card border border-outline-variant rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-outline-variant flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-on-surface">
              Day-by-Day Register ({rangeStart} → {rangeEnd})
            </h2>
            <p className="text-xs text-on-surface-variant tabular-nums">
              {semesterDays.length} college days · {dayTotals.unmarkedDays} past days unmarked
            </p>
          </div>

          <button
            type="button"
            onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-surface-low border border-outline-variant text-xs font-semibold text-on-surface hover:border-primary"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-primary" />
            <span>{sortOrder === 'asc' ? 'Sem Start First' : 'Latest First'}</span>
          </button>
        </div>

        {/* Interactive Status Filter Bar */}
        <div className="px-5 py-3 border-b border-outline-variant bg-surface-low flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'all', label: `All (${semesterDays.length})` },
              { id: 'present', label: `Present (${dayTotals.presentDays})` },
              { id: 'absent', label: `Absent (${dayTotals.absentDays})` },
              { id: 'od', label: `OD (${dayTotals.odDays})` },
              { id: 'holiday', label: `Holiday (${dayTotals.holidayDays})` },
              { id: 'unmarked', label: 'Unmarked' },
            ] as Array<{ id: DayFilter; label: string }>
          ).map((tab) => {
            const active = dayFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDayFilter(tab.id)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-card border border-outline-variant text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="max-h-[380px] overflow-y-auto overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-surface-low z-10 border-b border-outline-variant text-xs font-semibold text-on-surface-variant">
              <tr>
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-3 text-right">Present</th>
                <th className="py-2.5 px-3 text-right">Absent</th>
                <th className="py-2.5 px-3 text-right">OD</th>
                <th className="py-2.5 px-3 text-right">Holiday</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {visibleDays.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 px-4 text-center text-sm text-on-surface-variant">
                    No college days match this filter between {rangeStart} and {rangeEnd}.
                  </td>
                </tr>
              ) : (
                visibleDays.map((row) => (
                  <tr key={row.date} className="hover:bg-surface-low/60 transition-colors">
                    <td className="py-3 px-4">
                      <div className="text-sm font-medium text-on-surface tabular-nums">
                        {row.dayName}, {row.label}
                      </div>
                      <div className="text-[11px] font-mono text-on-surface-variant tabular-nums">
                        {row.date}
                        {row.isFuture ? ' · Upcoming' : row.dayCategory === 'unmarked' ? ' · Not marked' : ''}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs font-semibold tabular-nums text-success">
                      {row.present}h
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs font-semibold tabular-nums text-danger">
                      {row.absent}h
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs font-semibold tabular-nums text-primary">
                      {row.od}h
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs font-semibold tabular-nums text-warning">
                      {row.holiday}h
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenDate(row.date)}
                        className="min-h-[34px] inline-flex items-center gap-1 px-2.5 rounded-lg bg-surface-low border border-outline-variant text-xs font-semibold text-on-surface hover:border-primary"
                      >
                        <PencilLine className="w-3 h-3 text-primary" />
                        <span>Edit</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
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
                  title={`${cell.dayName} ${cell.label}: ${cell.presentCount}P, ${cell.absentCount}A, ${cell.odCount}OD, ${cell.holidayCount}H`}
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
                <span className="w-2.5 h-2.5 rounded-sm bg-success" aria-hidden="true" /> Present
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
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-outline" aria-hidden="true" /> Holiday
              </span>
            </div>

            {selectedDay && (
              <span className="text-xs font-medium text-on-surface tabular-nums">
                {selectedDay.dayName}, {selectedDay.label}: {selectedDay.presentCount}P · {selectedDay.absentCount}A · {selectedDay.odCount}OD · {selectedDay.holidayCount}H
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
