import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import {
  AppView,
  AttendanceLog,
  AttendStackStoreState,
  ChatMessage,
  ExportRecord,
  LogStatus,
  OdRequest,
  Profile,
  RosterStudent,
  Semester,
  Subject,
  ThemeMode,
  TimetableSlot,
  UserPreferences,
} from './types/attendstack';
import {
  createDemoState,
  createEmptySemesterState,
  DAY_NAMES,
  loadStoredState,
  persistStoredState,
  SUBJECT_COLORS,
} from './data/seedData';
import {
  calculateAttendanceMetrics,
  computeAttendanceStreak,
} from './lib/attendance';
import { OcrExtractedSlot, OcrExtractedSubject } from './lib/gemini';
import { useTheme } from './context/ThemeContext';
import { AppShell } from './components/layout/AppShell';
import { SPLASH_SESSION_KEY, SplashScreen } from './components/SplashScreen';
import { ToastBanner, ToastMessage } from './components/ui/Primitives';
import { TodaysAttendanceView } from './components/views/TodaysAttendanceView';
import { StackerDashboardView } from './components/views/StackerDashboardView';
import { AIAdvisorView } from './components/views/AIAdvisorView';
import { TimetableAlertsView } from './components/views/TimetableAlertsView';
import { MakerStudioView } from './components/views/MakerStudioView';
import { SemesterReportView } from './components/views/SemesterReportView';
import { AchievementsView } from './components/views/AchievementsView';
import { SetupWizardView } from './components/views/SetupWizardView';
import { SettingsView } from './components/views/SettingsView';

export default function App() {
  const [state, setState] = useState<AttendStackStoreState>(() => loadStoredState());
  const [activeView, setActiveView] = useState<AppView>('today');
  const [focusedAttendanceDate, setFocusedAttendanceDate] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(SPLASH_SESSION_KEY) !== '1';
    } catch {
      return true;
    }
  });

  const { setTheme } = useTheme();

  useEffect(() => {
    persistStoredState(state);
  }, [state]);

  const notify = useCallback((text: string, tone: 'success' | 'warning' | 'info' = 'success') => {
    const id = Date.now();
    setToast({ id, text, tone });
    window.setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, 3400);
  }, []);

  const overall = useMemo(
    () =>
      calculateAttendanceMetrics(state.attendanceLogs, {
        targetPercentage: state.profile.target_percentage,
        odCountsAsPresent: state.profile.od_counts_as_present,
        fineRule: state.profile.fine_rule,
      }),
    [state.attendanceLogs, state.profile],
  );

  const streak = useMemo(
    () => computeAttendanceStreak(state.attendanceLogs),
    [state.attendanceLogs],
  );

  const unreadAlertsCount = useMemo(
    () => state.alerts.filter((a) => !a.read).length,
    [state.alerts],
  );

  const handleNavigate = (view: AppView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenDateInToday = (dateIso: string) => {
    setFocusedAttendanceDate(dateIso);
    setActiveView('today');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveDayLogs = (
    dateIso: string,
    entries: Array<{ subject_id: string; period_no: number; hours: number; status: LogStatus }>,
  ) => {
    const nowHour = new Date().getHours();
    const isEarlyMorning = nowHour < 9;

    const newLogsForDay: AttendanceLog[] = entries.map((entry) => ({
      id: `log-${dateIso}-${entry.period_no}`,
      user_id: state.profile.id,
      subject_id: entry.subject_id,
      date: dateIso,
      period_no: entry.period_no,
      hours: entry.hours,
      status: entry.status,
      note: '',
      synced: true,
    }));

    setState((prev) => {
      const remaining = prev.attendanceLogs.filter((l) => l.date !== dateIso);
      const nextLogs = [...remaining, ...newLogsForDay];

      const nextOverall = calculateAttendanceMetrics(nextLogs, {
        targetPercentage: prev.profile.target_percentage,
        odCountsAsPresent: prev.profile.od_counts_as_present,
        fineRule: prev.profile.fine_rule,
      });

      const nextAlerts = [...prev.alerts];
      if (
        prev.preferences.notify_low_attendance &&
        nextOverall.status !== 'Safe' &&
        !nextAlerts.some((a) => !a.read && a.id === `low-${dateIso}`)
      ) {
        nextAlerts.unshift({
          id: `low-${dateIso}`,
          user_id: prev.profile.id,
          type: nextOverall.status === 'Danger' ? 'danger' : 'warning',
          title: `Overall at ${nextOverall.percent.toFixed(1)}%`,
          message: `Attend next ${nextOverall.classesNeeded} classes to reach ${prev.profile.target_percentage}% safe zone.`,
          read: false,
          created_at: new Date().toISOString(),
        });
      }

      return {
        ...prev,
        attendanceLogs: nextLogs,
        earlyBirdLogged: prev.earlyBirdLogged || isEarlyMorning,
        alerts: nextAlerts.slice(0, 12),
      };
    });

    notify(`Attendance saved for ${dateIso}.`, 'success');
  };

  const handleSaveSlot = (slot: TimetableSlot) => {
    setState((prev) => {
      const exists = prev.timetableSlots.some((s) => s.id === slot.id);
      const nextSlots = exists
        ? prev.timetableSlots.map((s) => (s.id === slot.id ? slot : s))
        : [...prev.timetableSlots, slot];
      return { ...prev, timetableSlots: nextSlots };
    });
    notify(`Saved ${slot.subject_name} (${DAY_NAMES[slot.day_of_week]} P${slot.period_no}).`, 'success');
  };

  const handleDeleteSlot = (slotId: string) => {
    setState((prev) => ({
      ...prev,
      timetableSlots: prev.timetableSlots.filter((s) => s.id !== slotId),
    }));
    notify('Class slot removed.', 'info');
  };

  const handleApplyOcrData = (
    ocrSubjects: OcrExtractedSubject[],
    ocrSlots: OcrExtractedSlot[],
  ) => {
    setState((prev) => {
      const nextSubjects: Subject[] = prev.subjects.map((s) => ({ ...s }));

      ocrSubjects.forEach((os, idx) => {
        const exists = nextSubjects.some(
          (s) =>
            s.name.toLowerCase() === os.name.toLowerCase() ||
            s.code.toLowerCase() === os.code.toLowerCase(),
        );
        if (!exists) {
          nextSubjects.push({
            id: `sub-ocr-${Date.now()}-${idx}`,
            semester_id: prev.semester.id,
            name: os.name,
            code: os.code,
            weekly_hours: os.weekly_hours,
            color: os.color || SUBJECT_COLORS[nextSubjects.length % SUBJECT_COLORS.length],
            total_planned_hours: os.weekly_hours * 15,
            faculty: 'Assigned Faculty',
            room: 'Room 201',
          });
        }
      });

      const nextSlots: TimetableSlot[] = ocrSlots.map((raw, idx) => {
        const cleanName = (raw.subject_name || `Period ${raw.period_no}`).trim();
        let matched = nextSubjects.find(
          (s) =>
            s.name.toLowerCase() === cleanName.toLowerCase() ||
            cleanName.toLowerCase().includes(s.name.toLowerCase()) ||
            s.name.toLowerCase().includes(cleanName.toLowerCase()),
        );

        if (!matched) {
          matched = {
            id: `sub-ocr-slot-${Date.now()}-${idx}`,
            semester_id: prev.semester.id,
            name: cleanName,
            code: `OCR${nextSubjects.length + 1}`,
            weekly_hours: 4,
            color: SUBJECT_COLORS[nextSubjects.length % SUBJECT_COLORS.length],
            total_planned_hours: 60,
            faculty: 'Assigned Faculty',
            room: raw.room || 'Room 201',
          };
          nextSubjects.push(matched);
        }

        return {
          id: `slot-ocr-${raw.day_of_week}-${raw.period_no}-${idx}`,
          semester_id: prev.semester.id,
          subject_id: matched.id,
          subject_name: cleanName,
          day_of_week: raw.day_of_week,
          period_no: raw.period_no,
          start_time: raw.start_time,
          end_time: raw.end_time,
          room: raw.room || matched.room || '',
        };
      });

      return {
        ...prev,
        subjects: nextSubjects,
        timetableSlots: nextSlots.length > 0 ? nextSlots : prev.timetableSlots,
      };
    });
  };

  const handleDismissAlert = (alertId: string) => {
    setState((prev) => ({
      ...prev,
      alerts: prev.alerts.map((a) => (a.id === alertId ? { ...a, read: true } : a)),
    }));
  };

  const handleAddChatMessages = (messages: ChatMessage[]) => {
    setState((prev) => ({
      ...prev,
      chatHistory: [...prev.chatHistory, ...messages],
    }));
  };

  const handleUpdateRosterStatus = (studentId: string, status: RosterStudent['status']) => {
    setState((prev) => ({
      ...prev,
      classRoster: {
        ...prev.classRoster,
        students: prev.classRoster.students.map((st) =>
          st.id === studentId ? { ...st, status } : st,
        ),
      },
    }));
  };

  const handleMarkAllRosterPresent = () => {
    setState((prev) => ({
      ...prev,
      classRoster: {
        ...prev.classRoster,
        students: prev.classRoster.students.map((st) => ({ ...st, status: 'present' })),
      },
    }));
    notify('All students marked Present.', 'success');
  };

  const handleAddRosterStudent = (rollNo: string, name: string) => {
    setState((prev) => ({
      ...prev,
      classRoster: {
        ...prev.classRoster,
        students: [
          ...prev.classRoster.students,
          { id: `st-${Date.now()}`, roll_no: rollNo, name, status: 'present' },
        ],
      },
    }));
    notify(`Added ${name} to class roster.`, 'success');
  };

  const handleUpdateRosterName = (className: string) => {
    setState((prev) => ({
      ...prev,
      classRoster: {
        ...prev.classRoster,
        class_name: className,
      },
    }));
  };

  const handleCreateOdRequest = (req: OdRequest) => {
    setState((prev) => ({
      ...prev,
      odRequests: [req, ...prev.odRequests],
    }));
  };

  const handleAddExport = (record: ExportRecord) => {
    setState((prev) => ({
      ...prev,
      exports: [record, ...prev.exports].slice(0, 20),
    }));
  };

  const handleUpdateProfile = (patch: Partial<Profile>) => {
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...patch },
    }));
  };

  const handleUpdateSemester = (patch: Partial<Semester>) => {
    setState((prev) => ({
      ...prev,
      semester: { ...prev.semester, ...patch },
    }));
  };

  const handleUpdatePreferences = (patch: Partial<UserPreferences>) => {
    setState((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, ...patch },
    }));
  };

  const handleChangeTheme = (mode: ThemeMode) => {
    setTheme(mode);
    setState((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, theme: mode },
    }));
  };

  const handleCompleteSetup = (
    nextProfile: Profile,
    nextSemester: Semester,
    nextSubjects: Subject[],
  ) => {
    setState((prev) => ({
      ...prev,
      profile: nextProfile,
      semester: nextSemester,
      subjects: nextSubjects,
    }));
    notify('Semester setup saved!', 'success');
    handleNavigate('today');
  };

  const handleLoadDemoData = () => {
    const demo = createDemoState();
    setState(demo);
    notify('Loaded Sem 4 BCA demo data (~72% attendance).', 'success');
  };

  const handleResetSemester = () => {
    setState((prev) => createEmptySemesterState(prev));
    notify('Semester attendance logs cleared for a fresh start.', 'info');
  };

  const handleImportState = (next: AttendStackStoreState) => {
    setState(next);
    if (next.preferences?.theme) {
      setTheme(next.preferences.theme);
    }
  };

  return (
    <>
      <AnimatePresence>
        {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}
      </AnimatePresence>

      <AppShell
        activeView={activeView}
        onNavigate={handleNavigate}
        profile={state.profile}
        percent={overall.percent}
        streakDays={streak.currentStreak}
        unreadAlertsCount={unreadAlertsCount}
      >
        <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      {activeView === 'today' && (
        <TodaysAttendanceView
          profile={state.profile}
          semester={state.semester}
          subjects={state.subjects}
          timetableSlots={state.timetableSlots}
          attendanceLogs={state.attendanceLogs}
          focusedDate={focusedAttendanceDate}
          onClearFocusedDate={() => setFocusedAttendanceDate(null)}
          onUpdateSemester={handleUpdateSemester}
          onSaveDayLogs={handleSaveDayLogs}
          onNavigate={handleNavigate}
        />
      )}

      {activeView === 'stacker' && (
        <StackerDashboardView
          profile={state.profile}
          subjects={state.subjects}
          attendanceLogs={state.attendanceLogs}
          streakDays={streak.currentStreak}
          onNavigate={handleNavigate}
        />
      )}

      {activeView === 'advisor' && (
        <AIAdvisorView
          profile={state.profile}
          subjects={state.subjects}
          attendanceLogs={state.attendanceLogs}
          chatHistory={state.chatHistory}
          onAddChatMessages={handleAddChatMessages}
          onNotify={notify}
        />
      )}

      {activeView === 'timetable' && (
        <TimetableAlertsView
          profile={state.profile}
          subjects={state.subjects}
          timetableSlots={state.timetableSlots}
          attendanceLogs={state.attendanceLogs}
          alerts={state.alerts}
          onSaveSlot={handleSaveSlot}
          onDeleteSlot={handleDeleteSlot}
          onApplyOcrData={handleApplyOcrData}
          onDismissAlert={handleDismissAlert}
          onNotify={notify}
        />
      )}

      {activeView === 'maker' && (
        <MakerStudioView
          profile={state.profile}
          semester={state.semester}
          subjects={state.subjects}
          attendanceLogs={state.attendanceLogs}
          odRequests={state.odRequests}
          classRoster={state.classRoster}
          exportsList={state.exports}
          onUpdateRosterStatus={handleUpdateRosterStatus}
          onMarkAllRosterPresent={handleMarkAllRosterPresent}
          onAddRosterStudent={handleAddRosterStudent}
          onUpdateRosterName={handleUpdateRosterName}
          onCreateOdRequest={handleCreateOdRequest}
          onAddExport={handleAddExport}
          onApplyOcrData={handleApplyOcrData}
          onNotify={notify}
        />
      )}

      {activeView === 'report' && (
        <SemesterReportView
          profile={state.profile}
          semester={state.semester}
          subjects={state.subjects}
          attendanceLogs={state.attendanceLogs}
          streakDays={streak.currentStreak}
          onUpdateSemester={handleUpdateSemester}
          onOpenDate={handleOpenDateInToday}
          onAddExport={handleAddExport}
          onNavigate={handleNavigate}
          onNotify={notify}
        />
      )}

      {activeView === 'achievements' && (
        <AchievementsView
          profile={state.profile}
          semester={state.semester}
          subjects={state.subjects}
          attendanceLogs={state.attendanceLogs}
          streakDays={streak.currentStreak}
          bestStreak={streak.bestStreak}
          earlyBirdLogged={state.earlyBirdLogged}
          onNotify={notify}
        />
      )}

      {activeView === 'setup' && (
        <SetupWizardView
          profile={state.profile}
          semester={state.semester}
          subjects={state.subjects}
          onCompleteSetup={handleCompleteSetup}
        />
      )}

      {activeView === 'settings' && (
        <SettingsView
          state={state}
          onChangeTheme={handleChangeTheme}
          onUpdateProfile={handleUpdateProfile}
          onUpdateSemester={handleUpdateSemester}
          onUpdatePreferences={handleUpdatePreferences}
          onLoadDemoData={handleLoadDemoData}
          onImportState={handleImportState}
          onResetSemester={handleResetSemester}
          onNavigate={handleNavigate}
          onNotify={notify}
        />
      )}
    </AppShell>
    </>
  );
}
