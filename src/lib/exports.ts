import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { toPng } from 'html-to-image';
import {
  AttendanceLog,
  ClassRoster,
  Profile,
  Semester,
  Subject,
} from '../types/attendstack';
import { calculateAttendanceMetrics, calculateSubjectBreakdown } from './attendance';

export function triggerFileDownload(fileName: string, content: string | Blob, mimeType: string) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function formatShortDate(date = new Date()): string {
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

export function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportAttendanceSheetCsv(
  profile: Profile,
  semester: Semester,
  subjects: Subject[],
  logs: AttendanceLog[],
  selectedSubjectId: string,
  selectedMonth: string,
): { fileName: string; csv: string } {
  const filteredLogs = logs.filter((l) => {
    const matchSub = selectedSubjectId === 'all' || l.subject_id === selectedSubjectId;
    const matchMonth = selectedMonth === 'all' || l.date.startsWith(selectedMonth);
    return matchSub && matchMonth;
  });

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const headers = ['Date', 'Period', 'Subject', 'Code', 'Hours', 'Status', 'Note'];
  const rows = filteredLogs
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.period_no - b.period_no)
    .map((log) => {
      const sub = subjectMap.get(log.subject_id);
      return [
        log.date,
        `P${log.period_no}`,
        sub?.name ?? 'Subject',
        sub?.code ?? '',
        log.hours,
        log.status.toUpperCase(),
        log.note,
      ]
        .map(escapeCsvCell)
        .join(',');
    });

  const summary = calculateAttendanceMetrics(filteredLogs, {
    targetPercentage: profile.target_percentage,
    odCountsAsPresent: profile.od_counts_as_present,
    fineRule: profile.fine_rule,
  });

  rows.push('');
  rows.push(
    [
      'SUMMARY',
      semester.name,
      `${profile.full_name} (${profile.register_no})`,
      `Conducted: ${summary.conducted}`,
      `Effective: ${summary.effectivePresent}`,
      `${summary.percent.toFixed(1)}%`,
      summary.status,
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  const csv = [headers.join(','), ...rows].join('\n');
  const fileName = `${profile.degree}_${semester.name.replace(/\s+/g, '')}_Attendance_Sheet.csv`;
  triggerFileDownload(fileName, csv, 'text/csv;charset=utf-8');
  return { fileName, csv };
}

export function exportAttendanceSheetPdf(
  profile: Profile,
  semester: Semester,
  subjects: Subject[],
  logs: AttendanceLog[],
  selectedSubjectId: string,
  selectedMonth: string,
): { fileName: string; sizeLabel: string } {
  const filteredLogs = logs
    .filter((l) => {
      const matchSub = selectedSubjectId === 'all' || l.subject_id === selectedSubjectId;
      const matchMonth = selectedMonth === 'all' || l.date.startsWith(selectedMonth);
      return matchSub && matchMonth;
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.period_no - b.period_no);

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const summary = calculateAttendanceMetrics(filteredLogs, {
    targetPercentage: profile.target_percentage,
    odCountsAsPresent: profile.od_counts_as_present,
    fineRule: profile.fine_rule,
  });

  const selectedSubjectName =
    selectedSubjectId === 'all'
      ? 'All Subjects'
      : subjectMap.get(selectedSubjectId)?.name ?? 'Subject';

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });

  doc.setFontSize(16);
  doc.text(profile.college, 40, 44);
  doc.setFontSize(11);
  doc.setTextColor(90);
  doc.text(
    `${profile.university} • ${profile.degree} ${semester.name} (${profile.academic_year})`,
    40,
    62,
  );
  doc.text(
    `Student: ${profile.full_name} (${profile.register_no}) • Subject: ${selectedSubjectName} • Month: ${selectedMonth === 'all' ? 'Full Semester' : selectedMonth}`,
    40,
    78,
  );

  const tableRows = filteredLogs.slice(0, 120).map((log) => {
    const sub = subjectMap.get(log.subject_id);
    return [
      log.date,
      `P${log.period_no}`,
      sub?.name ?? 'Subject',
      String(log.hours),
      log.status.toUpperCase(),
    ];
  });

  autoTable(doc, {
    startY: 94,
    head: [['Date', 'Period', 'Subject', 'Hours', 'Status']],
    body: tableRows.length > 0 ? tableRows : [['—', '—', 'No logs in selected filter', '0', '—']],
    styles: { fontSize: 9, cellPadding: 5 },
    headStyles: { fillColor: [10, 14, 23], textColor: [0, 229, 255] },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 180;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.text(
    `Totals (${semester.start_date} to ${semester.end_date}) — Present: ${summary.present}h | Absent: ${summary.absent}h | OD: ${summary.od}h | Holiday: ${summary.holiday}h | Conducted: ${summary.conducted}h (${summary.percent.toFixed(1)}%)`,
    40,
    finalY + 26,
  );
  doc.setFontSize(10);
  doc.text('Student Signature: ____________________        HOD / Class Advisor Signature: ____________________', 40, finalY + 62);

  const fileName = `${profile.degree}_${semester.name.replace(/\s+/g, '')}_Attendance_Sheet.pdf`;
  doc.save(fileName);
  return { fileName, sizeLabel: `${Math.max(48, Math.round(tableRows.length * 1.6 + 60))} KB` };
}

export function exportSemesterReportPdf(
  profile: Profile,
  semester: Semester,
  subjects: Subject[],
  logs: AttendanceLog[],
): { fileName: string; sizeLabel: string } {
  const scopedLogs = logs.filter(
    (l) => l.date >= semester.start_date && l.date <= semester.end_date,
  );

  const overall = calculateAttendanceMetrics(scopedLogs, {
    targetPercentage: profile.target_percentage,
    odCountsAsPresent: profile.od_counts_as_present,
    fineRule: profile.fine_rule,
  });

  const breakdown = calculateSubjectBreakdown(subjects, scopedLogs, {
    targetPercentage: profile.target_percentage,
    odCountsAsPresent: profile.od_counts_as_present,
    fineRule: profile.fine_rule,
  });

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  doc.setFontSize(18);
  doc.text(`${profile.college} — Semester Attendance Report`, 40, 46);
  doc.setFontSize(11);
  doc.setTextColor(80);
  doc.text(
    `${profile.university} • ${profile.degree} ${semester.name} (${semester.start_date} to ${semester.end_date}) • ${profile.full_name} (${profile.register_no})`,
    40,
    66,
  );
  doc.text(
    `Totals — Present: ${overall.present}h | Absent: ${overall.absent}h | OD: ${overall.od}h | Holiday: ${overall.holiday}h • Overall: ${overall.percent.toFixed(1)}% (${overall.examEligibility})`,
    40,
    84,
  );

  autoTable(doc, {
    startY: 104,
    head: [['Code', 'Subject', 'Present', 'Absent', 'OD', 'Holiday', 'Conducted', '%', 'Status', 'Fine Risk']],
    body: breakdown.map((b) => [
      b.subject.code,
      b.subject.name,
      String(b.present),
      String(b.absent),
      String(b.od),
      String(b.holiday),
      String(b.conducted),
      `${b.percent.toFixed(1)}%`,
      b.status,
      b.projectedFine > 0 ? `Rs. ${b.projectedFine}` : 'Nil',
    ]),
    styles: { fontSize: 8.5, cellPadding: 5 },
    headStyles: { fillColor: [10, 14, 23], textColor: [0, 229, 255] },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 220;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.text(
    `Generated by AttendStack • ${profile.daily_hours} hrs/day • Fine rule: Rs. ${profile.fine_rule.fine} below ${profile.fine_rule.below}%`,
    40,
    finalY + 30,
  );

  const fileName = `${profile.degree}_${semester.name.replace(/\s+/g, '')}_Semester_Report.pdf`;
  doc.save(fileName);
  return { fileName, sizeLabel: '164 KB' };
}

export function exportLetterPdf(title: string, letterText: string, fileName: string) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  doc.setFontSize(14);
  doc.text(title, 48, 52);
  doc.setFontSize(11);
  const lines = doc.splitTextToSize(letterText, 500);
  doc.text(lines, 48, 84);
  doc.save(fileName);
}

export function exportRosterCsv(roster: ClassRoster): { fileName: string; csv: string } {
  const dateStr = new Date().toISOString().slice(0, 10);
  const headers = ['Roll No', 'Student Name', 'Class', 'Date', 'Status'];
  const rows = roster.students.map((st) =>
    [st.roll_no, st.name, roster.class_name, dateStr, st.status.toUpperCase()].map(escapeCsvCell).join(','),
  );
  const csv = [headers.join(','), ...rows].join('\n');
  const fileName = `${roster.class_name.replace(/\s+/g, '_')}_${dateStr}.csv`;
  triggerFileDownload(fileName, csv, 'text/csv;charset=utf-8');
  return { fileName, csv };
}

export async function exportProgressCardPng(element: HTMLElement, fileName = 'AttendStack_Progress_Card.png') {
  const dataUrl = await toPng(element, { pixelRatio: 2, cacheBust: true });
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function buildRecoveryCalendarIcs(
  title: string,
  description: string,
  daysCount: number,
): string {
  const now = new Date();
  const start = new Date(now);
  start.setDate(now.getDate() + 1);
  start.setHours(9, 0, 0, 0);

  const end = new Date(start);
  end.setHours(14, 30, 0, 0);

  const pad = (n: number) => String(n).padStart(2, '0');
  const fmt = (d: Date) =>
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AttendStack//Recovery Plan//EN',
    'BEGIN:VEVENT',
    `UID:attendstack-${Date.now()}@attendstack.app`,
    `DTSTAMP:${fmt(now)}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `RRULE:FREQ=DAILY;COUNT=${Math.max(1, Math.min(30, daysCount))}`,
    `SUMMARY:${title}`,
    `DESCRIPTION:${description.replace(/\n/g, '\\n')}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}
