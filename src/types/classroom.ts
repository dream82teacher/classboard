export type CheckStatus = 'PENDING' | 'DONE' | 'EXCUSED';

export type PrivacyMode = 'all' | 'done_only' | 'pending_only' | 'count_only';

export type ThemeMode = 'light' | 'dark';

export type ResetCycle = 'daily' | 'weekly' | 'manual';

export interface Student {
  id: string;
  number: number;
  name: string;
  isActive: boolean;
}

export interface ChecklistTab {
  id: string;
  title: string;
  items: string[]; // 1 to 3 sub-items per tab
  resetCycle: ResetCycle;
}

export interface StudentCheckEntry {
  status: CheckStatus;
  itemChecks: boolean[];
  checkedAt?: string;
}

export type TabCheckMap = Record<string, StudentCheckEntry>;

export type ActiveStateMap = Record<string, TabCheckMap>;

export interface ClassroomData {
  className: string;
  pinCode: string;
  themeMode: ThemeMode;
  noticeText: string;
  soundEnabled: boolean;
  privacyMode: PrivacyMode;
  students: Student[];
  tabs: ChecklistTab[];
  activeState: ActiveStateMap;
}

export interface DailyArchive {
  id: string;
  date: string; // YYYY-MM-DD
  tabId: string;
  tabTitle: string;
  itemLabels: string[];
  totalTarget: number;
  doneCount: number;
  excusedCount: number;
  studentStatuses: Record<string, StudentCheckEntry>;
}

export type AttendanceType = 'EXPERIENCE' | 'SICK' | 'UNEXCUSED';

export interface AttendanceRecord {
  id: string;
  studentId: string;
  date: string; // YYYY-MM-DD
  type: AttendanceType;
  note: string;
}

export interface StudentScoreEntry {
  score: number | null;
  note?: string;
}

export interface AssessmentUnit {
  id: string;
  subject: string;
  unitName: string;
  date: string; // YYYY-MM-DD
  maxScore: number;
  order?: number;
  scores: Record<string, StudentScoreEntry>;
}

