import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCheck,
  Info,
  Save,
  ChevronLeft,
  ChevronRight,
  Clock,
  ArrowRight,
  Palmtree,
  HardDrive,
} from 'lucide-react';
import {
  AppView,
  AttendanceLog,
  LogStatus,
  Profile,
  Semester,
  Subject,
  TimetableSlot,
} from '../../types/attendstack';
import { calculateAttendanceMetrics } from '../../lib/attendance';
import { DAY_NAMES } from '../../data/seedData';
import { ProgressRing } from '../ui/Primitives';

interface TodaysAttendanceViewProps {
  profile: Profile;
  semester: Semester;
  subjects: Subject[];
  timetableSlots: TimetableSlot[];
  attendanceLogs: AttendanceLog[];
  focusedDate?: string | null;
  onClearFocusedDate?: () => void;
  onUpdateSemester: (patch: Partial<Semester>) => void;
  onSaveDayLogs: (
    dateIso: string,
    entries: Array<{ subject_id: string; period_no: number; hours: number; status: LogStatus }>,
  ) => void;
  onNavigate: (view: AppView) => void;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function TodaysAttendanceView({
  profile,
  semester,
  subjects,
  timetableSlots,
  attendanceLogs,
  focusedDate,
  onClearFocusedDate,
  onUpdateSemester,
  onSaveDayLogs,
  onNavigate,
}: TodaysAttendanceViewProps) {
  const [selectedDate, setSelectedDate] = useState<string>(() => focusedDate || toIsoDate(new Date()));

  useEffect(() => {
    if (focusedDate) {
      setSelectedDate(focusedDate);
      onClearFocusedDate?.();
    }
  }, [focusedDate, onClearFocusedDate]);

  const selectedDateObj = useMemo(() => new Date(`${selectedDate}T00:00:00`), [selectedDate]);
  const jsDay = selectedDateObj.getDay(); // 0=Sun..6=Sat
  const dayOfWeek = jsDay === 0 ? 1 : jsDay; // preview Mon if Sunday

  const daySlots = useMemo(() => {
    const matching = timetableSlots
      .filter((s) => s.day_of_week === dayOfWeek)
      .sort((a, b) => a.period_no - b.period_no);
    if (matching.length > 0) return matching;

    return subjects.slice(0, profile.daily_hours).map((sub, idx) => ({
      id: `fallback-${dayOfWeek}-${idx + 1}`,
      semester_id: sub.semester_id,
      subject_id: sub.id,
      subject_name: sub.name,
      day_of_week: dayOfWeek,
      period_no: idx + 1,
      start_time: `${String(9 + idx).padStart(2, '0')}:00`,
      end_time: `${String(9 + idx).padStart(2, '0')}:50`,
      room: sub.room ?? '',
    }));
  }, [timetableSlots, dayOfWeek, subjects, profile.daily_hours]);

  const existingDayLogs = useMemo(
    () => attendanceLogs.filter((l) => l.date === selectedDate),
    [attendanceLogs, selectedDate],
  );

  const initialStatuses = useMemo<Record<number, LogStatus>>(() => {
    const map: Record<number, LogStatus> = {};
    daySlots.forEach((slot, idx) => {
      const saved = existingDayLogs.find((l) => l.period_no === slot.period_no);
      if (saved) {
        map[slot.period_no] = saved.status;
      } else {
        // Default demo preview pattern matching Stitch Today's Attendance
        if (idx === 2) map[slot.period_no] = 'absent';
        else if (idx === 4) map[slot.period_no] = 'od';
        else map[slot.period_no] = 'present';
      }
    });
    return map;
  }, [daySlots, existingDayLogs]);

  const [draftStatuses, setDraftStatuses] = useState<Record<number, LogStatus>>(initialStatuses);

  useEffect(() => {
    setDraftStatuses(initialStatuses);
  }, [initialStatuses]);

  const isHolidayMode =
    daySlots.length > 0 && daySlots.every((s) => draftStatuses[s.period_no] === 'holiday');

  // Merge draft into logs for live progress ring projection
  const projectedSummary = useMemo(() => {
    const otherLogs = attendanceLogs.filter((l) => l.date !== selectedDate);
    const draftLogs: Pick<AttendanceLog, 'status' | 'hours'>[] = daySlots.map((slot) => ({
      status: draftStatuses[slot.period_no] ?? 'present',
      hours: 1,
    }));

    return calculateAttendanceMetrics([...otherLogs, ...draftLogs], {
      targetPercentage: profile.target_percentage,
      odCountsAsPresent: profile.od_counts_as_present,
      fineRule: profile.fine_rule,
    });
  }, [attendanceLogs, selectedDate, daySlots, draftStatuses, profile]);

  const baseSummary = useMemo(
    () =>
      calculateAttendanceMetrics(attendanceLogs, {
        targetPercentage: profile.target_percentage,
        odCountsAsPresent: profile.od_counts_as_present,
        fineRule: profile.fine_rule,
      }),
    [attendanceLogs, profile],
  );

  const semesterRangeMetrics = useMemo(() => {
    const scoped = attendanceLogs.filter(
      (l) => l.date >= semester.start_date && l.date <= semester.end_date,
    );
    return calculateAttendanceMetrics(scoped, {
      targetPercentage: profile.target_percentage,
      odCountsAsPresent: profile.od_counts_as_present,
      fineRule: profile.fine_rule,
    });
  }, [attendanceLogs, semester.start_date, semester.end_date, profile]);

  const draftCounts = useMemo(() => {
    let p = 0;
    let a = 0;
    let od = 0;
    let h = 0;
    daySlots.forEach((s) => {
      const st = draftStatuses[s.period_no] ?? 'present';
      if (st === 'present') p += 1;
      else if (st === 'absent') a += 1;
      else if (st === 'od') od += 1;
      else h += 1;
    });
    return { p, a, od, h };
  }, [daySlots, draftStatuses]);

  const shiftDate = (delta: number) => {
    const next = new Date(selectedDateObj);
    next.setDate(next.getDate() + delta);
    setSelectedDate(toIsoDate(next));
  };

  const handleToggleHoliday = () => {
    const nextStatus: LogStatus = isHolidayMode ? 'present' : 'holiday';
    const next: Record<number, LogStatus> = {};
    daySlots.forEach((s) => {
      next[s.period_no] = nextStatus;
    });
    setDraftStatuses(next);
  };

  const handleAllPresent = () => {
    const next: Record<number, LogStatus> = {};
    daySlots.forEach((s) => {
      next[s.period_no] = 'present';
    });
    setDraftStatuses(next);
  };

  const handleSave = () => {
    onSaveDayLogs(
      selectedDate,
      daySlots.map((slot) => ({
        subject_id: slot.subject_id,
        period_no: slot.period_no,
        hours: 1,
        status: draftStatuses[slot.period_no] ?? 'present',
      })),
    );
  };

  const ringColor =
    projectedSummary.status === 'Safe'
      ? 'text-success'
      : projectedSummary.status === 'Warning'
        ? 'text-warning'
        : 'text-danger';

  const firstName = profile.full_name.split(' ')[0] || profile.full_name;
  const isToday = selectedDate === toIsoDate(new Date());
  const dateDisplay = selectedDateObj.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  const pillClass = (active: boolean, status: LogStatus) => {
    if (!active) return 'bg-surface-high text-on-surface-variant hover:text-on-surface';
    if (status === 'present') return 'bg-success text-on-success';
    if (status === 'absent') return 'bg-danger text-on-danger';
    if (status === 'od') return 'bg-primary text-on-primary';
    return 'bg-warning text-on-warning';
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-on-surface-variant">Vanakkam, {firstName}</span>
          <h1 className="font-display text-2xl font-bold text-on-surface tracking-tight">
            Today&apos;s Attendance
          </h1>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex items-center gap-1 bg-surface-card border border-outline-variant rounded-full p-1">
            <button
              type="button"
              onClick={() => shiftDate(-1)}
              aria-label="Previous day"
              className="w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-high transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-on-surface cursor-pointer">
              <Calendar className="w-3.5 h-3.5 text-primary shrink-0" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                aria-label="Select attendance date"
                className="bg-transparent text-xs font-semibold text-on-surface focus:outline-none cursor-pointer"
              />
            </label>
            <button
              type="button"
              onClick={() => shiftDate(1)}
              aria-label="Next day"
              className="w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-high transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Responsive Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Summary Column */}
        <div className="lg:col-span-5 flex flex-col gap-4 lg:sticky lg:top-8">
          {/* Live Ring Card */}
          <section className="bg-surface-card border border-outline-variant rounded-2xl p-5 flex items-center gap-5">
            <ProgressRing
              percent={projectedSummary.percent}
              size={92}
              strokeWidth={8}
              colorClass={ringColor}
              targetPct={profile.target_percentage}
            />

            <div className="flex-1 min-w-0 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 text-xs text-on-surface-variant">
                <span className="font-semibold">Sem {profile.current_semester} · Overall</span>
                <span className="tabular-nums">Target {profile.target_percentage}%</span>
              </div>

              <p className="text-sm text-on-surface">
                {daySlots.length} hours ({DAY_NAMES[dayOfWeek]}) · {profile.degree}
              </p>

              <div className="inline-flex items-center gap-1.5 self-start px-3 py-1 rounded-full bg-warning-container text-on-warning-container text-xs font-semibold">
                <Info className="w-3.5 h-3.5 shrink-0" />
                <span className="tabular-nums">
                  {baseSummary.canSkip > 0
                    ? `You can skip ${baseSummary.canSkip} classes safely`
                    : `Attend next ${baseSummary.classesNeeded} classes to recover`}
                </span>
              </div>
            </div>
          </section>

          {/* Draft Controls Card */}
          <section className="bg-surface-card border border-outline-variant rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-sm font-semibold text-on-surface">
                {isToday ? `Today · ${dateDisplay}` : dateDisplay}
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs text-on-surface-variant">
                <HardDrive className="w-3.5 h-3.5 text-primary" />
                <span>{existingDayLogs.length > 0 ? 'Saved locally' : 'Draft'}</span>
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="bg-surface-low rounded-xl py-2.5 px-1">
                <div className="font-display text-base font-bold text-success tabular-nums">{draftCounts.p}</div>
                <div className="text-[11px] text-on-surface-variant">Present</div>
              </div>
              <div className="bg-surface-low rounded-xl py-2.5 px-1">
                <div className="font-display text-base font-bold text-danger tabular-nums">{draftCounts.a}</div>
                <div className="text-[11px] text-on-surface-variant">Absent</div>
              </div>
              <div className="bg-surface-low rounded-xl py-2.5 px-1">
                <div className="font-display text-base font-bold text-primary tabular-nums">{draftCounts.od}</div>
                <div className="text-[11px] text-on-surface-variant">OD</div>
              </div>
              <div className="bg-surface-low rounded-xl py-2.5 px-1">
                <div className="font-display text-base font-bold text-warning tabular-nums">{draftCounts.h}</div>
                <div className="text-[11px] text-on-surface-variant">Holiday</div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleToggleHoliday}
                className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  isHolidayMode
                    ? 'bg-warning-container border-warning text-on-warning-container'
                    : 'bg-surface-low border-outline-variant text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <Palmtree className="w-3.5 h-3.5" />
                <span>{isHolidayMode ? 'Holiday Active' : 'Mark Holiday'}</span>
              </button>

              <span className="text-xs font-mono tabular-nums text-on-surface-variant">
                {existingDayLogs.length > 0 ? 'Logged' : 'Not saved yet'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleAllPresent}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-surface-low border border-outline-variant text-on-surface text-sm font-semibold hover:border-primary transition-colors whitespace-nowrap"
              >
                <CheckCheck className="w-4 h-4 text-success" />
                <span>All Present</span>
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:opacity-90 transition-opacity whitespace-nowrap"
              >
                <Save className="w-4 h-4" />
                <span>{existingDayLogs.length > 0 ? 'Update Today' : 'Save Today'}</span>
              </button>
            </div>
          </section>

          {/* Semester Start -> End Dates & Totals */}
          <section className="bg-surface-card border border-outline-variant rounded-2xl p-5 flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-sm font-semibold text-on-surface">
                Sem Start → End Summary
              </span>
              <button
                type="button"
                onClick={() => onNavigate('report')}
                className="text-xs font-semibold text-primary hover:underline whitespace-nowrap"
              >
                Full Day-by-Day Log →
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-on-surface-variant">Date of Sem Start</span>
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
                  className="min-h-[38px] px-2.5 rounded-xl bg-surface-low border border-outline-variant text-xs font-semibold text-on-surface tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-on-surface-variant">Date of Sem End</span>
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
                  className="min-h-[38px] px-2.5 rounded-xl bg-surface-low border border-outline-variant text-xs font-semibold text-on-surface tabular-nums"
                />
              </label>
            </div>

            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="bg-surface-low rounded-xl py-2 px-1">
                <div className="font-display text-sm font-bold text-success tabular-nums">
                  {semesterRangeMetrics.present}h
                </div>
                <div className="text-[11px] text-on-surface-variant">Present</div>
              </div>
              <div className="bg-surface-low rounded-xl py-2 px-1">
                <div className="font-display text-sm font-bold text-danger tabular-nums">
                  {semesterRangeMetrics.absent}h
                </div>
                <div className="text-[11px] text-on-surface-variant">Absent</div>
              </div>
              <div className="bg-surface-low rounded-xl py-2 px-1">
                <div className="font-display text-sm font-bold text-primary tabular-nums">
                  {semesterRangeMetrics.od}h
                </div>
                <div className="text-[11px] text-on-surface-variant">OD</div>
              </div>
              <div className="bg-surface-low rounded-xl py-2 px-1">
                <div className="font-display text-sm font-bold text-warning tabular-nums">
                  {semesterRangeMetrics.holiday}h
                </div>
                <div className="text-[11px] text-on-surface-variant">Holiday</div>
              </div>
            </div>
          </section>

          <button
            type="button"
            onClick={() => onNavigate('timetable')}
            className="bg-surface-card border border-outline-variant rounded-2xl p-4 flex items-center justify-between gap-3 hover:border-primary transition-colors text-left"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary-container text-primary flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <div className="font-display text-sm font-semibold text-on-surface">
                  Smart Timetable &amp; Alerts
                </div>
                <div className="text-xs text-on-surface-variant">
                  Edit Mon–Sat schedule or scan photo via AI OCR
                </div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-on-surface-variant shrink-0" />
          </button>
        </div>

        {/* Right 5 Hour Cards */}
        <section className="lg:col-span-7 flex flex-col gap-3" aria-label="Daily schedule">
          <div className="flex items-center justify-between px-1">
            <h2 className="font-display text-base font-semibold text-on-surface">
              {DAY_NAMES[dayOfWeek]} Classes
            </h2>
            <span className="text-xs text-on-surface-variant tabular-nums">
              {daySlots.length} periods · Tap P, A, OD, or H
            </span>
          </div>

          {daySlots.map((slot) => {
            const activeStatus = draftStatuses[slot.period_no] ?? 'present';
            const subject = subjects.find((s) => s.id === slot.subject_id);
            return (
              <article
                key={slot.id}
                className="bg-surface-card border border-outline-variant rounded-2xl px-4 sm:px-5 py-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 hover:border-outline transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span
                    className="w-1.5 h-10 rounded-full shrink-0"
                    style={{ backgroundColor: subject?.color ?? 'var(--color-primary)' }}
                    aria-hidden="true"
                  />
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <h3 className="font-display text-base font-semibold text-on-surface truncate">
                      {slot.subject_name}
                    </h3>
                    <div className="text-xs text-on-surface-variant tabular-nums flex items-center gap-1.5 flex-wrap">
                      <span>Period {slot.period_no}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {slot.start_time} – {slot.end_time}
                      </span>
                      {slot.room && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{slot.room}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div
                  className="flex items-center gap-1.5 shrink-0"
                  role="group"
                  aria-label={`${slot.subject_name} attendance status`}
                >
                  {(
                    [
                      { key: 'present', label: 'P' },
                      { key: 'absent', label: 'A' },
                      { key: 'od', label: 'OD' },
                      { key: 'holiday', label: 'H' },
                    ] as Array<{ key: LogStatus; label: string }>
                  ).map((pill) => (
                    <button
                      key={pill.key}
                      type="button"
                      onClick={() =>
                        setDraftStatuses((prev) => ({ ...prev, [slot.period_no]: pill.key }))
                      }
                      aria-pressed={activeStatus === pill.key}
                      className={`min-h-[40px] min-w-[38px] px-2.5 rounded-full text-xs font-semibold transition-colors duration-150 ${pillClass(
                        activeStatus === pill.key,
                        pill.key,
                      )}`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
              </article>
            );
          })}
        </section>
      </div>
    </div>
  );
}
