import { AttendanceLog, FineRule, Subject } from '../types/attendstack';

export type StandingStatus = 'Safe' | 'Warning' | 'Danger';

export interface AttendanceSummary {
  present: number;
  absent: number;
  od: number;
  holiday: number;
  effectivePresent: number;
  conducted: number;
  percent: number;
  status: StandingStatus;
  classesNeeded: number;
  canSkip: number;
  projectedFine: number;
  examEligibility: 'ELIGIBLE' | 'AT RISK';
}

export interface SubjectAttendanceSummary extends AttendanceSummary {
  subject: Subject;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function calculateAttendanceMetrics(
  logs: Pick<AttendanceLog, 'status' | 'hours'>[],
  options: {
    targetPercentage?: number;
    odCountsAsPresent?: boolean;
    fineRule?: FineRule;
    simulateSkipExtra?: number;
    simulateAttendExtra?: number;
  } = {},
): AttendanceSummary {
  const targetPct = options.targetPercentage ?? 75;
  const odCountsAsPresent = options.odCountsAsPresent ?? true;
  const fineRule: FineRule = options.fineRule ?? { below: 65, fine: 3000 };
  const skipExtra = Math.max(0, options.simulateSkipExtra ?? 0);
  const attendExtra = Math.max(0, options.simulateAttendExtra ?? 0);

  let present = 0;
  let absent = 0;
  let od = 0;
  let holiday = 0;

  for (const log of logs) {
    const hrs = Number(log.hours) || 1;
    if (log.status === 'present') present += hrs;
    else if (log.status === 'absent') absent += hrs;
    else if (log.status === 'od') od += hrs;
    else if (log.status === 'holiday') holiday += hrs;
  }

  const baseEffectivePresent = present + (odCountsAsPresent ? od : 0);
  const baseConducted = present + absent + od;

  const effectivePresent = baseEffectivePresent + attendExtra;
  const conducted = baseConducted + skipExtra + attendExtra;

  const percent = conducted === 0 ? 100 : (effectivePresent / conducted) * 100;

  let status: StandingStatus = 'Danger';
  if (percent >= targetPct) status = 'Safe';
  else if (percent >= fineRule.below) status = 'Warning';

  const targetRatio = Math.min(0.99, Math.max(0.01, targetPct / 100));

  let classesNeeded = 0;
  let canSkip = 0;

  if (percent < targetPct && conducted > 0) {
    classesNeeded = Math.max(
      0,
      Math.ceil((targetRatio * conducted - effectivePresent) / (1 - targetRatio)),
    );
  } else if (conducted > 0) {
    canSkip = Math.max(
      0,
      Math.floor((effectivePresent - targetRatio * conducted) / targetRatio),
    );
  }

  let projectedFine = 0;
  if (percent < fineRule.below) {
    projectedFine = fineRule.fine;
  } else if (percent < targetPct) {
    projectedFine = Math.round(fineRule.fine * 0.25);
  }

  const examEligibility: 'ELIGIBLE' | 'AT RISK' = percent >= targetPct ? 'ELIGIBLE' : 'AT RISK';

  return {
    present,
    absent,
    od,
    holiday,
    effectivePresent,
    conducted,
    percent: round1(percent),
    status,
    classesNeeded,
    canSkip,
    projectedFine,
    examEligibility,
  };
}

export function calculateSubjectBreakdown(
  subjects: Subject[],
  logs: AttendanceLog[],
  options: {
    targetPercentage: number;
    odCountsAsPresent: boolean;
    fineRule: FineRule;
  },
): SubjectAttendanceSummary[] {
  return subjects.map((subject) => {
    const subjectLogs = logs.filter((l) => l.subject_id === subject.id);
    const summary = calculateAttendanceMetrics(subjectLogs, options);
    return {
      subject,
      ...summary,
    };
  });
}

export function computeAttendanceStreak(logs: AttendanceLog[]): {
  currentStreak: number;
  bestStreak: number;
} {
  const byDate = new Map<string, AttendanceLog[]>();
  for (const log of logs) {
    if (log.status === 'holiday') continue;
    const arr = byDate.get(log.date) ?? [];
    arr.push(log);
    byDate.set(log.date, arr);
  }

  const sortedDates = Array.from(byDate.keys()).sort();
  let currentStreak = 0;
  let bestStreak = 0;

  for (const date of sortedDates) {
    const dayLogs = byDate.get(date) ?? [];
    const hasAttendance = dayLogs.some((l) => l.status === 'present' || l.status === 'od');
    const allAbsent = dayLogs.length > 0 && dayLogs.every((l) => l.status === 'absent');
    if (hasAttendance && !allAbsent) {
      currentStreak += 1;
      bestStreak = Math.max(bestStreak, currentStreak);
    } else if (allAbsent) {
      currentStreak = 0;
    }
  }

  return { currentStreak, bestStreak };
}
