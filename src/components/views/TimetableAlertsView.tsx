import React, { useMemo, useRef, useState } from 'react';
import {
  Clock,
  Pencil,
  Trash2,
  Plus,
  AlertTriangle,
  CheckCircle2,
  Info,
  ScanLine,
  Loader2,
  X,
  Link2,
  Share2,
  Copy,
  Check,
} from 'lucide-react';
import {
  AppAlert,
  AttendanceLog,
  Profile,
  Subject,
  TimetableSlot,
} from '../../types/attendstack';
import { calculateSubjectBreakdown } from '../../lib/attendance';
import {
  OcrExtractedSlot,
  OcrExtractedSubject,
  requestTimetableFromUrl,
  requestTimetableOcr,
} from '../../lib/gemini';
import { fetchSharedTimetableById } from '../../lib/firestoreStore';
import { DAY_NAMES } from '../../data/seedData';

interface TimetableAlertsViewProps {
  profile: Profile;
  subjects: Subject[];
  timetableSlots: TimetableSlot[];
  attendanceLogs: AttendanceLog[];
  alerts: AppAlert[];
  timetableSourceUrl?: string;
  sharedTimetableId?: string;
  onSaveSlot: (slot: TimetableSlot) => void;
  onDeleteSlot: (slotId: string) => void;
  onApplyOcrData: (subjects: OcrExtractedSubject[], slots: OcrExtractedSlot[], sourceUrl?: string) => void;
  onPublishTimetableUrl: () => Promise<string | null>;
  onDismissAlert: (alertId: string) => void;
  onNotify: (text: string, tone?: 'success' | 'warning' | 'info') => void;
}

export function TimetableAlertsView({
  profile,
  subjects,
  timetableSlots,
  attendanceLogs,
  alerts,
  timetableSourceUrl = '',
  sharedTimetableId = '',
  onSaveSlot,
  onDeleteSlot,
  onApplyOcrData,
  onPublishTimetableUrl,
  onDismissAlert,
  onNotify,
}: TimetableAlertsViewProps) {
  const [selectedDay, setSelectedDay] = useState<number>(3); // Wed
  const [editingSlot, setEditingSlot] = useState<TimetableSlot | null>(null);
  const [isNewSlot, setIsNewSlot] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [urlInput, setUrlInput] = useState(timetableSourceUrl);
  const [urlLoading, setUrlLoading] = useState(false);
  const [shareLoading, setShareLoading] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const shareUrl = sharedTimetableId
    ? `${window.location.origin}/?tt=${encodeURIComponent(sharedTimetableId)}`
    : '';

  const daySlots = useMemo(
    () =>
      timetableSlots
        .filter((s) => s.day_of_week === selectedDay)
        .sort((a, b) => a.period_no - b.period_no),
    [timetableSlots, selectedDay],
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

  const dynamicAlerts = useMemo(() => {
    const computed: Array<{ id: string; type: AppAlert['type']; title: string; message: string; dismissible: boolean }> = [];
    breakdown.forEach((b) => {
      if (b.percent < profile.target_percentage && b.conducted > 0) {
        computed.push({
          id: `dyn-${b.subject.id}`,
          type: b.status === 'Danger' ? 'danger' : 'warning',
          title: `${b.subject.name} (${b.percent.toFixed(1)}%)`,
          message: `${b.subject.name} attendance ${b.percent.toFixed(1)}% — attend next ${b.classesNeeded} classes`,
          dismissible: false,
        });
      }
    });
    alerts
      .filter((a) => !a.read)
      .forEach((a) => {
        computed.push({
          id: a.id,
          type: a.type,
          title: a.title,
          message: a.message,
          dismissible: true,
        });
      });
    return computed;
  }, [breakdown, profile.target_percentage, alerts]);

  const nextClass = daySlots[Math.min(2, Math.max(0, daySlots.length - 1))] ?? daySlots[0];

  const openAddSlot = () => {
    const nextPeriod = daySlots.length > 0 ? Math.max(...daySlots.map((s) => s.period_no)) + 1 : 1;
    const defaultSub = subjects[0];
    setIsNewSlot(true);
    setEditingSlot({
      id: `slot-${selectedDay}-${Date.now()}`,
      semester_id: defaultSub?.semester_id ?? '11111111-1111-1111-1111-111111111104',
      subject_id: defaultSub?.id ?? '',
      subject_name: defaultSub?.name ?? 'New Class',
      day_of_week: selectedDay,
      period_no: nextPeriod,
      start_time: '14:30',
      end_time: '15:20',
      room: defaultSub?.room ?? 'Room 201',
    });
  };

  const handleOcrFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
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
        onNotify('No timetable periods were detected in that photo.', 'warning');
        return;
      }
      onApplyOcrData(res.subjects, res.slots);
      onNotify(`Imported ${res.slots.length} periods and ${res.subjects.length} subjects via AI OCR!`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Timetable OCR failed.', 'warning');
    } finally {
      setOcrLoading(false);
    }
  };

  const handleImportFromUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = urlInput.trim();
    if (!raw) {
      onNotify('Paste an AttendStack share URL, .ics, JSON, or webpage timetable URL.', 'warning');
      return;
    }

    setUrlLoading(true);
    try {
      // Check if it is an AttendStack shared timetable URL (?tt=...) or direct shareId
      let shareId = '';
      if (/^[a-zA-Z0-9_-]{4,128}$/.test(raw) && raw.startsWith('tt_')) {
        shareId = raw;
      } else {
        try {
          const parsed = new URL(raw);
          const ttParam = parsed.searchParams.get('tt');
          if (ttParam) shareId = ttParam;
        } catch {
          // handled by requestTimetableFromUrl validation
        }
      }

      if (shareId) {
        const shared = await fetchSharedTimetableById(shareId);
        if (!shared || shared.slots.length === 0) {
          onNotify('Shared timetable URL not found or has no periods.', 'warning');
          return;
        }
        onApplyOcrData(shared.subjects, shared.slots, raw);
        onNotify(`Imported "${shared.title}" (${shared.slots.length} slots) from Timetable URL!`, 'success');
        return;
      }

      const res = await requestTimetableFromUrl(raw);
      if (res.slots.length === 0) {
        onNotify('No timetable periods were found at that URL.', 'warning');
        return;
      }
      onApplyOcrData(res.subjects, res.slots, raw);
      onNotify(`Imported ${res.slots.length} periods from Timetable URL!`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to import timetable from URL.', 'warning');
    } finally {
      setUrlLoading(false);
    }
  };

  const handleGenerateShareUrl = async () => {
    setShareLoading(true);
    try {
      const url = await onPublishTimetableUrl();
      if (url) {
        try {
          await navigator.clipboard.writeText(url);
          setCopiedShare(true);
          window.setTimeout(() => setCopiedShare(false), 2200);
        } catch {
          // ignore clipboard errors
        }
      }
    } finally {
      setShareLoading(false);
    }
  };

  const handleCopyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      onNotify('Timetable URL copied to clipboard!', 'success');
      window.setTimeout(() => setCopiedShare(false), 2200);
    } catch {
      onNotify('Copy failed — please select and copy the URL.', 'warning');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleOcrFileChange}
        className="hidden"
      />

      {/* Header */}
      <header className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-on-surface-variant">
            {profile.degree} Sem {profile.current_semester} Schedule
          </span>
          <h1 className="font-display text-2xl font-bold text-on-surface tracking-tight">
            Timetable &amp; Alerts
          </h1>
        </div>
        <span className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-surface-card border border-outline-variant text-xs font-semibold text-primary tabular-nums whitespace-nowrap">
          {profile.daily_hours} hrs/day
        </span>
      </header>

      {/* Mon-Sat Day Strip */}
      <div className="grid grid-cols-6 gap-2 max-w-xl" role="tablist" aria-label="Day of week">
        {[1, 2, 3, 4, 5, 6].map((dow) => {
          const active = selectedDay === dow;
          return (
            <button
              key={dow}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedDay(dow)}
              className={`min-h-[42px] rounded-xl text-xs font-semibold transition-colors ${
                active
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface-card border border-outline-variant text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {DAY_NAMES[dow]}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 flex flex-col gap-3">
          {nextClass && (
            <section className="bg-primary-container border border-primary rounded-2xl px-5 py-3.5 flex items-center gap-3">
              <Clock className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
              <span className="text-sm font-semibold text-on-primary-container tabular-nums">
                Next: {nextClass.subject_name} at {nextClass.start_time}
                {nextClass.room ? ` · ${nextClass.room}` : ''}
              </span>
            </section>
          )}

          <div className="flex flex-col gap-2.5">
            {daySlots.length === 0 ? (
              <div className="bg-surface-card border border-outline-variant rounded-2xl p-8 text-center text-sm text-on-surface-variant">
                No periods scheduled for {DAY_NAMES[selectedDay]}. Add a slot below.
              </div>
            ) : (
              daySlots.map((slot) => {
                const sub = subjects.find((s) => s.id === slot.subject_id);
                return (
                  <div
                    key={slot.id}
                    className="bg-surface-card border border-outline-variant rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className="w-1.5 h-9 rounded-full shrink-0"
                        style={{ backgroundColor: sub?.color ?? 'var(--color-primary)' }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="font-display text-sm font-semibold text-on-surface truncate">
                          {slot.subject_name}
                        </div>
                        <div className="text-xs text-on-surface-variant tabular-nums">
                          P{slot.period_no} · {slot.start_time} – {slot.end_time}
                          {slot.room ? ` · ${slot.room}` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setIsNewSlot(false);
                          setEditingSlot({ ...slot });
                        }}
                        aria-label={`Edit ${slot.subject_name}`}
                        className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-high"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSlot(slot.id)}
                        aria-label={`Delete ${slot.subject_name}`}
                        className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-on-surface-variant hover:text-danger hover:bg-surface-high"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              disabled={ocrLoading}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:opacity-90 disabled:opacity-60 whitespace-nowrap"
            >
              {ocrLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanLine className="w-4 h-4" />}
              <span>{ocrLoading ? 'Scanning Photo...' : 'Upload Timetable Photo (AI OCR)'}</span>
            </button>
            <button
              type="button"
              onClick={openAddSlot}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-surface-card border border-outline-variant text-on-surface text-sm font-semibold hover:border-primary whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Class Slot</span>
            </button>
          </div>

          {/* Timetable URL Import & Share Card */}
          <section
            className="bg-surface-card border border-outline-variant rounded-2xl p-5 flex flex-col gap-4 mt-2"
            aria-label="Timetable URL"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Link2 className="w-5 h-5 text-primary shrink-0" />
                <div>
                  <h2 className="font-display text-base font-semibold text-on-surface">
                    Timetable URL (Import &amp; Share)
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    Import from a timetable link (.ics, JSON, college page, or AttendStack URL) or generate a live share link
                  </p>
                </div>
              </div>
            </div>

            <form onSubmit={handleImportFromUrl} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://... (Timetable URL, .ics feed, or ?tt= share link)"
                aria-label="Timetable URL"
                className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-surface-low border border-outline-variant text-xs sm:text-sm text-on-surface focus:outline-none focus:border-primary"
              />
              <button
                type="submit"
                disabled={urlLoading}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-primary-container border border-primary text-primary text-xs sm:text-sm font-semibold hover:opacity-90 disabled:opacity-60 whitespace-nowrap"
              >
                {urlLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
                <span>{urlLoading ? 'Importing...' : 'Import URL'}</span>
              </button>
            </form>

            <div className="pt-3 border-t border-outline-variant flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-on-surface-variant">
                  Share your weekly timetable with classmates via Firebase URL
                </span>
                <button
                  type="button"
                  disabled={shareLoading}
                  onClick={handleGenerateShareUrl}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:opacity-90 disabled:opacity-60 whitespace-nowrap"
                >
                  {shareLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Share2 className="w-3.5 h-3.5" />}
                  <span>{sharedTimetableId ? 'Update Share URL' : 'Create Timetable URL'}</span>
                </button>
              </div>

              {shareUrl && (
                <div className="flex items-center gap-2 bg-surface-low border border-outline-variant rounded-xl px-3 py-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    aria-label="Shareable Timetable URL"
                    className="flex-1 bg-transparent text-xs font-mono text-on-surface focus:outline-none truncate"
                  />
                  <button
                    type="button"
                    onClick={handleCopyShareUrl}
                    className="min-h-[34px] inline-flex items-center gap-1 px-2.5 rounded-lg bg-surface-card border border-outline-variant text-xs font-semibold text-primary hover:border-primary shrink-0"
                  >
                    {copiedShare ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedShare ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Alert Feed */}
        <section className="lg:col-span-5 flex flex-col gap-3" aria-label="Alert feed">
          <h2 className="font-display text-base font-semibold text-on-surface">Alerts</h2>
          {dynamicAlerts.length === 0 ? (
            <div className="bg-surface-card border border-outline-variant rounded-2xl p-6 text-sm text-on-surface-variant text-center">
              All clear! No pending alerts.
            </div>
          ) : (
            dynamicAlerts.map((alert) => {
              const style =
                alert.type === 'danger'
                  ? 'bg-danger-container border-danger text-on-danger-container'
                  : alert.type === 'warning'
                    ? 'bg-warning-container border-warning text-on-warning-container'
                    : alert.type === 'success'
                      ? 'bg-success-container border-success text-on-success-container'
                      : 'bg-primary-container border-primary text-on-primary-container';
              const Icon =
                alert.type === 'danger' || alert.type === 'warning'
                  ? AlertTriangle
                  : alert.type === 'success'
                    ? CheckCircle2
                    : Info;
              return (
                <div
                  key={alert.id}
                  className={`rounded-2xl border px-4 py-3.5 flex items-center gap-3 ${style}`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="text-xs font-medium flex-1 tabular-nums leading-relaxed">
                    {alert.message}
                  </span>
                  {alert.dismissible && (
                    <button
                      type="button"
                      onClick={() => onDismissAlert(alert.id)}
                      aria-label="Mark alert read"
                      className="p-1 opacity-75 hover:opacity-100"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </section>
      </div>

      {/* Add / Edit Modal */}
      {editingSlot && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!editingSlot.subject_name.trim()) return;
              onSaveSlot(editingSlot);
              setEditingSlot(null);
            }}
            className="w-full max-w-md bg-surface-card border border-outline-variant rounded-2xl p-6 flex flex-col gap-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-on-surface">
                {isNewSlot ? 'Add Class Slot' : 'Edit Class Slot'}
              </h2>
              <button
                type="button"
                onClick={() => setEditingSlot(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-variant">Day</span>
                <select
                  value={editingSlot.day_of_week}
                  onChange={(e) =>
                    setEditingSlot({ ...editingSlot, day_of_week: Number(e.target.value) })
                  }
                  className="min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface"
                >
                  {[1, 2, 3, 4, 5, 6].map((d) => (
                    <option key={d} value={d}>
                      {DAY_NAMES[d]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-variant">Period</span>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={editingSlot.period_no}
                  onChange={(e) =>
                    setEditingSlot({ ...editingSlot, period_no: Number(e.target.value) })
                  }
                  className="min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface tabular-nums"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-on-surface-variant">Subject</span>
              <select
                value={editingSlot.subject_id}
                onChange={(e) => {
                  const found = subjects.find((s) => s.id === e.target.value);
                  setEditingSlot({
                    ...editingSlot,
                    subject_id: e.target.value,
                    subject_name: found ? found.name : editingSlot.subject_name,
                    room: found?.room ?? editingSlot.room,
                  });
                }}
                className="min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-on-surface-variant">Display Title</span>
              <input
                type="text"
                value={editingSlot.subject_name}
                onChange={(e) => setEditingSlot({ ...editingSlot, subject_name: e.target.value })}
                className="min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface"
                required
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-variant">Start Time</span>
                <input
                  type="text"
                  value={editingSlot.start_time}
                  onChange={(e) => setEditingSlot({ ...editingSlot, start_time: e.target.value })}
                  className="min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-variant">End Time</span>
                <input
                  type="text"
                  value={editingSlot.end_time}
                  onChange={(e) => setEditingSlot({ ...editingSlot, end_time: e.target.value })}
                  className="min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-on-surface-variant">Room / Lab</span>
              <input
                type="text"
                value={editingSlot.room}
                onChange={(e) => setEditingSlot({ ...editingSlot, room: e.target.value })}
                className="min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface"
              />
            </label>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingSlot(null)}
                className="px-4 py-2.5 rounded-xl bg-surface-low border border-outline-variant text-sm font-semibold text-on-surface"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:opacity-90"
              >
                Save Slot
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
