import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { onAuthStateChanged, User } from 'firebase/auth';
import { Link2, Check, X } from 'lucide-react';
import {
  AppAlert,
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
import { auth, signInWithGoogle, signOutFirebase } from './lib/firebase';
import {
  deleteTimetableSlotFromCloud,
  ensureUserAndLoadCloudState,
  fetchSharedTimetableById,
  publishSharedTimetable,
  replaceCloudState,
  saveAllRosterPresentToCloud,
  saveAlertReadToCloud,
  saveChatMessagesToCloud,
  saveDayLogsToCloud,
  saveExportRecordToCloud,
  saveOdRequestToCloud,
  saveRosterStudentToCloud,
  saveTimetableSlotToCloud,
  saveWorkspaceSettingsToCloud,
  SharedTimetablePayload,
  syncSubjectsAndSlotsToCloud,
} from './lib/firestoreStore';
import { useTheme } from './context/ThemeContext';
import { AuthGateScreen } from './components/AuthGateScreen';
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

const GUEST_MODE_KEY = 'attendstack_guest_mode';

export default function App() {
  const [state, setState] = useState<AttendStackStoreState>(() => loadStoredState());
  const stateRef = useRef<AttendStackStoreState>(state);
  stateRef.current = state;

  const knownDocKeysRef = useRef<Set<string>>(new Set());
  const loadedUidRef = useRef<string | null>(null);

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

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [guestMode, setGuestMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(GUEST_MODE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [cloudSyncing, setCloudSyncing] = useState<boolean>(false);
  const [pendingSharedTimetable, setPendingSharedTimetable] =
    useState<SharedTimetablePayload | null>(null);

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

  // Listen to Firebase Google Auth state and load user's Firestore workspace
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthReady(true);

      if (!user) {
        loadedUidRef.current = null;
        knownDocKeysRef.current.clear();
        return;
      }

      if (loadedUidRef.current === user.uid) return;
      loadedUidRef.current = user.uid;
      setCloudSyncing(true);
      setAuthError(null);

      try {
        const result = await ensureUserAndLoadCloudState(user, stateRef.current);
        knownDocKeysRef.current = result.knownDocKeys;
        setState(result.state);
        if (result.state.preferences?.theme) {
          setTheme(result.state.preferences.theme);
        }
        notify(
          result.isNewCloudUser
            ? `Cloud workspace created for ${user.displayName || user.email}.`
            : `Synced Firebase data for ${user.displayName || user.email}.`,
          'success',
        );
      } catch (err) {
        loadedUidRef.current = null;
        const msg = err instanceof Error ? err.message : 'Failed to sync Firebase workspace.';
        setAuthError('Unable to sync your Firebase workspace right now.');
        notify(
          msg.includes('permission') ? 'Firebase permission check failed. Check your account verification.' : 'Cloud sync paused; using local cache.',
          'warning',
        );
      } finally {
        setCloudSyncing(false);
      }
    });

    return () => unsubscribe();
  }, [notify, setTheme]);

  // Check ?tt=<shareId> Timetable URL parameter on startup
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shareId = params.get('tt');
    if (!shareId) return;

    let cancelled = false;
    fetchSharedTimetableById(shareId)
      .then((shared) => {
        if (cancelled) return;
        if (shared && shared.slots.length > 0) {
          setPendingSharedTimetable(shared);
        } else {
          notify('Shared timetable URL could not be found.', 'warning');
        }
        // Remove ?tt= from browser URL bar cleanly without reloading
        params.delete('tt');
        const nextQs = params.toString();
        const nextUrl = `${window.location.pathname}${nextQs ? `?${nextQs}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', nextUrl);
      })
      .catch(() => {
        if (!cancelled) {
          notify('Could not open shared timetable URL.', 'warning');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [notify]);

  const runCloudTask = useCallback(
    async (task: () => Promise<void>) => {
      if (!authUser) return;
      setCloudSyncing(true);
      try {
        await task();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Cloud write error';
        notify(
          msg.includes('Quota')
            ? 'Firebase quota reached — saved locally.'
            : 'Saved locally; Firebase sync will retry on next action.',
          'warning',
        );
      } finally {
        setCloudSyncing(false);
      }
    },
    [authUser, notify],
  );

  const handleGoogleSignIn = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
      setGuestMode(false);
      try {
        localStorage.removeItem(GUEST_MODE_KEY);
      } catch {
        // ignore
      }
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      let msg = 'Google Sign-In failed. Please try again.';
      if (code === 'auth/popup-closed-by-user') {
        msg = 'Google Sign-In popup was closed before completing.';
      } else if (code === 'auth/popup-blocked') {
        msg = 'Popup was blocked by your browser. Please allow popups and retry.';
      } else if (code === 'auth/unauthorized-domain') {
        msg = 'This domain is not yet authorized in Firebase Authentication.';
      }
      setAuthError(msg);
      notify(msg, 'warning');
    }
  }, [notify]);

  const handleSignOut = useCallback(async () => {
    try {
      await signOutFirebase();
      knownDocKeysRef.current.clear();
      loadedUidRef.current = null;
      setGuestMode(false);
      try {
        localStorage.removeItem(GUEST_MODE_KEY);
      } catch {
        // ignore
      }
      notify('Signed out of Google account.', 'info');
    } catch {
      notify('Could not sign out right now.', 'warning');
    }
  }, [notify]);

  const handleContinueOffline = useCallback(() => {
    setGuestMode(true);
    try {
      localStorage.setItem(GUEST_MODE_KEY, '1');
    } catch {
      // ignore
    }
  }, []);

  const handleSyncNow = useCallback(() => {
    if (!authUser) {
      void handleGoogleSignIn();
      return;
    }
    void runCloudTask(async () => {
      await replaceCloudState(authUser.uid, knownDocKeysRef.current, stateRef.current);
      notify('All data synced to Firebase Firestore!', 'success');
    });
  }, [authUser, handleGoogleSignIn, notify, runCloudTask]);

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
    const prev = stateRef.current;

    const newLogsForDay: AttendanceLog[] = entries.map((entry) => ({
      id: `log-${dateIso}-${entry.period_no}`,
      user_id: authUser?.uid || prev.profile.id,
      subject_id: entry.subject_id,
      date: dateIso,
      period_no: entry.period_no,
      hours: entry.hours,
      status: entry.status,
      note: '',
      synced: true,
    }));

    const remaining = prev.attendanceLogs.filter((l) => l.date !== dateIso);
    const nextLogs = [...remaining, ...newLogsForDay];

    const nextOverall = calculateAttendanceMetrics(nextLogs, {
      targetPercentage: prev.profile.target_percentage,
      odCountsAsPresent: prev.profile.od_counts_as_present,
      fineRule: prev.profile.fine_rule,
    });

    const nextAlerts: AppAlert[] = [...prev.alerts];
    if (
      prev.preferences.notify_low_attendance &&
      nextOverall.status !== 'Safe' &&
      !nextAlerts.some((a) => !a.read && a.id === `low-${dateIso}`)
    ) {
      nextAlerts.unshift({
        id: `low-${dateIso}`,
        user_id: authUser?.uid || prev.profile.id,
        type: nextOverall.status === 'Danger' ? 'danger' : 'warning',
        title: `Overall at ${nextOverall.percent.toFixed(1)}%`,
        message: `Attend next ${nextOverall.classesNeeded} classes to reach ${prev.profile.target_percentage}% safe zone.`,
        read: false,
        created_at: new Date().toISOString(),
      });
    }

    const nextState: AttendStackStoreState = {
      ...prev,
      attendanceLogs: nextLogs,
      earlyBirdLogged: prev.earlyBirdLogged || isEarlyMorning,
      alerts: nextAlerts.slice(0, 12),
    };

    setState(nextState);
    void runCloudTask(async () => {
      if (!authUser) return;
      await saveDayLogsToCloud(authUser.uid, knownDocKeysRef.current, newLogsForDay);
      if (nextState.earlyBirdLogged !== prev.earlyBirdLogged) {
        await saveWorkspaceSettingsToCloud(authUser.uid, knownDocKeysRef.current, nextState);
      }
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
    void runCloudTask(async () => {
      if (!authUser) return;
      await saveTimetableSlotToCloud(authUser.uid, knownDocKeysRef.current, slot);
    });
    notify(`Saved ${slot.subject_name} (${DAY_NAMES[slot.day_of_week]} P${slot.period_no}).`, 'success');
  };

  const handleDeleteSlot = (slotId: string) => {
    setState((prev) => ({
      ...prev,
      timetableSlots: prev.timetableSlots.filter((s) => s.id !== slotId),
    }));
    void runCloudTask(async () => {
      if (!authUser) return;
      await deleteTimetableSlotFromCloud(authUser.uid, knownDocKeysRef.current, slotId);
    });
    notify('Class slot removed.', 'info');
  };

  const handleApplyOcrData = (
    ocrSubjects: OcrExtractedSubject[],
    ocrSlots: OcrExtractedSlot[],
    sourceUrl?: string,
  ) => {
    const prev = stateRef.current;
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

    const finalSlots = nextSlots.length > 0 ? nextSlots : prev.timetableSlots;
    const finalSlotIds = new Set(finalSlots.map((s) => s.id));
    const removedSlotIds = prev.timetableSlots
      .filter((old) => !finalSlotIds.has(old.id))
      .map((old) => old.id);

    const nextState: AttendStackStoreState = {
      ...prev,
      subjects: nextSubjects,
      timetableSlots: finalSlots,
      timetableSourceUrl: sourceUrl ?? prev.timetableSourceUrl,
    };

    setState(nextState);
    void runCloudTask(async () => {
      if (!authUser) return;
      await syncSubjectsAndSlotsToCloud(
        authUser.uid,
        knownDocKeysRef.current,
        nextSubjects,
        finalSlots,
        removedSlotIds,
      );
      if (sourceUrl) {
        await saveWorkspaceSettingsToCloud(authUser.uid, knownDocKeysRef.current, nextState);
      }
    });
  };

  const handlePublishTimetableUrl = async (): Promise<string | null> => {
    if (!authUser) {
      notify('Sign in with Google first to generate a shareable Timetable URL.', 'warning');
      return null;
    }

    const cur = stateRef.current;
    setCloudSyncing(true);
    try {
      const { shareId, shareUrl } = await publishSharedTimetable(
        authUser.uid,
        cur.profile,
        cur.semester,
        cur.subjects,
        cur.timetableSlots,
        cur.sharedTimetableId,
      );
      const nextState: AttendStackStoreState = {
        ...cur,
        sharedTimetableId: shareId,
        timetableSourceUrl: shareUrl,
      };
      setState(nextState);
      await saveWorkspaceSettingsToCloud(authUser.uid, knownDocKeysRef.current, nextState);
      notify('Shareable Timetable URL published & copied!', 'success');
      return shareUrl;
    } catch {
      notify('Could not publish Timetable URL. Please try again.', 'warning');
      return null;
    } finally {
      setCloudSyncing(false);
    }
  };

  const handleAcceptPendingSharedTimetable = () => {
    if (!pendingSharedTimetable) return;
    const shareUrl = `${window.location.origin}/?tt=${encodeURIComponent(pendingSharedTimetable.shareId)}`;
    handleApplyOcrData(
      pendingSharedTimetable.subjects,
      pendingSharedTimetable.slots,
      shareUrl,
    );
    notify(
      `Imported "${pendingSharedTimetable.title}" (${pendingSharedTimetable.slots.length} periods)!`,
      'success',
    );
    setPendingSharedTimetable(null);
    handleNavigate('timetable');
  };

  const handleDismissAlert = (alertId: string) => {
    setState((prev) => ({
      ...prev,
      alerts: prev.alerts.map((a) => (a.id === alertId ? { ...a, read: true } : a)),
    }));
    void runCloudTask(async () => {
      if (!authUser) return;
      await saveAlertReadToCloud(authUser.uid, knownDocKeysRef.current, alertId);
    });
  };

  const handleAddChatMessages = (messages: ChatMessage[]) => {
    setState((prev) => ({
      ...prev,
      chatHistory: [...prev.chatHistory, ...messages],
    }));
    void runCloudTask(async () => {
      if (!authUser) return;
      await saveChatMessagesToCloud(authUser.uid, knownDocKeysRef.current, messages);
    });
  };

  const handleUpdateRosterStatus = (studentId: string, status: RosterStudent['status']) => {
    const prev = stateRef.current;
    const target = prev.classRoster.students.find((st) => st.id === studentId);
    setState((curr) => ({
      ...curr,
      classRoster: {
        ...curr.classRoster,
        students: curr.classRoster.students.map((st) =>
          st.id === studentId ? { ...st, status } : st,
        ),
      },
    }));
    if (target) {
      void runCloudTask(async () => {
        if (!authUser) return;
        await saveRosterStudentToCloud(authUser.uid, knownDocKeysRef.current, {
          ...target,
          status,
        });
      });
    }
  };

  const handleMarkAllRosterPresent = () => {
    const students = stateRef.current.classRoster.students;
    setState((prev) => ({
      ...prev,
      classRoster: {
        ...prev.classRoster,
        students: prev.classRoster.students.map((st) => ({ ...st, status: 'present' })),
      },
    }));
    void runCloudTask(async () => {
      if (!authUser) return;
      await saveAllRosterPresentToCloud(authUser.uid, knownDocKeysRef.current, students);
    });
    notify('All students marked Present.', 'success');
  };

  const handleAddRosterStudent = (rollNo: string, name: string) => {
    const newStudent: RosterStudent = {
      id: `st-${Date.now()}`,
      roll_no: rollNo,
      name,
      status: 'present',
    };
    setState((prev) => ({
      ...prev,
      classRoster: {
        ...prev.classRoster,
        students: [...prev.classRoster.students, newStudent],
      },
    }));
    void runCloudTask(async () => {
      if (!authUser) return;
      await saveRosterStudentToCloud(authUser.uid, knownDocKeysRef.current, newStudent);
    });
    notify(`Added ${name} to class roster.`, 'success');
  };

  const handleUpdateRosterName = (className: string) => {
    const nextState: AttendStackStoreState = {
      ...stateRef.current,
      classRoster: {
        ...stateRef.current.classRoster,
        class_name: className,
      },
    };
    setState(nextState);
    void runCloudTask(async () => {
      if (!authUser) return;
      await saveWorkspaceSettingsToCloud(authUser.uid, knownDocKeysRef.current, nextState);
    });
  };

  const handleCreateOdRequest = (req: OdRequest) => {
    setState((prev) => ({
      ...prev,
      odRequests: [req, ...prev.odRequests],
    }));
    void runCloudTask(async () => {
      if (!authUser) return;
      await saveOdRequestToCloud(authUser.uid, knownDocKeysRef.current, req);
    });
  };

  const handleAddExport = (record: ExportRecord) => {
    setState((prev) => ({
      ...prev,
      exports: [record, ...prev.exports].slice(0, 20),
    }));
    void runCloudTask(async () => {
      if (!authUser) return;
      await saveExportRecordToCloud(authUser.uid, knownDocKeysRef.current, record);
    });
  };

  const handleUpdateProfile = (patch: Partial<Profile>) => {
    const nextState: AttendStackStoreState = {
      ...stateRef.current,
      profile: { ...stateRef.current.profile, ...patch },
    };
    setState(nextState);
    void runCloudTask(async () => {
      if (!authUser) return;
      await saveWorkspaceSettingsToCloud(authUser.uid, knownDocKeysRef.current, nextState);
    });
  };

  const handleUpdateSemester = (patch: Partial<Semester>) => {
    const nextState: AttendStackStoreState = {
      ...stateRef.current,
      semester: { ...stateRef.current.semester, ...patch },
    };
    setState(nextState);
    void runCloudTask(async () => {
      if (!authUser) return;
      await saveWorkspaceSettingsToCloud(authUser.uid, knownDocKeysRef.current, nextState);
    });
  };

  const handleUpdatePreferences = (patch: Partial<UserPreferences>) => {
    const nextState: AttendStackStoreState = {
      ...stateRef.current,
      preferences: { ...stateRef.current.preferences, ...patch },
    };
    setState(nextState);
    void runCloudTask(async () => {
      if (!authUser) return;
      await saveWorkspaceSettingsToCloud(authUser.uid, knownDocKeysRef.current, nextState);
    });
  };

  const handleChangeTheme = (mode: ThemeMode) => {
    setTheme(mode);
    const nextState: AttendStackStoreState = {
      ...stateRef.current,
      preferences: { ...stateRef.current.preferences, theme: mode },
    };
    setState(nextState);
    void runCloudTask(async () => {
      if (!authUser) return;
      await saveWorkspaceSettingsToCloud(authUser.uid, knownDocKeysRef.current, nextState);
    });
  };

  const handleCompleteSetup = (
    nextProfile: Profile,
    nextSemester: Semester,
    nextSubjects: Subject[],
  ) => {
    const prev = stateRef.current;
    const nextIds = new Set(nextSubjects.map((s) => s.id));
    const removedSubjectIds = prev.subjects
      .filter((old) => !nextIds.has(old.id))
      .map((old) => old.id);

    const nextState: AttendStackStoreState = {
      ...prev,
      profile: nextProfile,
      semester: nextSemester,
      subjects: nextSubjects,
    };
    setState(nextState);
    void runCloudTask(async () => {
      if (!authUser) return;
      await saveWorkspaceSettingsToCloud(authUser.uid, knownDocKeysRef.current, nextState);
      await syncSubjectsAndSlotsToCloud(
        authUser.uid,
        knownDocKeysRef.current,
        nextSubjects,
        nextState.timetableSlots,
        [],
        removedSubjectIds,
      );
    });
    notify('Semester setup saved!', 'success');
    handleNavigate('today');
  };

  const handleLoadDemoData = () => {
    const demo = createDemoState();
    setState(demo);
    void runCloudTask(async () => {
      if (!authUser) return;
      await replaceCloudState(authUser.uid, knownDocKeysRef.current, demo);
    });
    notify('Loaded Sem 4 BCA demo data (~72% attendance).', 'success');
  };

  const handleResetSemester = () => {
    const next = createEmptySemesterState(stateRef.current);
    setState(next);
    void runCloudTask(async () => {
      if (!authUser) return;
      await replaceCloudState(authUser.uid, knownDocKeysRef.current, next);
    });
    notify('Semester attendance logs cleared for a fresh start.', 'info');
  };

  const handleImportState = (next: AttendStackStoreState) => {
    setState(next);
    if (next.preferences?.theme) {
      setTheme(next.preferences.theme);
    }
    void runCloudTask(async () => {
      if (!authUser) return;
      await replaceCloudState(authUser.uid, knownDocKeysRef.current, next);
    });
  };

  const showAuthGate = authReady && !authUser && !guestMode;

  return (
    <>
      <AnimatePresence>
        {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}
      </AnimatePresence>

      {showAuthGate ? (
        <AuthGateScreen
          onGoogleSignIn={handleGoogleSignIn}
          onContinueOffline={handleContinueOffline}
          authError={authError}
        />
      ) : (
        <AppShell
          activeView={activeView}
          onNavigate={handleNavigate}
          profile={state.profile}
          percent={overall.percent}
          streakDays={streak.currentStreak}
          unreadAlertsCount={unreadAlertsCount}
          authUser={authUser}
          cloudSyncing={cloudSyncing}
          onGoogleSignIn={handleGoogleSignIn}
          onSignOut={handleSignOut}
        >
          <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

          {pendingSharedTimetable && (
            <div className="mb-4 bg-primary/10 border border-primary/40 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <Link2 className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-on-surface">
                    Shared Timetable Ready: {pendingSharedTimetable.title}
                  </p>
                  <p className="text-xs text-on-surface-variant">
                    {pendingSharedTimetable.subjects.length} subjects &bull;{' '}
                    {pendingSharedTimetable.slots.length} weekly periods ({pendingSharedTimetable.university})
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAcceptPendingSharedTimetable}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:opacity-90"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Import Timetable</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPendingSharedTimetable(null)}
                  className="min-h-[38px] inline-flex items-center gap-1 px-3 rounded-xl bg-surface-low border border-outline-variant text-xs font-medium text-on-surface-variant hover:text-on-surface"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Dismiss</span>
                </button>
              </div>
            </div>
          )}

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
              timetableSourceUrl={state.timetableSourceUrl}
              sharedTimetableId={state.sharedTimetableId}
              onSaveSlot={handleSaveSlot}
              onDeleteSlot={handleDeleteSlot}
              onApplyOcrData={handleApplyOcrData}
              onPublishTimetableUrl={handlePublishTimetableUrl}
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
              authUser={authUser}
              cloudSyncing={cloudSyncing}
              onGoogleSignIn={handleGoogleSignIn}
              onSignOut={handleSignOut}
              onSyncNow={handleSyncNow}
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
      )}
    </>
  );
}
