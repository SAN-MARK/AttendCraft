import {
  AttendanceLog,
  AttendStackStoreState,
  LogStatus,
  Subject,
  TimetableSlot,
} from '../types/attendstack';

export const STORAGE_KEY = 'attendstack_store_v2';

export const UNIVERSITIES = [
  'University of Madras',
  'Anna University',
  'Autonomous',
  'Bharathiar University',
  'Other',
];

export const DEGREES = ['BCA', 'B.Sc CS', 'B.Com', 'BBA', 'B.Sc IT', 'MCA'];

export const SUBJECT_COLORS = [
  '#00E5FF',
  '#10B981',
  '#F59E0B',
  '#A855F7',
  '#38BDF8',
  '#FB7185',
];

export const DAY_NAMES: Record<number, string> = {
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
  7: 'Sun',
};

const DEMO_USER_ID = '00000000-0000-0000-0000-000000000001';
const DEMO_SEMESTER_ID = '11111111-1111-1111-1111-111111111104';

const DEMO_SUBJECTS: Subject[] = [
  {
    id: '22222222-2222-2222-2222-222222222201',
    semester_id: DEMO_SEMESTER_ID,
    name: 'Data Structures',
    code: '220C4A',
    weekly_hours: 7,
    color: '#EF4444',
    total_planned_hours: 90,
    faculty: 'Prof. S. Meenakshi',
    room: 'Room 204',
  },
  {
    id: '22222222-2222-2222-2222-222222222202',
    semester_id: DEMO_SEMESTER_ID,
    name: 'Statistics I',
    code: '220S4B',
    weekly_hours: 6,
    color: '#10B981',
    total_planned_hours: 75,
    faculty: 'Dr. R. Karthikeyan',
    room: 'Room 202',
  },
  {
    id: '22222222-2222-2222-2222-222222222203',
    semester_id: DEMO_SEMESTER_ID,
    name: 'Tamil III',
    code: '120L4T',
    weekly_hours: 5,
    color: '#F59E0B',
    total_planned_hours: 65,
    faculty: 'Prof. K. Valliammal',
    room: 'Room 108',
  },
  {
    id: '22222222-2222-2222-2222-222222222204',
    semester_id: DEMO_SEMESTER_ID,
    name: 'General English',
    code: '120E4G',
    weekly_hours: 4,
    color: '#00E5FF',
    total_planned_hours: 55,
    faculty: 'Prof. L. Priya',
    room: 'Room 105',
  },
  {
    id: '22222222-2222-2222-2222-222222222205',
    semester_id: DEMO_SEMESTER_ID,
    name: 'Allied Operating Systems',
    code: '220A4C',
    weekly_hours: 6,
    color: '#A855F7',
    total_planned_hours: 75,
    faculty: 'Prof. V. Arumugam',
    room: 'CS Lab 2',
  },
];

const DEMO_SLOTS: TimetableSlot[] = [
  // Mon (1)
  { id: 'slot-1-1', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[0].id, subject_name: 'Data Structures', day_of_week: 1, period_no: 1, start_time: '09:00', end_time: '09:50', room: 'Room 204' },
  { id: 'slot-1-2', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[1].id, subject_name: 'Statistics I', day_of_week: 1, period_no: 2, start_time: '10:00', end_time: '10:50', room: 'Room 202' },
  { id: 'slot-1-3', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[2].id, subject_name: 'Tamil III', day_of_week: 1, period_no: 3, start_time: '11:15', end_time: '12:05', room: 'Room 108' },
  { id: 'slot-1-4', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[3].id, subject_name: 'General English', day_of_week: 1, period_no: 4, start_time: '12:15', end_time: '13:05', room: 'Room 105' },
  { id: 'slot-1-5', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[4].id, subject_name: 'Allied Operating Systems', day_of_week: 1, period_no: 5, start_time: '13:30', end_time: '14:20', room: 'CS Lab 2' },
  // Tue (2)
  { id: 'slot-2-1', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[1].id, subject_name: 'Statistics I', day_of_week: 2, period_no: 1, start_time: '09:00', end_time: '09:50', room: 'Room 202' },
  { id: 'slot-2-2', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[3].id, subject_name: 'General English', day_of_week: 2, period_no: 2, start_time: '10:00', end_time: '10:50', room: 'Room 105' },
  { id: 'slot-2-3', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[0].id, subject_name: 'Data Structures', day_of_week: 2, period_no: 3, start_time: '11:15', end_time: '12:05', room: 'Room 204' },
  { id: 'slot-2-4', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[2].id, subject_name: 'Tamil III', day_of_week: 2, period_no: 4, start_time: '12:15', end_time: '13:05', room: 'Room 108' },
  { id: 'slot-2-5', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[4].id, subject_name: 'Allied Operating Systems', day_of_week: 2, period_no: 5, start_time: '13:30', end_time: '14:20', room: 'CS Lab 2' },
  // Wed (3)
  { id: 'slot-3-1', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[2].id, subject_name: 'Tamil III', day_of_week: 3, period_no: 1, start_time: '09:00', end_time: '09:50', room: 'Room 108' },
  { id: 'slot-3-2', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[0].id, subject_name: 'Data Structures', day_of_week: 3, period_no: 2, start_time: '10:00', end_time: '10:50', room: 'Room 204' },
  { id: 'slot-3-3', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[0].id, subject_name: 'Data Structures Lab', day_of_week: 3, period_no: 3, start_time: '11:15', end_time: '12:05', room: 'CS Lab 2' },
  { id: 'slot-3-4', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[1].id, subject_name: 'Statistics I', day_of_week: 3, period_no: 4, start_time: '12:15', end_time: '13:05', room: 'Room 202' },
  { id: 'slot-3-5', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[3].id, subject_name: 'General English', day_of_week: 3, period_no: 5, start_time: '13:30', end_time: '14:20', room: 'Room 105' },
  // Thu (4)
  { id: 'slot-4-1', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[3].id, subject_name: 'General English', day_of_week: 4, period_no: 1, start_time: '09:00', end_time: '09:50', room: 'Room 105' },
  { id: 'slot-4-2', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[2].id, subject_name: 'Tamil III', day_of_week: 4, period_no: 2, start_time: '10:00', end_time: '10:50', room: 'Room 108' },
  { id: 'slot-4-3', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[1].id, subject_name: 'Statistics I', day_of_week: 4, period_no: 3, start_time: '11:15', end_time: '12:05', room: 'Room 202' },
  { id: 'slot-4-4', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[0].id, subject_name: 'Data Structures', day_of_week: 4, period_no: 4, start_time: '12:15', end_time: '13:05', room: 'Room 204' },
  { id: 'slot-4-5', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[4].id, subject_name: 'Allied Operating Systems', day_of_week: 4, period_no: 5, start_time: '13:30', end_time: '14:20', room: 'CS Lab 2' },
  // Fri (5)
  { id: 'slot-5-1', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[0].id, subject_name: 'Data Structures', day_of_week: 5, period_no: 1, start_time: '09:00', end_time: '09:50', room: 'Room 204' },
  { id: 'slot-5-2', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[4].id, subject_name: 'Allied Operating Systems', day_of_week: 5, period_no: 2, start_time: '10:00', end_time: '10:50', room: 'CS Lab 2' },
  { id: 'slot-5-3', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[2].id, subject_name: 'Tamil III', day_of_week: 5, period_no: 3, start_time: '11:15', end_time: '12:05', room: 'Room 108' },
  { id: 'slot-5-4', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[1].id, subject_name: 'Statistics I', day_of_week: 5, period_no: 4, start_time: '12:15', end_time: '13:05', room: 'Room 202' },
  { id: 'slot-5-5', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[4].id, subject_name: 'Allied Operating Systems', day_of_week: 5, period_no: 5, start_time: '13:30', end_time: '14:20', room: 'CS Lab 2' },
  // Sat (6)
  { id: 'slot-6-1', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[1].id, subject_name: 'Statistics I', day_of_week: 6, period_no: 1, start_time: '09:00', end_time: '09:50', room: 'Room 202' },
  { id: 'slot-6-2', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[0].id, subject_name: 'Data Structures', day_of_week: 6, period_no: 2, start_time: '10:00', end_time: '10:50', room: 'Room 204' },
  { id: 'slot-6-3', semester_id: DEMO_SEMESTER_ID, subject_id: DEMO_SUBJECTS[4].id, subject_name: 'Allied Operating Systems', day_of_week: 6, period_no: 3, start_time: '11:15', end_time: '12:05', room: 'CS Lab 2' },
];

// Deterministic seeded logs giving ~72.4% overall attendance & realistic 12-day active streak
function buildDemoLogs(): AttendanceLog[] {
  const logs: AttendanceLog[] = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Collect past 35 working days (Mon-Fri) ending yesterday so Today is open to mark!
  const dates: Date[] = [];
  const cursor = new Date(today);
  cursor.setDate(cursor.getDate() - 1);
  while (dates.length < 35) {
    const dow = cursor.getDay();
    if (dow >= 1 && dow <= 5) {
      dates.unshift(new Date(cursor));
    }
    cursor.setDate(cursor.getDate() - 1);
  }

  // Target per subject ratios:
  // Data Structures (~67%), Statistics I (~79%), Tamil III (~74%), General English (~81%), Allied OS (~63%)
  // Overall ~72.4% across 175 conducted hours
  dates.forEach((dt, dayIdx) => {
    const iso = dt.toISOString().slice(0, 10);
    const dow = dt.getDay(); // 1..5
    const daySlots = DEMO_SLOTS.filter((s) => s.day_of_week === dow);

    // Keep the last 12 days free of full-day absences so streak === 12
    const isInRecentStreak = dayIdx >= dates.length - 12;

    daySlots.forEach((slot, periodIdx) => {
      let status: LogStatus = 'present';

      if (dayIdx === 8 && periodIdx < 5) {
        status = 'holiday'; // 1 college holiday
      } else if (!isInRecentStreak) {
        if (dayIdx === 3 || dayIdx === 14) {
          status = 'absent';
        } else if (slot.subject_id === DEMO_SUBJECTS[0].id && dayIdx % 3 === 1) {
          status = 'absent';
        } else if (slot.subject_id === DEMO_SUBJECTS[4].id && dayIdx % 2 === 0) {
          status = 'absent';
        } else if (slot.subject_id === DEMO_SUBJECTS[2].id && dayIdx % 4 === 2) {
          status = 'absent';
        } else if (dayIdx === 11 && periodIdx >= 2) {
          status = 'od';
        } else if (dayIdx === 19 && periodIdx <= 2) {
          status = 'od';
        }
      } else {
        // Recent 12 days: occasional single-period absence in DS/Allied, plus OD on day 28
        if (dayIdx === 28 && (periodIdx === 1 || periodIdx === 4)) {
          status = 'od';
        } else if (slot.subject_id === DEMO_SUBJECTS[0].id && dayIdx % 4 === 0) {
          status = 'absent';
        } else if (slot.subject_id === DEMO_SUBJECTS[4].id && dayIdx % 3 === 1) {
          status = 'absent';
        } else if (slot.subject_id === DEMO_SUBJECTS[2].id && dayIdx === 26) {
          status = 'absent';
        } else if (slot.subject_id === DEMO_SUBJECTS[1].id && dayIdx === 25) {
          status = 'absent';
        }
      }

      logs.push({
        id: `log-${iso}-${slot.period_no}`,
        user_id: DEMO_USER_ID,
        subject_id: slot.subject_id,
        date: iso,
        period_no: slot.period_no,
        hours: 1,
        status,
        note: status === 'od' ? 'Symposium / Dept OD' : '',
        synced: false,
      });
    });
  });

  return logs;
}

export function createDemoState(): AttendStackStoreState {
  const demoLogs = buildDemoLogs();
  return {
    profile: {
      id: DEMO_USER_ID,
      full_name: 'Karthik M',
      register_no: '24BCA1024',
      university: 'University of Madras',
      college: 'PERI College of Arts & Science',
      degree: 'BCA',
      current_semester: 4,
      academic_year: '2026–2027',
      daily_hours: 5,
      working_days: 5,
      target_percentage: 75,
      od_counts_as_present: true,
      fine_rule: { below: 65, fine: 3000 },
    },
    semester: {
      id: DEMO_SEMESTER_ID,
      user_id: DEMO_USER_ID,
      number: 4,
      name: 'Sem 4',
      start_date: '2026-09-15',
      end_date: '2027-02-15',
      is_active: true,
    },
    subjects: DEMO_SUBJECTS,
    timetableSlots: DEMO_SLOTS,
    attendanceLogs: demoLogs,
    odRequests: [
      {
        id: 'od-1',
        user_id: DEMO_USER_ID,
        subject_id: DEMO_SUBJECTS[0].id,
        subject_name: 'Data Structures',
        start_date: '2026-12-18',
        end_date: '2026-12-18',
        reason: 'Inter-Collegiate Coding Symposium at Loyola College',
        letter_text: 'On-Duty permission requested for Symposium participation.',
        status: 'pending',
        created_at: new Date().toISOString(),
      },
    ],
    classRoster: {
      id: 'roster-bca-4',
      owner_id: DEMO_USER_ID,
      class_name: 'II BCA — Sem 4',
      students: [
        { id: 'st-1', roll_no: '24BCA1001', name: 'Abinaya R', status: 'present' },
        { id: 'st-2', roll_no: '24BCA1004', name: 'Aravindhan K', status: 'present' },
        { id: 'st-3', roll_no: '24BCA1009', name: 'Bala Murugan S', status: 'absent' },
        { id: 'st-4', roll_no: '24BCA1012', name: 'Deepika V', status: 'present' },
        { id: 'st-5', roll_no: '24BCA1015', name: 'Dinesh Kumar M', status: 'od' },
        { id: 'st-6', roll_no: '24BCA1018', name: 'Gokulnath P', status: 'present' },
        { id: 'st-7', roll_no: '24BCA1021', name: 'Harini S', status: 'present' },
        { id: 'st-8', roll_no: '24BCA1024', name: 'Karthik M', status: 'present' },
        { id: 'st-9', roll_no: '24BCA1027', name: 'Kavya N', status: 'present' },
        { id: 'st-10', roll_no: '24BCA1030', name: 'Logeshwari T', status: 'absent' },
        { id: 'st-11', roll_no: '24BCA1033', name: 'Manikandan R', status: 'present' },
        { id: 'st-12', roll_no: '24BCA1036', name: 'Naveen Prasad J', status: 'od' },
      ],
    },
    preferences: {
      user_id: DEMO_USER_ID,
      theme: 'dark',
      notify_low_attendance: true,
      notify_class_reminder: true,
      notify_od_deadline: true,
    },
    badges: [
      { id: 'b-1', user_id: DEMO_USER_ID, badge_key: 'streak_10', unlocked_at: '2026-12-20T09:00:00Z' },
      { id: 'b-2', user_id: DEMO_USER_ID, badge_key: 'early_bird', unlocked_at: '2026-12-19T08:45:00Z' },
    ],
    alerts: [
      {
        id: 'al-1',
        user_id: DEMO_USER_ID,
        type: 'info',
        title: 'OD Pending Approval',
        message: 'OD request for Inter-Collegiate Coding Symposium is pending HOD approval.',
        read: false,
        created_at: new Date().toISOString(),
      },
      {
        id: 'al-2',
        user_id: DEMO_USER_ID,
        type: 'success',
        title: '12-Day Streak Active',
        message: 'You logged attendance consistently for 12 college days.',
        read: false,
        created_at: new Date().toISOString(),
      },
    ],
    exports: [
      {
        id: 'exp-1',
        fileName: 'BCA_Sem4_Dec_Register.pdf',
        format: 'pdf',
        dateLabel: '21 Dec',
        sizeLabel: '248 KB',
        category: 'Register',
      },
      {
        id: 'exp-2',
        fileName: 'Symposium_OD_Letter_TA.pdf',
        format: 'pdf',
        dateLabel: '18 Dec',
        sizeLabel: '114 KB',
        category: 'OD Letter',
      },
      {
        id: 'exp-3',
        fileName: 'DataStructures_Lab_CSV.csv',
        format: 'csv',
        dateLabel: '14 Dec',
        sizeLabel: '42 KB',
        category: 'Lab CSV',
      },
    ],
    chatHistory: [
      {
        id: 'chat-init',
        role: 'assistant',
        text: 'Bro, Data Structures-la 68% kitta iruku. Next few classes miss panna fine risk varum. Continuously attend panna 75% safe zone reach aagum!',
        timestamp: 'Just now',
      },
    ],
    earlyBirdLogged: true,
  };
}

export function createEmptySemesterState(existing?: AttendStackStoreState): AttendStackStoreState {
  const base = existing ?? createDemoState();
  return {
    ...base,
    attendanceLogs: [],
    odRequests: [],
    badges: [],
    alerts: [],
    earlyBirdLogged: false,
    chatHistory: [
      {
        id: 'chat-fresh',
        role: 'assistant',
        text: 'Fresh semester started! Mark your daily 5 hours in Today\'s Attendance and I will track your 75% safe buffer.',
        timestamp: 'Just now',
      },
    ],
  };
}

export function loadStoredState(): AttendStackStoreState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDemoState();
    const parsed = JSON.parse(raw) as Partial<AttendStackStoreState>;
    const demo = createDemoState();
    return {
      ...demo,
      ...parsed,
      profile: { ...demo.profile, ...(parsed.profile ?? {}) },
      semester: { ...demo.semester, ...(parsed.semester ?? {}) },
      preferences: { ...demo.preferences, ...(parsed.preferences ?? {}) },
      classRoster: { ...demo.classRoster, ...(parsed.classRoster ?? {}) },
      subjects: Array.isArray(parsed.subjects) && parsed.subjects.length > 0 ? parsed.subjects : demo.subjects,
      timetableSlots: Array.isArray(parsed.timetableSlots) ? parsed.timetableSlots : demo.timetableSlots,
      attendanceLogs: Array.isArray(parsed.attendanceLogs) ? parsed.attendanceLogs : demo.attendanceLogs,
      odRequests: Array.isArray(parsed.odRequests) ? parsed.odRequests : demo.odRequests,
      badges: Array.isArray(parsed.badges) ? parsed.badges : demo.badges,
      alerts: Array.isArray(parsed.alerts) ? parsed.alerts : demo.alerts,
      exports: Array.isArray(parsed.exports) ? parsed.exports : demo.exports,
      chatHistory: Array.isArray(parsed.chatHistory) && parsed.chatHistory.length > 0 ? parsed.chatHistory : demo.chatHistory,
    };
  } catch {
    return createDemoState();
  }
}

export function persistStoredState(state: AttendStackStoreState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}
