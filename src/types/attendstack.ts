export type LogStatus = 'present' | 'absent' | 'od' | 'holiday';

export type ThemeMode = 'light' | 'dark' | 'system';

export type AppView =
  | 'today'
  | 'stacker'
  | 'maker'
  | 'report'
  | 'settings'
  | 'advisor'
  | 'timetable'
  | 'achievements'
  | 'setup';

export type MakerToolId = 'hub' | 'sheet' | 'letter' | 'ocr' | 'roster';

export interface FineRule {
  below: number;
  fine: number;
}

export interface Profile {
  id: string;
  full_name: string;
  register_no: string;
  university: string;
  college: string;
  degree: string;
  current_semester: number;
  academic_year: string;
  daily_hours: number;
  working_days: number;
  target_percentage: number;
  od_counts_as_present: boolean;
  fine_rule: FineRule;
}

export interface Semester {
  id: string;
  user_id: string;
  number: number;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
}

export interface Subject {
  id: string;
  semester_id: string;
  name: string;
  code: string;
  weekly_hours: number;
  color: string;
  total_planned_hours: number;
  faculty?: string;
  room?: string;
}

export interface TimetableSlot {
  id: string;
  semester_id: string;
  subject_id: string;
  subject_name: string;
  day_of_week: number; // 1 = Mon .. 7 = Sun
  period_no: number; // 1 .. 12
  start_time: string;
  end_time: string;
  room: string;
}

export interface AttendanceLog {
  id: string;
  user_id: string;
  subject_id: string;
  date: string; // YYYY-MM-DD
  period_no: number;
  hours: number;
  status: LogStatus;
  note: string;
  synced: boolean;
}

export interface OdRequest {
  id: string;
  user_id: string;
  subject_id: string | null;
  subject_name: string;
  start_date: string;
  end_date: string;
  reason: string;
  letter_text: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
}

export interface RosterStudent {
  id: string;
  roll_no: string;
  name: string;
  status: 'present' | 'absent' | 'od';
}

export interface ClassRoster {
  id: string;
  owner_id: string;
  class_name: string;
  students: RosterStudent[];
}

export interface UserPreferences {
  user_id: string;
  theme: ThemeMode;
  notify_low_attendance: boolean;
  notify_class_reminder: boolean;
  notify_od_deadline: boolean;
}

export interface UserBadge {
  id: string;
  user_id: string;
  badge_key: string;
  unlocked_at: string;
}

export interface AppAlert {
  id: string;
  user_id: string;
  type: 'warning' | 'danger' | 'info' | 'success';
  title: string;
  message: string;
  read: boolean;
  created_at: string;
}

export interface ExportRecord {
  id: string;
  fileName: string;
  format: 'pdf' | 'csv' | 'ics' | 'json' | 'txt' | 'png';
  dateLabel: string;
  sizeLabel: string;
  category: 'Register' | 'OD Letter' | 'Lab CSV' | 'Report' | 'Backup' | 'Progress Card';
  content?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

export interface AttendStackStoreState {
  profile: Profile;
  semester: Semester;
  subjects: Subject[];
  timetableSlots: TimetableSlot[];
  attendanceLogs: AttendanceLog[];
  odRequests: OdRequest[];
  classRoster: ClassRoster;
  preferences: UserPreferences;
  badges: UserBadge[];
  alerts: AppAlert[];
  exports: ExportRecord[];
  chatHistory: ChatMessage[];
  earlyBirdLogged: boolean;
  timetableSourceUrl?: string;
  sharedTimetableId?: string;
}
