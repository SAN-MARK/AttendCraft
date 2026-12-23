import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AppAlert,
  AttendanceLog,
  AttendStackStoreState,
  ChatMessage,
  ExportRecord,
  OdRequest,
  Profile,
  RosterStudent,
  Semester,
  Subject,
  TimetableSlot,
  UserBadge,
  UserPreferences,
} from '../types/attendstack';
import { createDemoState } from '../data/seedData';
import { db, handleFirestoreError, OperationType } from './firebase';

export interface CloudLoadResult {
  state: AttendStackStoreState;
  knownDocKeys: Set<string>;
  isNewCloudUser: boolean;
}

export interface SharedTimetablePayload {
  shareId: string;
  title: string;
  university: string;
  degree: string;
  semesterName: string;
  dailyHours: number;
  subjects: Array<{
    id: string;
    name: string;
    code: string;
    weekly_hours: number;
    color: string;
  }>;
  slots: Array<{
    day_of_week: number;
    period_no: number;
    subject_name: string;
    start_time: string;
    end_time: string;
    room: string;
  }>;
}

export function sanitizeFirestoreId(raw: string, fallback = 'doc'): string {
  const cleaned = String(raw || fallback)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return cleaned.length > 0 ? cleaned : fallback;
}

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val : val == null ? fallback : String(val);
  return s.slice(0, maxLen);
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function sanitizeDateStr(val: unknown, fallback: string): string {
  const s = typeof val === 'string' ? val.trim() : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : fallback;
}

function sanitizeProfile(p: Profile, uid: string): Profile {
  return {
    id: sanitizeFirestoreId(p.id || uid, uid),
    full_name: clampStr(p.full_name || 'Student', 120, 'Student') || 'Student',
    register_no: clampStr(p.register_no ?? '', 40),
    university: clampStr(p.university || 'University of Madras', 120, 'University of Madras') || 'University of Madras',
    college: clampStr(p.college || 'College', 160, 'College') || 'College',
    degree: clampStr(p.degree || 'BCA', 40, 'BCA') || 'BCA',
    current_semester: clampInt(p.current_semester, 1, 12, 4),
    academic_year: clampStr(p.academic_year || '2026-2027', 32, '2026-2027') || '2026-2027',
    daily_hours: clampInt(p.daily_hours, 1, 12, 5),
    working_days: clampInt(p.working_days, 1, 7, 5),
    target_percentage: clampInt(p.target_percentage, 50, 95, 75),
    od_counts_as_present: Boolean(p.od_counts_as_present),
    fine_rule: {
      below: Math.min(100, Math.max(0, Number(p.fine_rule?.below ?? 65) || 65)),
      fine: Math.min(100000, Math.max(0, Number(p.fine_rule?.fine ?? 3000) || 0)),
    },
  };
}

function sanitizeSemester(s: Semester, uid: string): Semester {
  const start = sanitizeDateStr(s.start_date, '2026-09-15');
  const rawEnd = sanitizeDateStr(s.end_date, '2027-02-15');
  return {
    id: sanitizeFirestoreId(s.id || 'sem-active', 'sem-active'),
    user_id: sanitizeFirestoreId(uid, 'user'),
    number: clampInt(s.number, 1, 12, 4),
    name: clampStr(s.name || 'Sem 4', 60, 'Sem 4') || 'Sem 4',
    start_date: start,
    end_date: rawEnd < start ? start : rawEnd,
    is_active: Boolean(s.is_active),
  };
}

function sanitizePreferences(pref: UserPreferences, uid: string): UserPreferences {
  const theme = pref.theme === 'light' || pref.theme === 'dark' || pref.theme === 'system' ? pref.theme : 'dark';
  return {
    user_id: sanitizeFirestoreId(uid, 'user'),
    theme,
    notify_low_attendance: Boolean(pref.notify_low_attendance),
    notify_class_reminder: Boolean(pref.notify_class_reminder),
    notify_od_deadline: Boolean(pref.notify_od_deadline),
  };
}

function buildSettingsPayload(
  uid: string,
  state: AttendStackStoreState,
  includeCreatedAt: boolean,
) {
  const base = {
    ownerId: uid,
    profile: sanitizeProfile(state.profile, uid),
    semester: sanitizeSemester(state.semester, uid),
    preferences: sanitizePreferences(state.preferences, uid),
    classRosterName: clampStr(state.classRoster?.class_name || 'Class Roster', 120),
    timetableSourceUrl: clampStr(state.timetableSourceUrl ?? '', 500),
    sharedTimetableId: clampStr(state.sharedTimetableId ?? '', 128),
    earlyBirdLogged: Boolean(state.earlyBirdLogged),
    updatedAt: serverTimestamp(),
  };
  return includeCreatedAt ? { ...base, createdAt: serverTimestamp() } : base;
}

function buildSubjectPayload(uid: string, sub: Subject, includeCreatedAt: boolean) {
  const id = sanitizeFirestoreId(sub.id, `sub_${Date.now()}`);
  const base = {
    ownerId: uid,
    id,
    semester_id: clampStr(sub.semester_id || 'sem-active', 128) || 'sem-active',
    name: clampStr(sub.name || 'Subject', 120) || 'Subject',
    code: clampStr(sub.code || 'SUB', 32) || 'SUB',
    weekly_hours: clampInt(sub.weekly_hours, 1, 30, 4),
    color: clampStr(sub.color || '#00E5FF', 24) || '#00E5FF',
    total_planned_hours: clampInt(sub.total_planned_hours, 1, 500, 60),
    faculty: clampStr(sub.faculty ?? '', 120),
    room: clampStr(sub.room ?? '', 80),
    updatedAt: serverTimestamp(),
  };
  return { id, data: includeCreatedAt ? { ...base, createdAt: serverTimestamp() } : base };
}

function buildSlotPayload(uid: string, slot: TimetableSlot, includeCreatedAt: boolean) {
  const id = sanitizeFirestoreId(slot.id, `slot_${slot.day_of_week}_${slot.period_no}`);
  const base = {
    ownerId: uid,
    id,
    semester_id: clampStr(slot.semester_id || 'sem-active', 128) || 'sem-active',
    subject_id: clampStr(slot.subject_id || 'sub-1', 128) || 'sub-1',
    subject_name: clampStr(slot.subject_name || 'Class', 120) || 'Class',
    day_of_week: clampInt(slot.day_of_week, 1, 7, 1),
    period_no: clampInt(slot.period_no, 1, 12, 1),
    start_time: clampStr(slot.start_time || '09:00', 16) || '09:00',
    end_time: clampStr(slot.end_time || '09:50', 16) || '09:50',
    room: clampStr(slot.room ?? '', 80),
    updatedAt: serverTimestamp(),
  };
  return { id, data: includeCreatedAt ? { ...base, createdAt: serverTimestamp() } : base };
}

function buildLogPayload(uid: string, log: AttendanceLog, includeCreatedAt: boolean) {
  const id = sanitizeFirestoreId(log.id, `log_${log.date}_${log.period_no}`);
  const status =
    log.status === 'present' || log.status === 'absent' || log.status === 'od' || log.status === 'holiday'
      ? log.status
      : 'present';
  const base = {
    ownerId: uid,
    id,
    user_id: uid,
    subject_id: clampStr(log.subject_id || 'sub-1', 128) || 'sub-1',
    date: sanitizeDateStr(log.date, new Date().toISOString().slice(0, 10)),
    period_no: clampInt(log.period_no, 1, 12, 1),
    hours: clampInt(log.hours, 1, 8, 1),
    status,
    note: clampStr(log.note ?? '', 300),
    synced: true,
    updatedAt: serverTimestamp(),
  };
  return { id, data: includeCreatedAt ? { ...base, createdAt: serverTimestamp() } : base };
}

function buildOdPayload(uid: string, req: OdRequest, includeCreatedAt: boolean) {
  const id = sanitizeFirestoreId(req.id, `od_${Date.now()}`);
  const status = req.status === 'approved' || req.status === 'rejected' ? req.status : 'pending';
  const base = {
    ownerId: uid,
    id,
    user_id: uid,
    subject_id: req.subject_id ? clampStr(req.subject_id, 128) : null,
    subject_name: clampStr(req.subject_name || 'All Subjects', 120) || 'All Subjects',
    start_date: clampStr(req.start_date || '2026-12-01', 16) || '2026-12-01',
    end_date: clampStr(req.end_date || '2026-12-01', 16) || '2026-12-01',
    reason: clampStr(req.reason || 'Official On-Duty', 500) || 'Official On-Duty',
    letter_text: clampStr(req.letter_text || 'On-Duty request', 5000) || 'On-Duty request',
    status,
    created_at: clampStr(req.created_at || new Date().toISOString(), 64) || new Date().toISOString(),
    updatedAt: serverTimestamp(),
  };
  return { id, data: includeCreatedAt ? { ...base, createdAt: serverTimestamp() } : base };
}

function buildRosterStudentPayload(uid: string, st: RosterStudent, includeCreatedAt: boolean) {
  const id = sanitizeFirestoreId(st.id, `st_${Date.now()}`);
  const status = st.status === 'absent' || st.status === 'od' ? st.status : 'present';
  const base = {
    ownerId: uid,
    id,
    roll_no: clampStr(st.roll_no || '24BCA0001', 40) || '24BCA0001',
    name: clampStr(st.name || 'Student', 120) || 'Student',
    status,
    updatedAt: serverTimestamp(),
  };
  return { id, data: includeCreatedAt ? { ...base, createdAt: serverTimestamp() } : base };
}

function buildAlertPayload(uid: string, alert: AppAlert, includeCreatedAt: boolean) {
  const id = sanitizeFirestoreId(alert.id, `al_${Date.now()}`);
  const type =
    alert.type === 'warning' || alert.type === 'danger' || alert.type === 'success'
      ? alert.type
      : 'info';
  const base = {
    ownerId: uid,
    id,
    user_id: uid,
    type,
    title: clampStr(alert.title || 'Alert', 140) || 'Alert',
    message: clampStr(alert.message || 'Check attendance update', 500) || 'Check attendance update',
    read: Boolean(alert.read),
    created_at: clampStr(alert.created_at || new Date().toISOString(), 64) || new Date().toISOString(),
    updatedAt: serverTimestamp(),
  };
  return { id, data: includeCreatedAt ? { ...base, createdAt: serverTimestamp() } : base };
}

function buildExportPayload(uid: string, rec: ExportRecord) {
  const id = sanitizeFirestoreId(rec.id, `exp_${Date.now()}`);
  const format =
    rec.format === 'csv' ||
    rec.format === 'ics' ||
    rec.format === 'json' ||
    rec.format === 'txt' ||
    rec.format === 'png'
      ? rec.format
      : 'pdf';
  return {
    id,
    data: {
      ownerId: uid,
      id,
      fileName: clampStr(rec.fileName || 'Report.pdf', 160) || 'Report.pdf',
      format,
      dateLabel: clampStr(rec.dateLabel || 'Today', 40) || 'Today',
      sizeLabel: clampStr(rec.sizeLabel || '64 KB', 40) || '64 KB',
      category: clampStr(rec.category || 'Report', 40) || 'Report',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
  };
}

function buildBadgePayload(uid: string, badge: UserBadge) {
  const id = sanitizeFirestoreId(badge.id, `badge_${Date.now()}`);
  return {
    id,
    data: {
      ownerId: uid,
      id,
      user_id: uid,
      badge_key: clampStr(badge.badge_key || 'streak', 64) || 'streak',
      unlocked_at: clampStr(badge.unlocked_at || new Date().toISOString(), 64) || new Date().toISOString(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
  };
}

function buildChatPayload(uid: string, msg: ChatMessage) {
  const id = sanitizeFirestoreId(msg.id, `chat_${Date.now()}`);
  return {
    id,
    data: {
      ownerId: uid,
      id,
      role: msg.role === 'user' ? 'user' : 'assistant',
      text: clampStr(msg.text || 'Message', 4000) || 'Message',
      timestamp: clampStr(msg.timestamp || 'Just now', 64) || 'Just now',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
  };
}

async function commitBatchedSets(
  items: Array<{ pathSegments: [string, ...string[]]; data: Record<string, unknown> }>,
) {
  const chunkSize = 380;
  for (let i = 0; i < items.length; i += chunkSize) {
    const batch = writeBatch(db);
    const slice = items.slice(i, i + chunkSize);
    for (const item of slice) {
      const [first, ...rest] = item.pathSegments;
      batch.set(doc(db, first, ...rest), item.data);
    }
    await batch.commit();
  }
}

export async function ensureUserAndLoadCloudState(
  user: User,
  localState: AttendStackStoreState,
): Promise<CloudLoadResult> {
  const uid = sanitizeFirestoreId(user.uid, 'user');
  const knownDocKeys = new Set<string>();

  // 1. Ensure parent user account document exists
  const userPath = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userRef);
    const accountPayload = {
      uid,
      ownerId: uid,
      displayName: clampStr(user.displayName || localState.profile.full_name || 'Student', 120),
      email: clampStr(user.email || 'student@example.com', 254),
      photoURL: clampStr(user.photoURL || '', 500),
      updatedAt: serverTimestamp(),
    };
    if (!userSnap.exists()) {
      await setDoc(userRef, { ...accountPayload, createdAt: serverTimestamp() });
    } else {
      const prev = userSnap.data();
      if (
        prev.displayName !== accountPayload.displayName ||
        prev.email !== accountPayload.email ||
        prev.photoURL !== accountPayload.photoURL
      ) {
        await updateDoc(userRef, {
          displayName: accountPayload.displayName,
          email: accountPayload.email,
          photoURL: accountPayload.photoURL,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }

  // 2. Check workspace/settings
  const settingsPath = `users/${uid}/workspace/settings`;
  let settingsSnap;
  try {
    settingsSnap = await getDoc(doc(db, 'users', uid, 'workspace', 'settings'));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, settingsPath);
  }

  if (!settingsSnap.exists()) {
    // First-time cloud setup: seed once from user's current local state (or personalized demo state)
    const baseState: AttendStackStoreState = {
      ...localState,
      profile: {
        ...localState.profile,
        id: uid,
        full_name:
          localState.profile.full_name === 'Karthik M' && user.displayName
            ? clampStr(user.displayName, 120)
            : localState.profile.full_name,
      },
      semester: { ...localState.semester, user_id: uid },
      preferences: { ...localState.preferences, user_id: uid },
    };

    const writes: Array<{ pathSegments: [string, ...string[]]; data: Record<string, unknown> }> = [];
    writes.push({
      pathSegments: ['users', uid, 'workspace', 'settings'],
      data: buildSettingsPayload(uid, baseState, true),
    });
    knownDocKeys.add('workspace/settings');

    baseState.subjects.slice(0, 40).forEach((s) => {
      const { id, data } = buildSubjectPayload(uid, s, true);
      writes.push({ pathSegments: ['users', uid, 'subjects', id], data });
      knownDocKeys.add(`subjects/${id}`);
    });
    baseState.timetableSlots.slice(0, 90).forEach((sl) => {
      const { id, data } = buildSlotPayload(uid, sl, true);
      writes.push({ pathSegments: ['users', uid, 'timetableSlots', id], data });
      knownDocKeys.add(`timetableSlots/${id}`);
    });
    baseState.attendanceLogs.slice(0, 350).forEach((l) => {
      const { id, data } = buildLogPayload(uid, l, true);
      writes.push({ pathSegments: ['users', uid, 'attendanceLogs', id], data });
      knownDocKeys.add(`attendanceLogs/${id}`);
    });
    baseState.odRequests.slice(0, 30).forEach((r) => {
      const { id, data } = buildOdPayload(uid, r, true);
      writes.push({ pathSegments: ['users', uid, 'odRequests', id], data });
      knownDocKeys.add(`odRequests/${id}`);
    });
    baseState.classRoster.students.slice(0, 100).forEach((st) => {
      const { id, data } = buildRosterStudentPayload(uid, st, true);
      writes.push({ pathSegments: ['users', uid, 'rosterStudents', id], data });
      knownDocKeys.add(`rosterStudents/${id}`);
    });
    baseState.alerts.slice(0, 20).forEach((al) => {
      const { id, data } = buildAlertPayload(uid, al, true);
      writes.push({ pathSegments: ['users', uid, 'alerts', id], data });
      knownDocKeys.add(`alerts/${id}`);
    });
    baseState.exports.slice(0, 20).forEach((ex) => {
      const { id, data } = buildExportPayload(uid, ex);
      writes.push({ pathSegments: ['users', uid, 'exports', id], data });
      knownDocKeys.add(`exports/${id}`);
    });
    baseState.badges.slice(0, 20).forEach((b) => {
      const { id, data } = buildBadgePayload(uid, b);
      writes.push({ pathSegments: ['users', uid, 'badges', id], data });
      knownDocKeys.add(`badges/${id}`);
    });
    baseState.chatHistory.slice(-20).forEach((m) => {
      const { id, data } = buildChatPayload(uid, m);
      writes.push({ pathSegments: ['users', uid, 'chatMessages', id], data });
      knownDocKeys.add(`chatMessages/${id}`);
    });

    try {
      await commitBatchedSets(writes);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, settingsPath);
    }

    return { state: baseState, knownDocKeys, isNewCloudUser: true };
  }

  // 3. Returning cloud user: load bounded subcollections
  knownDocKeys.add('workspace/settings');
  const sData = settingsSnap.data();

  async function listScoped<T>(subcol: string, maxItems: number): Promise<T[]> {
    const colPath = `users/${uid}/${subcol}`;
    try {
      const q = query(
        collection(db, 'users', uid, subcol),
        where('ownerId', '==', uid),
        limit(maxItems),
      );
      const snap = await getDocs(q);
      const out: T[] = [];
      snap.forEach((d) => {
        knownDocKeys.add(`${subcol}/${d.id}`);
        out.push(d.data() as T);
      });
      return out;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, colPath);
    }
  }

  const [
    subjectsRaw,
    slotsRaw,
    logsRaw,
    odRaw,
    rosterRaw,
    alertsRaw,
    exportsRaw,
    badgesRaw,
    chatRaw,
  ] = await Promise.all([
    listScoped<Subject>('subjects', 50),
    listScoped<TimetableSlot>('timetableSlots', 100),
    listScoped<AttendanceLog>('attendanceLogs', 500),
    listScoped<OdRequest>('odRequests', 50),
    listScoped<RosterStudent>('rosterStudents', 120),
    listScoped<AppAlert>('alerts', 30),
    listScoped<ExportRecord>('exports', 30),
    listScoped<UserBadge>('badges', 30),
    listScoped<ChatMessage>('chatMessages', 50),
  ]);

  const demo = createDemoState();
  const state: AttendStackStoreState = {
    profile: (sData.profile as Profile) ?? demo.profile,
    semester: (sData.semester as Semester) ?? demo.semester,
    preferences: (sData.preferences as UserPreferences) ?? demo.preferences,
    subjects: subjectsRaw.length > 0 ? subjectsRaw : demo.subjects,
    timetableSlots: slotsRaw,
    attendanceLogs: logsRaw.sort((a, b) => a.date.localeCompare(b.date) || a.period_no - b.period_no),
    odRequests: odRaw.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))),
    classRoster: {
      id: `roster-${uid}`,
      owner_id: uid,
      class_name: typeof sData.classRosterName === 'string' && sData.classRosterName ? sData.classRosterName : demo.classRoster.class_name,
      students: rosterRaw.sort((a, b) => a.roll_no.localeCompare(b.roll_no)),
    },
    alerts: alertsRaw,
    exports: exportsRaw,
    badges: badgesRaw,
    chatHistory: chatRaw.length > 0 ? chatRaw : demo.chatHistory,
    earlyBirdLogged: Boolean(sData.earlyBirdLogged),
    timetableSourceUrl: typeof sData.timetableSourceUrl === 'string' ? sData.timetableSourceUrl : '',
    sharedTimetableId: typeof sData.sharedTimetableId === 'string' ? sData.sharedTimetableId : '',
  };

  return { state, knownDocKeys, isNewCloudUser: false };
}

export async function saveWorkspaceSettingsToCloud(
  uid: string,
  knownDocKeys: Set<string>,
  state: AttendStackStoreState,
) {
  const path = `users/${uid}/workspace/settings`;
  const ref = doc(db, 'users', uid, 'workspace', 'settings');
  const exists = knownDocKeys.has('workspace/settings');
  try {
    if (exists) {
      const payload = buildSettingsPayload(uid, state, false);
      const { ownerId: _omit, ...updatePatch } = payload;
      await updateDoc(ref, updatePatch);
    } else {
      await setDoc(ref, buildSettingsPayload(uid, state, true));
      knownDocKeys.add('workspace/settings');
    }
  } catch (err) {
    handleFirestoreError(err, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function saveDayLogsToCloud(
  uid: string,
  knownDocKeys: Set<string>,
  logsForDay: AttendanceLog[],
) {
  const path = `users/${uid}/attendanceLogs`;
  try {
    const batch = writeBatch(db);
    for (const log of logsForDay) {
      const docId = sanitizeFirestoreId(log.id, `log_${log.date}_${log.period_no}`);
      const key = `attendanceLogs/${docId}`;
      const ref = doc(db, 'users', uid, 'attendanceLogs', docId);
      if (knownDocKeys.has(key)) {
        const { data } = buildLogPayload(uid, log, false);
        const { ownerId: _o, id: _i, ...patch } = data as Record<string, unknown>;
        batch.update(ref, patch);
      } else {
        const { data } = buildLogPayload(uid, log, true);
        batch.set(ref, data);
        knownDocKeys.add(key);
      }
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveTimetableSlotToCloud(
  uid: string,
  knownDocKeys: Set<string>,
  slot: TimetableSlot,
) {
  const docId = sanitizeFirestoreId(slot.id);
  const path = `users/${uid}/timetableSlots/${docId}`;
  const ref = doc(db, 'users', uid, 'timetableSlots', docId);
  const key = `timetableSlots/${docId}`;
  const exists = knownDocKeys.has(key);
  try {
    if (exists) {
      const { data } = buildSlotPayload(uid, slot, false);
      const { ownerId: _o, id: _i, ...patch } = data as Record<string, unknown>;
      await updateDoc(ref, patch);
    } else {
      const { data } = buildSlotPayload(uid, slot, true);
      await setDoc(ref, data);
      knownDocKeys.add(key);
    }
  } catch (err) {
    handleFirestoreError(err, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteTimetableSlotFromCloud(
  uid: string,
  knownDocKeys: Set<string>,
  slotId: string,
) {
  const docId = sanitizeFirestoreId(slotId);
  const path = `users/${uid}/timetableSlots/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'timetableSlots', docId));
    knownDocKeys.delete(`timetableSlots/${docId}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function syncSubjectsAndSlotsToCloud(
  uid: string,
  knownDocKeys: Set<string>,
  subjects: Subject[],
  slots: TimetableSlot[],
  removedSlotIds: string[] = [],
  removedSubjectIds: string[] = [],
) {
  const path = `users/${uid}/timetableSlots`;
  try {
    const batch = writeBatch(db);
    subjects.slice(0, 40).forEach((sub) => {
      const docId = sanitizeFirestoreId(sub.id);
      const key = `subjects/${docId}`;
      const ref = doc(db, 'users', uid, 'subjects', docId);
      if (knownDocKeys.has(key)) {
        const { data } = buildSubjectPayload(uid, sub, false);
        const { ownerId: _o, id: _i, ...patch } = data as Record<string, unknown>;
        batch.update(ref, patch);
      } else {
        const { data } = buildSubjectPayload(uid, sub, true);
        batch.set(ref, data);
        knownDocKeys.add(key);
      }
    });

    slots.slice(0, 90).forEach((slot) => {
      const docId = sanitizeFirestoreId(slot.id);
      const key = `timetableSlots/${docId}`;
      const ref = doc(db, 'users', uid, 'timetableSlots', docId);
      if (knownDocKeys.has(key)) {
        const { data } = buildSlotPayload(uid, slot, false);
        const { ownerId: _o, id: _i, ...patch } = data as Record<string, unknown>;
        batch.update(ref, patch);
      } else {
        const { data } = buildSlotPayload(uid, slot, true);
        batch.set(ref, data);
        knownDocKeys.add(key);
      }
    });

    removedSlotIds.forEach((rawId) => {
      const docId = sanitizeFirestoreId(rawId);
      if (knownDocKeys.has(`timetableSlots/${docId}`)) {
        batch.delete(doc(db, 'users', uid, 'timetableSlots', docId));
        knownDocKeys.delete(`timetableSlots/${docId}`);
      }
    });

    removedSubjectIds.forEach((rawId) => {
      const docId = sanitizeFirestoreId(rawId);
      if (knownDocKeys.has(`subjects/${docId}`)) {
        batch.delete(doc(db, 'users', uid, 'subjects', docId));
        knownDocKeys.delete(`subjects/${docId}`);
      }
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveOdRequestToCloud(
  uid: string,
  knownDocKeys: Set<string>,
  req: OdRequest,
) {
  const docId = sanitizeFirestoreId(req.id);
  const path = `users/${uid}/odRequests/${docId}`;
  const key = `odRequests/${docId}`;
  try {
    const { data } = buildOdPayload(uid, req, true);
    await setDoc(doc(db, 'users', uid, 'odRequests', docId), data);
    knownDocKeys.add(key);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveRosterStudentToCloud(
  uid: string,
  knownDocKeys: Set<string>,
  student: RosterStudent,
) {
  const docId = sanitizeFirestoreId(student.id);
  const path = `users/${uid}/rosterStudents/${docId}`;
  const key = `rosterStudents/${docId}`;
  const exists = knownDocKeys.has(key);
  try {
    if (exists) {
      const { data } = buildRosterStudentPayload(uid, student, false);
      const { ownerId: _o, id: _i, ...patch } = data as Record<string, unknown>;
      await updateDoc(doc(db, 'users', uid, 'rosterStudents', docId), patch);
    } else {
      const { data } = buildRosterStudentPayload(uid, student, true);
      await setDoc(doc(db, 'users', uid, 'rosterStudents', docId), data);
      knownDocKeys.add(key);
    }
  } catch (err) {
    handleFirestoreError(err, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function saveAllRosterPresentToCloud(
  uid: string,
  knownDocKeys: Set<string>,
  students: RosterStudent[],
) {
  const path = `users/${uid}/rosterStudents`;
  try {
    const batch = writeBatch(db);
    students.slice(0, 120).forEach((st) => {
      const docId = sanitizeFirestoreId(st.id);
      const key = `rosterStudents/${docId}`;
      const ref = doc(db, 'users', uid, 'rosterStudents', docId);
      const updated = { ...st, status: 'present' as const };
      if (knownDocKeys.has(key)) {
        const { data } = buildRosterStudentPayload(uid, updated, false);
        const { ownerId: _o, id: _i, ...patch } = data as Record<string, unknown>;
        batch.update(ref, patch);
      } else {
        const { data } = buildRosterStudentPayload(uid, updated, true);
        batch.set(ref, data);
        knownDocKeys.add(key);
      }
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveAlertReadToCloud(
  uid: string,
  knownDocKeys: Set<string>,
  alertId: string,
) {
  const docId = sanitizeFirestoreId(alertId);
  const path = `users/${uid}/alerts/${docId}`;
  if (!knownDocKeys.has(`alerts/${docId}`)) return;
  try {
    await updateDoc(doc(db, 'users', uid, 'alerts', docId), {
      read: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveExportRecordToCloud(
  uid: string,
  knownDocKeys: Set<string>,
  rec: ExportRecord,
) {
  const { id, data } = buildExportPayload(uid, rec);
  const path = `users/${uid}/exports/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'exports', id), data);
    knownDocKeys.add(`exports/${id}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveChatMessagesToCloud(
  uid: string,
  knownDocKeys: Set<string>,
  messages: ChatMessage[],
) {
  const path = `users/${uid}/chatMessages`;
  try {
    const batch = writeBatch(db);
    messages.forEach((m) => {
      const { id, data } = buildChatPayload(uid, m);
      if (!knownDocKeys.has(`chatMessages/${id}`)) {
        batch.set(doc(db, 'users', uid, 'chatMessages', id), data);
        knownDocKeys.add(`chatMessages/${id}`);
      }
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function replaceCloudState(
  uid: string,
  knownDocKeys: Set<string>,
  nextState: AttendStackStoreState,
) {
  const path = `users/${uid}/workspace/settings`;
  try {
    // Delete previously known logs/alerts/odRequests that aren't in nextState
    const nextLogIds = new Set(nextState.attendanceLogs.map((l) => sanitizeFirestoreId(l.id)));
    const deletePromises: Promise<void>[] = [];
    for (const key of Array.from(knownDocKeys)) {
      if (key.startsWith('attendanceLogs/')) {
        const docId = key.slice('attendanceLogs/'.length);
        if (!nextLogIds.has(docId)) {
          deletePromises.push(deleteDoc(doc(db, 'users', uid, 'attendanceLogs', docId)));
          knownDocKeys.delete(key);
        }
      }
    }
    if (deletePromises.length > 0) {
      await Promise.all(deletePromises);
    }

    await saveWorkspaceSettingsToCloud(uid, knownDocKeys, nextState);
    await syncSubjectsAndSlotsToCloud(uid, knownDocKeys, nextState.subjects, nextState.timetableSlots);

    if (nextState.attendanceLogs.length > 0) {
      const chunkSize = 350;
      for (let i = 0; i < nextState.attendanceLogs.length; i += chunkSize) {
        await saveDayLogsToCloud(uid, knownDocKeys, nextState.attendanceLogs.slice(i, i + chunkSize));
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// --- Shareable Timetable URLs (/sharedTimetables/{shareId}) ---
export async function publishSharedTimetable(
  uid: string,
  profile: Profile,
  semester: Semester,
  subjects: Subject[],
  slots: TimetableSlot[],
  existingShareId?: string,
): Promise<{ shareId: string; shareUrl: string }> {
  const shareId = sanitizeFirestoreId(
    existingShareId && existingShareId.length >= 4
      ? existingShareId
      : `tt_${profile.degree.toLowerCase().replace(/[^a-z0-9]/g, '')}_${uid.slice(0, 6)}_${Date.now().toString(36)}`,
    `tt_${Date.now().toString(36)}`,
  );

  const path = `sharedTimetables/${shareId}`;
  const ref = doc(db, 'sharedTimetables', shareId);

  const cleanSubjects = subjects.slice(0, 25).map((s) => ({
    id: sanitizeFirestoreId(s.id),
    name: clampStr(s.name || 'Subject', 120),
    code: clampStr(s.code || 'SUB', 32),
    weekly_hours: clampInt(s.weekly_hours, 1, 30, 4),
    color: clampStr(s.color || '#00E5FF', 24),
  }));

  const cleanSlots = slots.slice(0, 84).map((sl) => ({
    day_of_week: clampInt(sl.day_of_week, 1, 7, 1),
    period_no: clampInt(sl.period_no, 1, 12, 1),
    subject_name: clampStr(sl.subject_name || 'Class', 120),
    start_time: clampStr(sl.start_time || '09:00', 16),
    end_time: clampStr(sl.end_time || '09:50', 16),
    room: clampStr(sl.room ?? '', 80),
  }));

  const basePayload = {
    ownerId: uid,
    shareId,
    title: clampStr(`${profile.degree} ${semester.name} Timetable`, 120),
    university: clampStr(profile.university || 'University', 120),
    degree: clampStr(profile.degree || 'BCA', 40),
    semesterName: clampStr(semester.name || 'Sem 4', 40),
    dailyHours: clampInt(profile.daily_hours, 1, 12, 5),
    subjects: cleanSubjects,
    slots: cleanSlots,
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists() && existingSnap.data()?.ownerId === uid) {
      const { ownerId: _o, shareId: _s, ...updatePatch } = basePayload;
      await updateDoc(ref, updatePatch);
    } else {
      await setDoc(ref, { ...basePayload, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }

  const shareUrl = `${window.location.origin}/?tt=${encodeURIComponent(shareId)}`;
  return { shareId, shareUrl };
}

export async function fetchSharedTimetableById(
  rawShareId: string,
): Promise<SharedTimetablePayload | null> {
  const shareId = sanitizeFirestoreId(rawShareId, '');
  if (!shareId || shareId.length < 4) return null;
  const path = `sharedTimetables/${shareId}`;
  try {
    const snap = await getDoc(doc(db, 'sharedTimetables', shareId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      shareId: String(d.shareId || shareId),
      title: String(d.title || 'Shared Timetable'),
      university: String(d.university || ''),
      degree: String(d.degree || ''),
      semesterName: String(d.semesterName || ''),
      dailyHours: Number(d.dailyHours) || 5,
      subjects: Array.isArray(d.subjects) ? d.subjects : [],
      slots: Array.isArray(d.slots) ? d.slots : [],
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}
