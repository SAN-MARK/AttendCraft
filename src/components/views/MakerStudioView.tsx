import React, { useMemo, useRef, useState } from 'react';
import {
  Table2,
  FileText,
  ScanLine,
  Users,
  ArrowRight,
  ArrowLeft,
  Share2,
  Download,
  Copy,
  Check,
  Sparkles,
  Loader2,
  UserPlus,
  Search,
  FileSpreadsheet,
  BookmarkCheck,
} from 'lucide-react';
import {
  AttendanceLog,
  ClassRoster,
  ExportRecord,
  MakerToolId,
  OdRequest,
  Profile,
  RosterStudent,
  Semester,
  Subject,
} from '../../types/attendstack';
import { calculateAttendanceMetrics } from '../../lib/attendance';
import {
  exportAttendanceSheetCsv,
  exportAttendanceSheetPdf,
  exportLetterPdf,
  exportRosterCsv,
  formatShortDate,
  triggerFileDownload,
} from '../../lib/exports';
import {
  buildFormalLetterTemplate,
  OcrExtractedSlot,
  OcrExtractedSubject,
  requestLetterGeneration,
  requestTimetableOcr,
} from '../../lib/gemini';
import { DAY_NAMES } from '../../data/seedData';
import { StandingTag } from '../ui/Primitives';

interface MakerStudioViewProps {
  profile: Profile;
  semester: Semester;
  subjects: Subject[];
  attendanceLogs: AttendanceLog[];
  odRequests: OdRequest[];
  classRoster: ClassRoster;
  exportsList: ExportRecord[];
  onUpdateRosterStatus: (studentId: string, status: RosterStudent['status']) => void;
  onMarkAllRosterPresent: () => void;
  onAddRosterStudent: (rollNo: string, name: string) => void;
  onUpdateRosterName: (name: string) => void;
  onCreateOdRequest: (req: OdRequest) => void;
  onAddExport: (record: ExportRecord) => void;
  onApplyOcrData: (subjects: OcrExtractedSubject[], slots: OcrExtractedSlot[]) => void;
  onNotify: (text: string, tone?: 'success' | 'warning' | 'info') => void;
}

export function MakerStudioView({
  profile,
  semester,
  subjects,
  attendanceLogs,
  odRequests,
  classRoster,
  exportsList,
  onUpdateRosterStatus,
  onMarkAllRosterPresent,
  onAddRosterStudent,
  onUpdateRosterName,
  onCreateOdRequest,
  onAddExport,
  onApplyOcrData,
  onNotify,
}: MakerStudioViewProps) {
  const [activeTool, setActiveTool] = useState<MakerToolId>('hub');

  // Tool 1: Attendance Sheet Maker filters
  const [sheetSubjectId, setSheetSubjectId] = useState<string>('all');
  const [sheetMonth, setSheetMonth] = useState<string>('all');

  // Tool 2: OD / Leave Letter Maker state
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [letterType, setLetterType] = useState<'od' | 'leave'>('od');
  const [letterLang, setLetterLang] = useState<'english' | 'tamil'>('english');
  const [letterSubjectId, setLetterSubjectId] = useState<string>(subjects[0]?.id ?? 'all');
  const [recipient, setRecipient] = useState('The Head of the Department');
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(todayIso);
  const [reason, setReason] = useState('Participating in Inter-Collegiate Technical Symposium');

  const selectedLetterSubjectName = useMemo(() => {
    if (letterSubjectId === 'all') return 'All Scheduled Classes';
    return subjects.find((s) => s.id === letterSubjectId)?.name ?? 'All Scheduled Classes';
  }, [letterSubjectId, subjects]);

  const [letterText, setLetterText] = useState(() =>
    buildFormalLetterTemplate({
      type: 'od',
      language: 'english',
      studentName: profile.full_name,
      registerNo: profile.register_no,
      college: profile.college,
      degree: profile.degree,
      semester: profile.current_semester,
      subjectName: subjects[0]?.name ?? 'All Scheduled Classes',
      recipient: 'The Head of the Department',
      startDate: todayIso,
      endDate: todayIso,
      reason: 'Participating in Inter-Collegiate Technical Symposium',
    }),
  );
  const [letterLoading, setLetterLoading] = useState(false);
  const [copiedLetter, setCopiedLetter] = useState(false);

  // Tool 3: OCR state
  const ocrFileRef = useRef<HTMLInputElement>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrSubjects, setOcrSubjects] = useState<OcrExtractedSubject[]>([]);
  const [ocrSlots, setOcrSlots] = useState<OcrExtractedSlot[]>([]);
  const [ocrError, setOcrError] = useState<string | null>(null);

  // Tool 4: Roster state
  const [rosterSearch, setRosterSearch] = useState('');
  const [newRollNo, setNewRollNo] = useState('');
  const [newStudentName, setNewStudentName] = useState('');

  // Available YYYY-MM months from attendanceLogs
  const availableMonths = useMemo(() => {
    const months = new Set<string>();
    attendanceLogs.forEach((l) => {
      if (l.date.length >= 7) months.add(l.date.slice(0, 7));
    });
    return Array.from(months).sort().reverse();
  }, [attendanceLogs]);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const filteredSheetLogs = useMemo(() => {
    return attendanceLogs
      .filter((l) => {
        const matchSub = sheetSubjectId === 'all' || l.subject_id === sheetSubjectId;
        const matchMonth = sheetMonth === 'all' || l.date.startsWith(sheetMonth);
        return matchSub && matchMonth;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || a.period_no - b.period_no);
  }, [attendanceLogs, sheetSubjectId, sheetMonth]);

  const sheetSummary = useMemo(
    () =>
      calculateAttendanceMetrics(filteredSheetLogs, {
        targetPercentage: profile.target_percentage,
        odCountsAsPresent: profile.od_counts_as_present,
        fineRule: profile.fine_rule,
      }),
    [filteredSheetLogs, profile],
  );

  const filteredRoster = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    if (!q) return classRoster.students;
    return classRoster.students.filter(
      (s) => s.name.toLowerCase().includes(q) || s.roll_no.toLowerCase().includes(q),
    );
  }, [classRoster.students, rosterSearch]);

  const rosterSummary = useMemo(() => {
    let p = 0;
    let a = 0;
    let od = 0;
    classRoster.students.forEach((s) => {
      if (s.status === 'present') p += 1;
      else if (s.status === 'absent') a += 1;
      else od += 1;
    });
    return { p, a, od };
  }, [classRoster.students]);

  const handleExportSheetCsv = () => {
    const { fileName, csv } = exportAttendanceSheetCsv(
      profile,
      semester,
      subjects,
      attendanceLogs,
      sheetSubjectId,
      sheetMonth,
    );
    onAddExport({
      id: `exp-${Date.now()}`,
      fileName,
      format: 'csv',
      dateLabel: formatShortDate(),
      sizeLabel: `${Math.max(4, Math.round(csv.length / 1024))} KB`,
      category: 'Register',
      content: csv,
    });
    onNotify(`Downloaded ${fileName}`, 'success');
  };

  const handleExportSheetPdf = () => {
    const { fileName, sizeLabel } = exportAttendanceSheetPdf(
      profile,
      semester,
      subjects,
      attendanceLogs,
      sheetSubjectId,
      sheetMonth,
    );
    onAddExport({
      id: `exp-${Date.now()}`,
      fileName,
      format: 'pdf',
      dateLabel: formatShortDate(),
      sizeLabel,
      category: 'Register',
    });
    onNotify(`Saved ${fileName} with signature line.`, 'success');
  };

  const refreshTemplate = (
    nextType: 'od' | 'leave' = letterType,
    nextLang: 'english' | 'tamil' = letterLang,
    nextSubjectId: string = letterSubjectId,
  ) => {
    const subName =
      nextSubjectId === 'all'
        ? 'All Scheduled Classes'
        : subjects.find((s) => s.id === nextSubjectId)?.name ?? 'All Scheduled Classes';
    setLetterText(
      buildFormalLetterTemplate({
        type: nextType,
        language: nextLang,
        studentName: profile.full_name,
        registerNo: profile.register_no,
        college: profile.college,
        degree: profile.degree,
        semester: profile.current_semester,
        subjectName: subName,
        recipient,
        startDate,
        endDate,
        reason,
      }),
    );
  };

  const handleGenerateLetterAi = async () => {
    setLetterLoading(true);
    const res = await requestLetterGeneration({
      type: letterType,
      language: letterLang,
      studentName: profile.full_name,
      registerNo: profile.register_no,
      college: profile.college,
      degree: profile.degree,
      semester: profile.current_semester,
      subjectName: selectedLetterSubjectName,
      recipient,
      startDate,
      endDate,
      reason,
    });
    setLetterText(res.letter);
    setLetterLoading(false);
    if (res.usedFallback) {
      onNotify(res.notice || 'Generated structured template locally.', 'info');
    } else {
      onNotify('Drafted formal letter with Gemini AI.', 'success');
    }
  };

  const handleSaveOdRequest = () => {
    const req: OdRequest = {
      id: `od-${Date.now()}`,
      user_id: profile.id,
      subject_id: letterSubjectId === 'all' ? null : letterSubjectId,
      subject_name: selectedLetterSubjectName,
      start_date: startDate,
      end_date: endDate,
      reason,
      letter_text: letterText,
      status: 'pending',
      created_at: new Date().toISOString(),
    };
    onCreateOdRequest(req);
    onNotify('OD / Leave request saved to history.', 'success');
  };

  const handleCopyLetter = async () => {
    try {
      await navigator.clipboard.writeText(letterText);
      setCopiedLetter(true);
      setTimeout(() => setCopiedLetter(false), 1800);
      onNotify('Letter copied to clipboard.', 'success');
    } catch {
      onNotify('Select the text and copy manually.', 'info');
    }
  };

  const handleDownloadLetterPdf = () => {
    const fileName = `${letterType.toUpperCase()}_Letter_${letterLang === 'tamil' ? 'TA' : 'EN'}.pdf`;
    exportLetterPdf(
      letterType === 'od' ? 'On-Duty (OD) Permission Letter' : 'Leave of Absence Letter',
      letterText,
      fileName,
    );
    onAddExport({
      id: `exp-${Date.now()}`,
      fileName,
      format: 'pdf',
      dateLabel: formatShortDate(),
      sizeLabel: '112 KB',
      category: 'OD Letter',
      content: letterText,
    });
    onNotify(`Downloaded ${fileName}`, 'success');
  };

  const handleDownloadLetterTxt = () => {
    const fileName = `${letterType.toUpperCase()}_Letter_${letterLang === 'tamil' ? 'TA' : 'EN'}.txt`;
    triggerFileDownload(fileName, letterText, 'text/plain;charset=utf-8');
    onAddExport({
      id: `exp-${Date.now()}`,
      fileName,
      format: 'txt',
      dateLabel: formatShortDate(),
      sizeLabel: '4 KB',
      category: 'OD Letter',
      content: letterText,
    });
    onNotify(`Downloaded ${fileName}`, 'success');
  };

  const handleOcrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setOcrError(null);
    setOcrLoading(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const res = await requestTimetableOcr(base64, file.type);
      if (res.slots.length === 0) {
        setOcrError('No class periods detected. Please upload a clearer timetable photo.');
        return;
      }
      setOcrSubjects(res.subjects);
      setOcrSlots(res.slots);
      onNotify(
        `Detected ${res.slots.length} periods and ${res.subjects.length} subjects from photo.`,
        'success',
      );
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'Could not analyze timetable image.');
    } finally {
      setOcrLoading(false);
    }
  };

  const handleExportRoster = () => {
    const { fileName, csv } = exportRosterCsv(classRoster);
    onAddExport({
      id: `exp-${Date.now()}`,
      fileName,
      format: 'csv',
      dateLabel: formatShortDate(),
      sizeLabel: `${Math.max(2, Math.round(csv.length / 1024))} KB`,
      category: 'Lab CSV',
      content: csv,
    });
    onNotify(`Exported ${fileName}`, 'success');
  };

  const handleAddStudentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRollNo.trim() || !newStudentName.trim()) return;
    onAddRosterStudent(newRollNo.trim().toUpperCase(), newStudentName.trim());
    setNewRollNo('');
    setNewStudentName('');
  };

  const handleShareExport = (exp: ExportRecord) => {
    if (exp.content) {
      triggerFileDownload(
        exp.fileName,
        exp.content,
        exp.format === 'csv' ? 'text/csv;charset=utf-8' : 'text/plain;charset=utf-8',
      );
      onNotify(`Downloaded ${exp.fileName}`, 'success');
    } else if (exp.format === 'csv') {
      handleExportSheetCsv();
    } else {
      handleExportSheetPdf();
    }
  };

  const tools = [
    {
      id: 'sheet' as const,
      title: 'Attendance Sheet Maker',
      desc: 'Filter by subject/month & export PDF / CSV',
      cta: 'Create Sheet',
      icon: Table2,
    },
    {
      id: 'letter' as const,
      title: 'OD / Leave Letter Maker',
      desc: 'English / Tamil AI letter generator',
      cta: 'Draft Letter',
      icon: FileText,
    },
    {
      id: 'ocr' as const,
      title: 'Timetable OCR',
      desc: 'Upload photo → AI auto-fill',
      cta: 'Scan Photo',
      icon: ScanLine,
    },
    {
      id: 'roster' as const,
      title: 'Class Roster',
      desc: `CR Bulk Mark for ${classRoster.students.length} students`,
      cta: 'Open Roster',
      icon: Users,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {activeTool !== 'hub' && (
            <button
              type="button"
              onClick={() => setActiveTool('hub')}
              aria-label="Back to Maker Studio"
              className="w-10 h-10 rounded-xl bg-surface-card border border-outline-variant flex items-center justify-center text-on-surface hover:border-primary transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="flex flex-col gap-1">
            <span className="text-sm text-on-surface-variant">Documents &amp; CR Utilities</span>
            <h1 className="font-display text-2xl font-bold text-on-surface tracking-tight">
              {activeTool === 'hub'
                ? 'Maker Studio'
                : tools.find((t) => t.id === activeTool)?.title ?? 'Maker Studio'}
            </h1>
          </div>
        </div>
        {activeTool === 'hub' && (
          <span className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-primary-container text-on-primary-container text-xs font-semibold whitespace-nowrap">
            4 Tools
          </span>
        )}
      </header>

      {/* HUB */}
      {activeTool === 'hub' && (
        <div className="flex flex-col gap-6">
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 items-stretch" aria-label="Maker tools">
            {tools.map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => setActiveTool(tool.id)}
                  className="h-full bg-surface-card border border-outline-variant rounded-2xl p-5 flex flex-col justify-between gap-5 text-left hover:border-primary transition-colors duration-150"
                >
                  <div className="flex flex-col gap-3">
                    <div className="w-11 h-11 rounded-xl bg-primary-container text-primary flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="flex flex-col gap-1">
                      <h2 className="font-display text-sm sm:text-base font-semibold text-on-surface leading-snug">
                        {tool.title}
                      </h2>
                      <p className="text-xs text-on-surface-variant">{tool.desc}</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                    <span>{tool.cta}</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                </button>
              );
            })}
          </section>

          {/* Recent Exports */}
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-on-surface">
                Recent Exports
              </h2>
              <span className="text-xs text-on-surface-variant tabular-nums">
                {exportsList.length} {exportsList.length === 1 ? 'file' : 'files'}
              </span>
            </div>

            <div className="bg-surface-card border border-outline-variant rounded-2xl divide-y divide-outline-variant">
              {exportsList.map((exp) => {
                const isCsv = exp.format === 'csv';
                const Icon = isCsv ? FileSpreadsheet : FileText;
                return (
                  <div key={exp.id} className="px-5 py-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <Icon
                        className={`w-5 h-5 shrink-0 ${isCsv ? 'text-success' : 'text-primary'}`}
                        aria-hidden="true"
                      />
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <span className="text-sm font-semibold text-on-surface truncate">
                          {exp.fileName}
                        </span>
                        <span className="text-xs text-on-surface-variant tabular-nums">
                          {exp.dateLabel} · {exp.sizeLabel}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleShareExport(exp)}
                      aria-label={`Download ${exp.fileName}`}
                      className="w-9 h-9 rounded-xl bg-surface-high text-primary flex items-center justify-center shrink-0 hover:bg-primary-container transition-colors"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TOOL 1: Attendance Sheet Maker */}
      {activeTool === 'sheet' && (
        <div className="flex flex-col gap-5">
          <div className="bg-surface-card border border-outline-variant rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-on-surface">
                  {profile.college}
                </h2>
                <p className="text-xs text-on-surface-variant">
                  {profile.degree} · {semester.name} · {profile.full_name} ({profile.register_no})
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleExportSheetCsv}
                  className="min-h-[42px] inline-flex items-center gap-2 px-4 rounded-xl bg-surface-low border border-outline-variant text-sm font-semibold text-on-surface hover:border-primary"
                >
                  <Download className="w-4 h-4 text-success" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportSheetPdf}
                  className="min-h-[42px] inline-flex items-center gap-2 px-4 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:opacity-90"
                >
                  <FileText className="w-4 h-4" />
                  <span>Export PDF</span>
                </button>
              </div>
            </div>

            {/* Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-variant">Subject Filter</span>
                <select
                  value={sheetSubjectId}
                  onChange={(e) => setSheetSubjectId(e.target.value)}
                  className="min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface"
                >
                  <option value="all">All Subjects ({subjects.length})</option>
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name} ({sub.code})
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-variant">Month Filter</span>
                <select
                  value={sheetMonth}
                  onChange={(e) => setSheetMonth(e.target.value)}
                  className="min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface"
                >
                  <option value="all">Full Semester</option>
                  {availableMonths.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Summary KPI row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-surface-low rounded-xl px-4 py-3 flex items-center justify-between">
                <span className="text-xs text-on-surface-variant">Conducted</span>
                <span className="font-display text-sm font-bold text-on-surface tabular-nums">
                  {sheetSummary.conducted} hrs
                </span>
              </div>
              <div className="bg-surface-low rounded-xl px-4 py-3 flex items-center justify-between">
                <span className="text-xs text-on-surface-variant">Present + OD</span>
                <span className="font-display text-sm font-bold text-success tabular-nums">
                  {sheetSummary.effectivePresent} hrs
                </span>
              </div>
              <div className="bg-surface-low rounded-xl px-4 py-3 flex items-center justify-between">
                <span className="text-xs text-on-surface-variant">Absent</span>
                <span className="font-display text-sm font-bold text-danger tabular-nums">
                  {sheetSummary.absent} hrs
                </span>
              </div>
              <div className="bg-surface-low rounded-xl px-4 py-3 flex items-center justify-between">
                <span className="text-xs text-on-surface-variant">Percentage</span>
                <StandingTag standing={sheetSummary.status} label={`${sheetSummary.percent.toFixed(1)}%`} />
              </div>
            </div>

            {/* Log Preview Table */}
            <div className="overflow-x-auto border border-outline-variant rounded-xl max-h-[380px]">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-surface-low border-b border-outline-variant text-xs font-semibold text-on-surface-variant">
                  <tr>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-3">Period</th>
                    <th className="py-3 px-4">Subject</th>
                    <th className="py-3 px-3 text-right">Hours</th>
                    <th className="py-3 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant text-sm">
                  {filteredSheetLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs text-on-surface-variant">
                        No attendance logs match the selected subject and month.
                      </td>
                    </tr>
                  ) : (
                    filteredSheetLogs.slice(0, 60).map((log) => {
                      const sub = subjectMap.get(log.subject_id);
                      const statusTone =
                        log.status === 'present'
                          ? 'text-success'
                          : log.status === 'absent'
                            ? 'text-danger'
                            : log.status === 'od'
                              ? 'text-primary'
                              : 'text-warning';
                      return (
                        <tr key={log.id}>
                          <td className="py-2.5 px-4 font-mono text-xs text-on-surface-variant tabular-nums">
                            {log.date}
                          </td>
                          <td className="py-2.5 px-3 text-xs tabular-nums text-on-surface">
                            P{log.period_no}
                          </td>
                          <td className="py-2.5 px-4 font-medium text-on-surface">
                            {sub?.name ?? 'Subject'}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-on-surface-variant">
                            {log.hours}
                          </td>
                          <td className={`py-2.5 px-4 text-right text-xs font-semibold uppercase ${statusTone}`}>
                            {log.status}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            {filteredSheetLogs.length > 60 && (
              <p className="text-xs text-on-surface-variant">
                Showing latest 60 rows in preview. Full {filteredSheetLogs.length} rows are included in CSV/PDF exports.
              </p>
            )}
          </div>
        </div>
      )}

      {/* TOOL 2: OD / Leave Letter Maker */}
      {activeTool === 'letter' && (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-5 bg-surface-card border border-outline-variant rounded-2xl p-5 flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-low">
                <button
                  type="button"
                  onClick={() => {
                    setLetterType('od');
                    refreshTemplate('od', letterLang, letterSubjectId);
                  }}
                  className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                    letterType === 'od' ? 'bg-primary text-on-primary' : 'text-on-surface-variant'
                  }`}
                >
                  On-Duty (OD)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLetterType('leave');
                    refreshTemplate('leave', letterLang, letterSubjectId);
                  }}
                  className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                    letterType === 'leave' ? 'bg-primary text-on-primary' : 'text-on-surface-variant'
                  }`}
                >
                  Leave Letter
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-low">
                <button
                  type="button"
                  onClick={() => {
                    setLetterLang('english');
                    refreshTemplate(letterType, 'english', letterSubjectId);
                  }}
                  className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                    letterLang === 'english' ? 'bg-surface-card text-on-surface shadow-sm' : 'text-on-surface-variant'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLetterLang('tamil');
                    refreshTemplate(letterType, 'tamil', letterSubjectId);
                  }}
                  className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                    letterLang === 'tamil' ? 'bg-surface-card text-on-surface shadow-sm' : 'text-on-surface-variant'
                  }`}
                >
                  தமிழ் (Tamil)
                </button>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-variant">Subject</span>
                <select
                  value={letterSubjectId}
                  onChange={(e) => {
                    setLetterSubjectId(e.target.value);
                    refreshTemplate(letterType, letterLang, e.target.value);
                  }}
                  className="min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface"
                >
                  <option value="all">All Scheduled Classes</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-variant">To (Recipient)</span>
                <input
                  type="text"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  className="min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-on-surface-variant">Start Date</span>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-variant text-xs text-on-surface"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-on-surface-variant">End Date</span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-variant text-xs text-on-surface"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-variant">Reason</span>
                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="p-3 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface resize-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => refreshTemplate()}
                  className="min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-variant text-xs font-semibold text-on-surface hover:border-primary"
                >
                  Refresh Template
                </button>
                <button
                  type="button"
                  disabled={letterLoading}
                  onClick={handleGenerateLetterAi}
                  className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:opacity-90 disabled:opacity-60"
                >
                  {letterLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  <span>Polish with AI</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 bg-surface-card border border-outline-variant rounded-2xl p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-sm font-semibold text-on-surface">Letter Preview</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyLetter}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-low border border-outline-variant text-xs font-semibold text-on-surface hover:border-primary"
                  >
                    {copiedLetter ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedLetter ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadLetterTxt}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-low border border-outline-variant text-xs font-semibold text-on-surface hover:border-primary"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>TXT</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadLetterPdf}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold hover:opacity-90"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Save PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveOdRequest}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-success text-on-success text-xs font-semibold hover:opacity-90"
                  >
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    <span>Log Request</span>
                  </button>
                </div>
              </div>

              <textarea
                rows={15}
                value={letterText}
                onChange={(e) => setLetterText(e.target.value)}
                className="w-full p-4 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface leading-relaxed font-sans"
              />
            </div>
          </div>

          {odRequests.length > 0 && (
            <section className="bg-surface-card border border-outline-variant rounded-2xl p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-on-surface">
                  Saved OD / Leave Requests
                </h2>
                <span className="text-xs text-on-surface-variant tabular-nums">
                  {odRequests.length} logged
                </span>
              </div>
              <div className="divide-y divide-outline-variant">
                {odRequests.map((req) => (
                  <div key={req.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-on-surface truncate">
                        {req.reason}
                      </div>
                      <div className="text-xs text-on-surface-variant tabular-nums">
                        {req.subject_name} · {req.start_date}
                        {req.end_date !== req.start_date ? ` to ${req.end_date}` : ''}
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container text-xs font-semibold uppercase">
                      {req.status}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TOOL 3: Timetable OCR */}
      {activeTool === 'ocr' && (
        <div className="flex flex-col gap-5">
          <input
            ref={ocrFileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleOcrUpload}
            className="hidden"
          />

          <div className="bg-surface-card border border-dashed border-primary/60 rounded-2xl p-8 flex flex-col items-center justify-center text-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-primary-container text-primary flex items-center justify-center">
              {ocrLoading ? <Loader2 className="w-7 h-7 animate-spin" /> : <ScanLine className="w-7 h-7" />}
            </div>
            <div className="flex flex-col gap-1 max-w-md">
              <h2 className="font-display text-lg font-bold text-on-surface">
                Scan Your Timetable Photo
              </h2>
              <p className="text-sm text-on-surface-variant">
                Upload a photo or screenshot of your college timetable. Gemini Vision extracts subjects, weekly hours, and Mon–Sat slots automatically.
              </p>
            </div>
            <button
              type="button"
              disabled={ocrLoading}
              onClick={() => ocrFileRef.current?.click()}
              className="min-h-[46px] px-6 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:opacity-90 disabled:opacity-60"
            >
              {ocrLoading ? 'Analyzing Timetable...' : 'Choose Photo to Scan'}
            </button>
          </div>

          {ocrError && (
            <div className="rounded-xl bg-danger-container border border-danger px-4 py-3 text-sm text-on-danger-container">
              {ocrError}
            </div>
          )}

          {ocrSlots.length > 0 && (
            <div className="bg-surface-card border border-outline-variant rounded-2xl p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="font-display text-base font-semibold text-on-surface tabular-nums">
                    Detected {ocrSlots.length} Periods · {ocrSubjects.length} Subjects
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    Review below and apply directly to your timetable and subjects list.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onApplyOcrData(ocrSubjects, ocrSlots);
                    setOcrSlots([]);
                    setOcrSubjects([]);
                    onNotify('Applied extracted subjects & slots to your timetable!', 'success');
                  }}
                  className="px-4 py-2 rounded-xl bg-success text-on-success text-sm font-semibold hover:opacity-90"
                >
                  Apply to Timetable
                </button>
              </div>
              <div className="overflow-x-auto border border-outline-variant rounded-xl">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-surface-low border-b border-outline-variant text-xs font-semibold text-on-surface-variant">
                      <th className="py-2.5 px-3">Day</th>
                      <th className="py-2.5 px-3">Period</th>
                      <th className="py-2.5 px-3">Subject</th>
                      <th className="py-2.5 px-3">Time</th>
                      <th className="py-2.5 px-3">Room</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {ocrSlots.map((slot, i) => (
                      <tr key={`${slot.day_of_week}-${slot.period_no}-${i}`}>
                        <td className="py-2.5 px-3 font-semibold text-primary">
                          {DAY_NAMES[slot.day_of_week] ?? `Day ${slot.day_of_week}`}
                        </td>
                        <td className="py-2.5 px-3 tabular-nums">P{slot.period_no}</td>
                        <td className="py-2.5 px-3 font-medium text-on-surface">{slot.subject_name}</td>
                        <td className="py-2.5 px-3 tabular-nums text-on-surface-variant">
                          {slot.start_time} – {slot.end_time}
                        </td>
                        <td className="py-2.5 px-3 text-on-surface-variant">{slot.room || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TOOL 4: Class Roster (CR Bulk Mark) */}
      {activeTool === 'roster' && (
        <div className="flex flex-col gap-5">
          <div className="bg-surface-card border border-outline-variant rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 flex-1 min-w-[200px]">
                <span className="text-xs font-semibold text-on-surface-variant whitespace-nowrap">Class:</span>
                <input
                  type="text"
                  value={classRoster.class_name}
                  onChange={(e) => onUpdateRosterName(e.target.value)}
                  className="flex-1 min-h-[38px] px-3 rounded-xl bg-surface-low border border-outline-variant text-sm font-semibold text-on-surface"
                />
              </label>

              <div className="flex items-center gap-2 text-xs font-semibold tabular-nums">
                <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container">
                  {rosterSummary.p} P
                </span>
                <span className="px-2.5 py-1 rounded-full bg-danger-container text-on-danger-container">
                  {rosterSummary.a} A
                </span>
                <span className="px-2.5 py-1 rounded-full bg-primary-container text-on-primary-container">
                  {rosterSummary.od} OD
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={rosterSearch}
                  onChange={(e) => setRosterSearch(e.target.value)}
                  placeholder="Search roll no or name..."
                  className="w-full min-h-[42px] pl-10 pr-4 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onMarkAllRosterPresent}
                  className="min-h-[42px] px-4 rounded-xl bg-surface-low border border-outline-variant text-xs font-semibold text-on-surface hover:border-success"
                >
                  All Present
                </button>
                <button
                  type="button"
                  onClick={handleExportRoster}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:opacity-90"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>
          </div>

          {/* Add Student Row */}
          <form onSubmit={handleAddStudentSubmit} className="bg-surface-card border border-outline-variant rounded-2xl p-4 flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={newRollNo}
              onChange={(e) => setNewRollNo(e.target.value)}
              placeholder="Roll No (e.g. 24BCA1052)"
              className="flex-1 min-w-[140px] min-h-[40px] px-3 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface"
            />
            <input
              type="text"
              value={newStudentName}
              onChange={(e) => setNewStudentName(e.target.value)}
              placeholder="Student Name"
              className="flex-[2] min-w-[180px] min-h-[40px] px-3 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface"
            />
            <button
              type="submit"
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-primary-container text-primary text-xs font-semibold hover:opacity-90"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add Student</span>
            </button>
          </form>

          <div className="bg-surface-card border border-outline-variant rounded-2xl divide-y divide-outline-variant overflow-hidden">
            {filteredRoster.map((student) => (
              <div key={student.id} className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-on-surface truncate">{student.name}</div>
                  <div className="text-xs font-mono text-on-surface-variant">{student.roll_no}</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {(
                    [
                      { id: 'present', label: 'P' },
                      { id: 'absent', label: 'A' },
                      { id: 'od', label: 'OD' },
                    ] as Array<{ id: RosterStudent['status']; label: string }>
                  ).map((st) => {
                    const active = student.status === st.id;
                    const cls = !active
                      ? 'bg-surface-high text-on-surface-variant hover:text-on-surface'
                      : st.id === 'present'
                        ? 'bg-success text-on-success'
                        : st.id === 'absent'
                          ? 'bg-danger text-on-danger'
                          : 'bg-primary text-on-primary';
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => onUpdateRosterStatus(student.id, st.id)}
                        className={`min-h-[36px] min-w-[40px] px-2.5 rounded-full text-xs font-semibold transition-colors ${cls}`}
                      >
                        {st.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
