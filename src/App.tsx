import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BarChart3,
  CalendarDays,
  Check,
  FileSpreadsheet,
  LayoutGrid,
  List,
  Lock,
  Megaphone,
  Moon,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Settings,
  Sun,
  Timer,
  Unlock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import bearMascotImg from './assets/images/mascot_bear_friend_1796722814183.jpg';
import { AttendanceBookView } from './components/AttendanceBookView';
import { CelebrationOverlay } from './components/CelebrationOverlay';
import { ClassroomCompanionPanel } from './components/ClassroomCompanionPanel';
import { ClassroomMascotIcon } from './components/ClassroomMascot';
import { GradeReportView } from './components/GradeReportView';
import { RosterMatrixView } from './components/RosterMatrixView';
import { StudentTile } from './components/StudentTile';
import { TeacherLockModal } from './components/TeacherLockModal';
import { TeacherSettingsModal } from './components/TeacherSettingsModal';
import { formatTimerMMSS, TimerPopover } from './components/TimerPopover';
import {
  playCelebrationSound,
  playCheckSound,
  playExcuseSound,
  playTimerDoneSound,
  playUncheckSound,
} from './lib/audio';
import {
  createSeededSampleArchives,
  DEFAULT_CLASSROOM_DATA,
  formatKoreanDate,
  getTodayDateString,
} from './lib/defaultData';
import {
  auth,
  deleteAssessmentUnitFromCloud,
  deleteAttendanceRecordFromCloud,
  fetchArchivesFromCloud,
  fetchAssessmentsFromCloud,
  fetchAttendanceFromCloud,
  fetchClassroomFromCloud,
  getFriendlyAuthErrorMessage,
  getFriendlyFirestoreErrorMessage,
  makeAttendanceRecordId,
  saveArchiveToCloud,
  saveAssessmentUnitToCloud,
  saveAttendanceRecordToCloud,
  saveClassroomToCloud,
  signInTeacherWithGoogle,
  signOutTeacher,
  testConnection,
} from './lib/firebase';
import type {
  AssessmentUnit,
  AttendanceRecord,
  ClassroomData,
  DailyArchive,
  PrivacyMode,
  StudentCheckEntry,
} from './types/classroom';

const STORAGE_KEY_DATA = 'classboard_data_v3';
const STORAGE_KEY_ARCHIVES = 'classboard_archives_v1';
const STORAGE_KEY_ATTENDANCE = 'classboard_attendance_v1';
const STORAGE_KEY_ASSESSMENTS = 'classboard_assessments_v1';

function loadInitialClassroom(): ClassroomData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DATA);
    if (raw) {
      const parsed = JSON.parse(raw) as ClassroomData;
      if (parsed && Array.isArray(parsed.students) && Array.isArray(parsed.tabs)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to default preset
  }
  return DEFAULT_CLASSROOM_DATA;
}

function loadInitialArchives(initialStudents: ClassroomData['students']): DailyArchive[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ARCHIVES);
    if (raw) {
      const parsed = JSON.parse(raw) as DailyArchive[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Fallback to seeded samples
  }
  return createSeededSampleArchives(initialStudents);
}

function loadInitialAttendance(): AttendanceRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ATTENDANCE);
    if (raw) {
      const parsed = JSON.parse(raw) as AttendanceRecord[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Fallback to empty
  }
  return [];
}

function loadInitialAssessments(): AssessmentUnit[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ASSESSMENTS);
    if (raw) {
      const parsed = JSON.parse(raw) as AssessmentUnit[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Fallback to empty
  }
  return [];
}

function computeGridDimensions(count: number): { cols: number; rows: number } {
  if (count <= 12) return { cols: 4, rows: 3 };
  if (count <= 16) return { cols: 4, rows: 4 };
  if (count <= 20) return { cols: 5, rows: 4 };
  if (count <= 25) return { cols: 5, rows: 5 };
  if (count <= 30) return { cols: 6, rows: 5 };
  if (count <= 36) return { cols: 6, rows: 6 };
  if (count <= 42) return { cols: 7, rows: 6 };
  return { cols: 8, rows: Math.max(6, Math.ceil(count / 8)) };
}

export default function App() {
  const [data, setData] = useState<ClassroomData>(loadInitialClassroom);
  const [archives, setArchives] = useState<DailyArchive[]>(() =>
    loadInitialArchives(loadInitialClassroom().students)
  );
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>(
    loadInitialAttendance
  );
  const [assessments, setAssessments] = useState<AssessmentUnit[]>(
    loadInitialAssessments
  );
  const [activeTabId, setActiveTabId] = useState<string>(
    () => loadInitialClassroom().tabs[0]?.id ?? 'tab_morning'
  );
  const [activeSection, setActiveSection] = useState<
    'checklist' | 'grade_report' | 'attendance'
  >('checklist');
  const [layoutMode, setLayoutMode] = useState<'matrix' | 'grid'>('matrix');

  // Teacher Lock & Modals
  const [teacherUnlocked, setTeacherUnlocked] = useState(false);
  const [lockModalOpen, setLockModalOpen] = useState(false);
  const [pendingActionAfterUnlock, setPendingActionAfterUnlock] = useState<
    (() => void) | null
  >(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialSection, setSettingsInitialSection] = useState<
    'general' | 'roster' | 'tabs'
  >('general');
  const [timerOpen, setTimerOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  // Inline Class Name & Notice editing when unlocked
  const [editingClassName, setEditingClassName] = useState(false);
  const [classNameDraft, setClassNameDraft] = useState(data.className);
  const [editingNotice, setEditingNotice] = useState(false);
  const [noticeDraft, setNoticeDraft] = useState(data.noticeText);

  // Timer state
  const [timerSeconds, setTimerSeconds] = useState(300);
  const [timerInitialSeconds, setTimerInitialSeconds] = useState(300);
  const [timerRunning, setTimerRunning] = useState(false);

  // Celebration banner
  const [showCelebration, setShowCelebration] = useState(false);
  const prevAllDoneRef = useRef(false);

  // Firebase Auth & Sync
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [headerMascotFailed, setHeaderMascotFailed] = useState(false);
  const [isDesktopViewport, setIsDesktopViewport] = useState(
    () => (typeof window !== 'undefined' ? window.innerWidth >= 768 : true)
  );

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => setToastMessage(''), 2600);
  }, []);

  useEffect(() => {
    const onResize = () => setIsDesktopViewport(window.innerWidth >= 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', data.themeMode === 'dark');
  }, [data.themeMode]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_DATA, JSON.stringify(data));
    } catch {
      // Ignore quota exceeded
    }
  }, [data]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_ARCHIVES, JSON.stringify(archives));
    } catch {
      // Ignore
    }
  }, [archives]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY_ATTENDANCE,
        JSON.stringify(attendanceRecords)
      );
    } catch {
      // Ignore
    }
  }, [attendanceRecords]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY_ASSESSMENTS,
        JSON.stringify(assessments)
      );
    } catch {
      // Ignore
    }
  }, [assessments]);

  useEffect(() => {
    if (!data.tabs.some((t) => t.id === activeTabId) && data.tabs.length > 0) {
      setActiveTabId(data.tabs[0].id);
    }
  }, [data.tabs, activeTabId]);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        setIsSyncing(true);
        try {
          const [
            cloudClassroom,
            cloudArchives,
            cloudAttendance,
            cloudAssessments,
          ] = await Promise.all([
            fetchClassroomFromCloud(firebaseUser.uid),
            fetchArchivesFromCloud(firebaseUser.uid),
            fetchAttendanceFromCloud(firebaseUser.uid),
            fetchAssessmentsFromCloud(firebaseUser.uid),
          ]);
          if (cloudClassroom) {
            setData(cloudClassroom);
          } else {
            await saveClassroomToCloud(firebaseUser.uid, data);
          }
          if (cloudArchives.length > 0) {
            setArchives((prev) => {
              const map = new Map<string, DailyArchive>();
              for (const item of prev) map.set(item.id, item);
              for (const item of cloudArchives) map.set(item.id, item);
              return Array.from(map.values()).sort((a, b) =>
                b.date.localeCompare(a.date)
              );
            });
          }
          const cloudAttIds = new Set(cloudAttendance.map((r) => r.id));
          const localOnlyAtt = attendanceRecords.filter(
            (r) => !cloudAttIds.has(r.id)
          );
          if (localOnlyAtt.length > 0) {
            await Promise.all(
              localOnlyAtt.map((r) =>
                saveAttendanceRecordToCloud(firebaseUser.uid, r)
              )
            );
          }
          if (cloudAttendance.length > 0) {
            setAttendanceRecords((prev) => {
              const map = new Map<string, AttendanceRecord>();
              for (const item of prev) map.set(item.id, item);
              for (const item of cloudAttendance) map.set(item.id, item);
              return Array.from(map.values()).sort((a, b) =>
                b.date.localeCompare(a.date)
              );
            });
          }

          const cloudAssessIds = new Set(cloudAssessments.map((u) => u.id));
          const localOnlyAssess = assessments.filter(
            (u) => !cloudAssessIds.has(u.id)
          );
          if (localOnlyAssess.length > 0) {
            await Promise.all(
              localOnlyAssess.map((u) =>
                saveAssessmentUnitToCloud(firebaseUser.uid, u)
              )
            );
          }
          if (cloudAssessments.length > 0) {
            setAssessments((prev) => {
              const map = new Map<string, AssessmentUnit>();
              for (const item of prev) map.set(item.id, item);
              for (const item of cloudAssessments) map.set(item.id, item);
              return Array.from(map.values()).sort((a, b) => {
                const oa = a.order ?? Number.MAX_SAFE_INTEGER;
                const ob = b.order ?? Number.MAX_SAFE_INTEGER;
                if (oa !== ob) return oa - ob;
                return a.date.localeCompare(b.date);
              });
            });
          }
        } catch (err) {
          console.error('Cloud hydration failed:', err);
        } finally {
          setIsSyncing(false);
        }
      }
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    const handle = window.setTimeout(() => {
      setIsSyncing(true);
      saveClassroomToCloud(user.uid, data)
        .catch((err) => console.error('Cloud save error:', err))
        .finally(() => setIsSyncing(false));
    }, 1200);
    return () => window.clearTimeout(handle);
  }, [authReady, user, data]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSeconds((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          playTimerDoneSound(data.soundEnabled);
          showToast('타이머가 종료되었습니다.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, data.soundEnabled, showToast]);

  const currentTab = useMemo(
    () => data.tabs.find((t) => t.id === activeTabId) ?? data.tabs[0],
    [data.tabs, activeTabId]
  );

  const activeStudents = useMemo(
    () => [...data.students].filter((s) => s.isActive).sort((a, b) => a.number - b.number),
    [data.students]
  );

  const getEntryForStudent = useCallback(
    (studentId: string): StudentCheckEntry => {
      const tabMap = data.activeState[currentTab.id] ?? {};
      const existing = tabMap[studentId];
      const itemCount = currentTab.items.length;
      if (!existing) {
        return {
          status: 'PENDING',
          itemChecks: Array(itemCount).fill(false),
        };
      }
      const normalizedChecks = Array.from({ length: itemCount }, (_, i) =>
        Boolean(existing.itemChecks?.[i])
      );
      return {
        ...existing,
        itemChecks: normalizedChecks,
      };
    },
    [data.activeState, currentTab]
  );

  const stats = useMemo(() => {
    let doneCount = 0;
    let excusedCount = 0;
    for (const stu of activeStudents) {
      const entry = getEntryForStudent(stu.id);
      if (entry.status === 'EXCUSED') {
        excusedCount += 1;
      } else if (entry.status === 'DONE') {
        doneCount += 1;
      }
    }
    const totalTarget = Math.max(0, activeStudents.length - excusedCount);
    const percent =
      totalTarget > 0 ? Math.round((doneCount / totalTarget) * 100) : 0;
    return { doneCount, excusedCount, totalTarget, percent };
  }, [activeStudents, getEntryForStudent]);

  useEffect(() => {
    const isAllDone = stats.totalTarget > 0 && stats.doneCount === stats.totalTarget;
    if (isAllDone && !prevAllDoneRef.current) {
      playCelebrationSound(data.soundEnabled);
      setShowCelebration(true);
      const timer = window.setTimeout(() => setShowCelebration(false), 5500);
      prevAllDoneRef.current = true;
      return () => window.clearTimeout(timer);
    }
    if (!isAllDone) {
      prevAllDoneRef.current = false;
      setShowCelebration(false);
    }
  }, [stats.doneCount, stats.totalTarget, data.soundEnabled]);

  const handleSelectTab = (tabId: string) => {
    setShowCelebration(false);
    const targetTab = data.tabs.find((t) => t.id === tabId);
    if (targetTab) {
      const tabMap = data.activeState[tabId] ?? {};
      let done = 0;
      let exc = 0;
      for (const stu of activeStudents) {
        const st = tabMap[stu.id]?.status;
        if (st === 'EXCUSED') exc += 1;
        else if (st === 'DONE') done += 1;
      }
      const target = activeStudents.length - exc;
      prevAllDoneRef.current = target > 0 && done === target;
    }
    setActiveTabId(tabId);
  };

  const handleToggleWhole = (studentId: string) => {
    const entry = getEntryForStudent(studentId);
    const nextDone = entry.status !== 'DONE';
    const itemCount = currentTab.items.length;

    if (nextDone) {
      playCheckSound(data.soundEnabled);
    } else {
      playUncheckSound(data.soundEnabled);
    }

    setData((prev) => ({
      ...prev,
      activeState: {
        ...prev.activeState,
        [currentTab.id]: {
          ...(prev.activeState[currentTab.id] ?? {}),
          [studentId]: {
            status: nextDone ? 'DONE' : 'PENDING',
            itemChecks: Array(itemCount).fill(nextDone),
            checkedAt: nextDone ? new Date().toISOString() : undefined,
          },
        },
      },
    }));
  };

  const handleToggleSubItem = (studentId: string, itemIdx: number) => {
    const entry = getEntryForStudent(studentId);
    if (entry.status === 'EXCUSED') return;

    const nextChecks = [...entry.itemChecks];
    nextChecks[itemIdx] = !nextChecks[itemIdx];
    const allChecked = nextChecks.every(Boolean);

    if (nextChecks[itemIdx]) {
      playCheckSound(data.soundEnabled);
    } else {
      playUncheckSound(data.soundEnabled);
    }

    setData((prev) => ({
      ...prev,
      activeState: {
        ...prev.activeState,
        [currentTab.id]: {
          ...(prev.activeState[currentTab.id] ?? {}),
          [studentId]: {
            status: allChecked ? 'DONE' : 'PENDING',
            itemChecks: nextChecks,
            checkedAt: allChecked ? new Date().toISOString() : undefined,
          },
        },
      },
    }));
  };

  const handleToggleExcused = (studentId: string) => {
    const entry = getEntryForStudent(studentId);
    const nextExcused = entry.status !== 'EXCUSED';
    playExcuseSound(data.soundEnabled);

    setData((prev) => ({
      ...prev,
      activeState: {
        ...prev.activeState,
        [currentTab.id]: {
          ...(prev.activeState[currentTab.id] ?? {}),
          [studentId]: {
            status: nextExcused ? 'EXCUSED' : 'PENDING',
            itemChecks: Array(currentTab.items.length).fill(false),
          },
        },
      },
    }));
  };

  const handleToggleColumnAll = (colIdx: number) => {
    const nonExcused = activeStudents.filter(
      (s) => getEntryForStudent(s.id).status !== 'EXCUSED'
    );
    const allCheckedInCol = nonExcused.every(
      (s) => getEntryForStudent(s.id).itemChecks[colIdx]
    );
    const targetVal = !allCheckedInCol;
    if (targetVal) playCheckSound(data.soundEnabled);
    else playUncheckSound(data.soundEnabled);

    setData((prev) => {
      const nextTabMap = { ...(prev.activeState[currentTab.id] ?? {}) };
      for (const stu of nonExcused) {
        const entry = getEntryForStudent(stu.id);
        const nextChecks = [...entry.itemChecks];
        nextChecks[colIdx] = targetVal;
        const allDone = nextChecks.every(Boolean);
        nextTabMap[stu.id] = {
          status: allDone ? 'DONE' : 'PENDING',
          itemChecks: nextChecks,
          checkedAt: allDone ? new Date().toISOString() : undefined,
        };
      }
      return {
        ...prev,
        activeState: {
          ...prev.activeState,
          [currentTab.id]: nextTabMap,
        },
      };
    });
  };

  const handleAddChecklistItem = (label: string) => {
    if (currentTab.items.length >= 20) return;
    setData((prev) => ({
      ...prev,
      tabs: prev.tabs.map((t) =>
        t.id === currentTab.id
          ? { ...t, items: [...t.items, label.slice(0, 30)] }
          : t
      ),
    }));
    showToast(`"${label}" 체크리스트 항목이 추가되었습니다.`);
  };

  const handleRenameChecklistItem = (itemIdx: number, label: string) => {
    setData((prev) => ({
      ...prev,
      tabs: prev.tabs.map((t) => {
        if (t.id !== currentTab.id) return t;
        const nextItems = [...t.items];
        nextItems[itemIdx] = label.slice(0, 30);
        return { ...t, items: nextItems };
      }),
    }));
  };

  const handleRemoveChecklistItem = (itemIdx: number) => {
    if (currentTab.items.length <= 1) return;
    setData((prev) => {
      const nextTabs = prev.tabs.map((t) =>
        t.id === currentTab.id
          ? { ...t, items: t.items.filter((_, idx) => idx !== itemIdx) }
          : t
      );
      const nextTabMap: Record<string, StudentCheckEntry> = {};
      const oldMap = prev.activeState[currentTab.id] ?? {};
      for (const [sid, entry] of Object.entries(oldMap)) {
        const nextChecks = entry.itemChecks.filter((_, idx) => idx !== itemIdx);
        nextTabMap[sid] = {
          ...entry,
          itemChecks: nextChecks,
          status:
            entry.status === 'EXCUSED'
              ? 'EXCUSED'
              : nextChecks.every(Boolean)
                ? 'DONE'
                : 'PENDING',
        };
      }
      return {
        ...prev,
        tabs: nextTabs,
        activeState: {
          ...prev.activeState,
          [currentTab.id]: nextTabMap,
        },
      };
    });
  };

  const handleRenameStudent = (studentId: string, newName: string) => {
    setData((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        s.id === studentId ? { ...s, name: newName.slice(0, 30) } : s
      ),
    }));
  };

  const handleSaveAttendanceRecords = (
    items: Array<Omit<AttendanceRecord, 'id'>>
  ) => {
    const built: AttendanceRecord[] = items.map((item) => ({
      ...item,
      id: makeAttendanceRecordId(item.date, item.studentId),
    }));

    setAttendanceRecords((prev) => {
      const map = new Map<string, AttendanceRecord>();
      for (const rec of prev) map.set(rec.id, rec);
      for (const rec of built) map.set(rec.id, rec);
      return Array.from(map.values()).sort((a, b) =>
        b.date.localeCompare(a.date)
      );
    });

    if (user) {
      setIsSyncing(true);
      Promise.all(built.map((rec) => saveAttendanceRecordToCloud(user.uid, rec)))
        .catch((err) => console.error('Attendance save error:', err))
        .finally(() => setIsSyncing(false));
    }

    showToast(
      built.length > 1
        ? `${built.length}일치 출결 기록이 저장되었습니다.`
        : '출결 기록이 저장되었습니다.'
    );
  };

  const handleDeleteAttendanceRecord = (recordId: string) => {
    setAttendanceRecords((prev) => prev.filter((r) => r.id !== recordId));
    if (user) {
      setIsSyncing(true);
      deleteAttendanceRecordFromCloud(user.uid, recordId)
        .catch((err) => console.error('Attendance delete error:', err))
        .finally(() => setIsSyncing(false));
    }
    showToast('출결 기록이 삭제되었습니다.');
  };

  const handleSaveAssessmentUnit = (
    unit: AssessmentUnit,
    options?: { silent?: boolean }
  ) => {
    setAssessments((prev) => {
      const map = new Map<string, AssessmentUnit>();
      for (const item of prev) map.set(item.id, item);
      map.set(unit.id, unit);
      return Array.from(map.values()).sort((a, b) => {
        const oa = a.order ?? Number.MAX_SAFE_INTEGER;
        const ob = b.order ?? Number.MAX_SAFE_INTEGER;
        if (oa !== ob) return oa - ob;
        return a.date.localeCompare(b.date);
      });
    });

    if (user) {
      setIsSyncing(true);
      saveAssessmentUnitToCloud(user.uid, unit)
        .catch((err) => console.error('Assessment save error:', err))
        .finally(() => setIsSyncing(false));
    }

    if (!options?.silent) {
      showToast(`"${unit.subject} · ${unit.unitName}" 평가가 저장되었습니다.`);
    }
  };

  const handleReorderAssessmentUnits = (updatedUnits: AssessmentUnit[]) => {
    const prevMap = new Map(assessments.map((u) => [u.id, u]));
    const changedUnits = updatedUnits.filter(
      (u) => prevMap.get(u.id)?.order !== u.order
    );

    setAssessments(updatedUnits);

    if (user && changedUnits.length > 0) {
      setIsSyncing(true);
      Promise.all(
        changedUnits.map((u) => saveAssessmentUnitToCloud(user.uid, u))
      )
        .catch((err) => console.error('Assessment reorder error:', err))
        .finally(() => setIsSyncing(false));
    }

    showToast('평가 가로항목 순서가 변경되었습니다.');
  };

  const handleDeleteAssessmentUnit = (unitId: string) => {
    setAssessments((prev) => prev.filter((u) => u.id !== unitId));
    if (user) {
      setIsSyncing(true);
      deleteAssessmentUnitFromCloud(user.uid, unitId)
        .catch((err) => console.error('Assessment delete error:', err))
        .finally(() => setIsSyncing(false));
    }
    showToast('평가 기록이 삭제되었습니다.');
  };

  const requireTeacherUnlock = (action: () => void) => {
    if (teacherUnlocked) {
      action();
    } else {
      setPendingActionAfterUnlock(() => action);
      setLockModalOpen(true);
    }
  };

  const openSettingsAt = (sec: 'general' | 'roster' | 'tabs') => {
    requireTeacherUnlock(() => {
      setSettingsInitialSection(sec);
      setSettingsOpen(true);
    });
  };

  const openGradeReport = () => {
    requireTeacherUnlock(() => {
      setActiveSection('grade_report');
    });
  };

  const openAttendanceBook = () => {
    requireTeacherUnlock(() => {
      setActiveSection('attendance');
    });
  };

  const buildArchivesForTabs = (tabsToArchive: ClassroomData['tabs']) => {
    const today = getTodayDateString();
    const newArchives: DailyArchive[] = [];

    for (const tab of tabsToArchive) {
      const tabMap = data.activeState[tab.id] ?? {};
      const studentStatuses: Record<string, StudentCheckEntry> = {};
      let doneCount = 0;
      let excusedCount = 0;

      for (const stu of activeStudents) {
        const raw = tabMap[stu.id];
        const entry: StudentCheckEntry = raw
          ? {
              status: raw.status,
              itemChecks: Array.from({ length: tab.items.length }, (_, i) =>
                Boolean(raw.itemChecks?.[i])
              ),
              ...(raw.checkedAt ? { checkedAt: raw.checkedAt } : {}),
            }
          : {
              status: 'PENDING',
              itemChecks: Array(tab.items.length).fill(false),
            };

        studentStatuses[stu.id] = entry;
        if (entry.status === 'EXCUSED') excusedCount += 1;
        else if (entry.status === 'DONE') doneCount += 1;
      }

      newArchives.push({
        id: `${today}__${tab.id}`,
        date: today,
        tabId: tab.id,
        tabTitle: tab.title,
        itemLabels: tab.items,
        totalTarget: Math.max(0, activeStudents.length - excusedCount),
        doneCount,
        excusedCount,
        studentStatuses,
      });
    }

    return newArchives;
  };

  const handleSaveSnapshotOnly = async () => {
    const newArchives = buildArchivesForTabs(data.tabs);

    setArchives((prev) => {
      const map = new Map<string, DailyArchive>();
      for (const item of prev) map.set(item.id, item);
      for (const item of newArchives) map.set(item.id, item);
      return Array.from(map.values()).sort((a, b) =>
        b.date.localeCompare(a.date)
      );
    });

    try {
      localStorage.setItem(STORAGE_KEY_DATA, JSON.stringify(data));
      localStorage.setItem(STORAGE_KEY_ATTENDANCE, JSON.stringify(attendanceRecords));
      localStorage.setItem(STORAGE_KEY_ASSESSMENTS, JSON.stringify(assessments));
    } catch {
      // Ignore quota exceeded
    }

    if (user) {
      setIsSyncing(true);
      try {
        await saveClassroomToCloud(user.uid, data);
        await Promise.all(
          newArchives.map((a) => saveArchiveToCloud(user.uid, a))
        );
        showToast('현재 기록이 기기와 클라우드에 모두 저장되었습니다.');
      } catch (err) {
        console.error('Manual cloud save failed:', err);
        showToast('이 기기에 저장되었습니다. (클라우드 동기화는 실패했습니다)');
      } finally {
        setIsSyncing(false);
      }
      return;
    }

    showToast('오늘의 학급 체크 기록이 안전하게 저장되었습니다.');
  };

  const handleResetOnly = (scope: 'current' | 'all') => {
    setData((prev) => {
      if (scope === 'all') {
        return { ...prev, activeState: {} };
      }
      const nextActiveState = { ...prev.activeState };
      delete nextActiveState[currentTab.id];
      return { ...prev, activeState: nextActiveState };
    });

    prevAllDoneRef.current = false;
    setShowCelebration(false);
    setResetConfirmOpen(false);
    showToast(
      scope === 'all'
        ? '모든 탭의 체크 표시가 초기화되었습니다.'
        : `"${currentTab.title}" 체크 표시가 초기화되었습니다.`
    );
  };

  const handleForceCloudUpload = async (): Promise<string | null> => {
    if (!user) return 'Google 계정 연결이 필요합니다.';
    setIsSyncing(true);
    try {
      await saveClassroomToCloud(user.uid, data);
      await Promise.all([
        ...archives.map((a) => saveArchiveToCloud(user.uid, a)),
        ...attendanceRecords.map((r) => saveAttendanceRecordToCloud(user.uid, r)),
        ...assessments.map((u) => saveAssessmentUnitToCloud(user.uid, u)),
      ]);
      showToast('현재 기기의 모든 학급·출석부·평가 자료를 클라우드에 올렸습니다.');
      return null;
    } catch (err) {
      console.error('Force cloud upload error:', err);
      const msg = getFriendlyFirestoreErrorMessage(err);
      showToast(msg);
      return msg;
    } finally {
      setIsSyncing(false);
    }
  };

  const handleForceCloudDownload = async (): Promise<string | null> => {
    if (!user) return 'Google 계정 연결이 필요합니다.';
    setIsSyncing(true);
    try {
      const [
        cloudClassroom,
        cloudArchives,
        cloudAttendance,
        cloudAssessments,
      ] = await Promise.all([
        fetchClassroomFromCloud(user.uid),
        fetchArchivesFromCloud(user.uid),
        fetchAttendanceFromCloud(user.uid),
        fetchAssessmentsFromCloud(user.uid),
      ]);
      if (cloudClassroom) setData(cloudClassroom);
      if (cloudArchives.length > 0) setArchives(cloudArchives);
      setAttendanceRecords(cloudAttendance);
      setAssessments(cloudAssessments);
      showToast('클라우드에 저장된 최신 자료를 불러왔습니다.');
      return null;
    } catch (err) {
      console.error('Force cloud download error:', err);
      const msg = getFriendlyFirestoreErrorMessage(err);
      showToast(msg);
      return msg;
    } finally {
      setIsSyncing(false);
    }
  };

  const handleExportBackupJson = () => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      data,
      archives,
      attendanceRecords,
      assessments,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${data.className}_학급전체백업_${getTodayDateString()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('전체 백업 파일(.json)이 다운로드되었습니다.');
  };

  const handleImportBackupJson = async (file: File): Promise<string | null> => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        data?: ClassroomData;
        archives?: DailyArchive[];
        attendanceRecords?: AttendanceRecord[];
        assessments?: AssessmentUnit[];
      };
      if (
        !parsed ||
        !parsed.data ||
        !Array.isArray(parsed.data.students) ||
        !Array.isArray(parsed.data.tabs)
      ) {
        return '올바른 클래스보드 백업 파일(.json)이 아닙니다.';
      }
      setData(parsed.data);
      if (Array.isArray(parsed.archives)) setArchives(parsed.archives);
      if (Array.isArray(parsed.attendanceRecords)) {
        setAttendanceRecords(parsed.attendanceRecords);
      }
      if (Array.isArray(parsed.assessments)) setAssessments(parsed.assessments);

      if (user) {
        setIsSyncing(true);
        try {
          await saveClassroomToCloud(user.uid, parsed.data);
          await Promise.all([
            ...(Array.isArray(parsed.archives)
              ? parsed.archives.map((a) => saveArchiveToCloud(user.uid, a))
              : []),
            ...(Array.isArray(parsed.attendanceRecords)
              ? parsed.attendanceRecords.map((r) =>
                  saveAttendanceRecordToCloud(user.uid, r)
                )
              : []),
            ...(Array.isArray(parsed.assessments)
              ? parsed.assessments.map((u) =>
                  saveAssessmentUnitToCloud(user.uid, u)
                )
              : []),
          ]);
        } finally {
          setIsSyncing(false);
        }
      }

      showToast('백업 파일에서 학급·출석부·평가 자료를 모두 복원했습니다.');
      return null;
    } catch {
      return '백업 파일을 읽는 중 오류가 발생했습니다.';
    }
  };

  const visibleStudents = useMemo(() => {
    if (data.privacyMode === 'pending_only') {
      return activeStudents.filter(
        (stu) => getEntryForStudent(stu.id).status === 'PENDING'
      );
    }
    return activeStudents;
  }, [activeStudents, data.privacyMode, getEntryForStudent]);

  const gridDims = useMemo(
    () => computeGridDimensions(visibleStudents.length),
    [visibleStudents.length]
  );

  const isCompactTile = visibleStudents.length > 25;

  const privacyOptions: { id: PrivacyMode; label: string }[] = [
    { id: 'all', label: '전체 보기' },
    { id: 'done_only', label: '완료 강조' },
    { id: 'pending_only', label: '미완료만' },
    { id: 'count_only', label: '인원수만' },
  ];

  const todayFormatted = useMemo(() => formatKoreanDate(new Date()), []);

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#FFFBF2] dark:bg-[#131726] text-slate-900 dark:text-slate-100 transition-colors">
      {/* 1. Top Bar */}
      <header className="h-12 md:h-14 px-4 md:px-5 border-b-2 border-[#EFE2CD] dark:border-[#2A324B] bg-white dark:bg-[#192033] flex items-center justify-between gap-4 md:gap-6 shrink-0">
        {/* Zone 1: Mascot + Editable Class Name (학년 반) & Date */}
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          <div className="w-9 h-9 md:w-10 md:h-10 rounded-2xl border-2 border-amber-200 dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
            {!headerMascotFailed ? (
              <img
                src={bearMascotImg}
                alt="연필을 든 귀여운 곰돌이 학급 친구"
                referrerPolicy="no-referrer"
                onError={() => setHeaderMascotFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <ClassroomMascotIcon className="w-8 h-8" />
            )}
          </div>
          {editingClassName ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = classNameDraft.trim().slice(0, 60);
                if (trimmed) {
                  setData((prev) => ({ ...prev, className: trimmed }));
                }
                setEditingClassName(false);
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                autoFocus
                value={classNameDraft}
                maxLength={60}
                onChange={(e) => setClassNameDraft(e.target.value)}
                onBlur={() => {
                  const trimmed = classNameDraft.trim().slice(0, 60);
                  if (trimmed) {
                    setData((prev) => ({ ...prev, className: trimmed }));
                  }
                  setEditingClassName(false);
                }}
                className="w-36 px-2.5 py-1 rounded-xl border border-orange-400 bg-white dark:bg-slate-900 text-sm font-bold text-slate-900 dark:text-slate-100"
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (teacherUnlocked) {
                  setClassNameDraft(data.className);
                  setEditingClassName(true);
                } else {
                  openSettingsAt('general');
                }
              }}
              title="학년·반 수정"
              className="group inline-flex items-center gap-1.5 font-display text-xl md:text-2xl font-normal tracking-tight text-amber-950 dark:text-amber-100 hover:text-orange-600 dark:hover:text-orange-400 whitespace-nowrap"
            >
              <span>{data.className}</span>
              <Pencil className="w-3.5 h-3.5 text-amber-400 opacity-0 group-hover:opacity-100 transition-opacity" />
            </button>
          )}
          <span
            aria-hidden="true"
            className="text-amber-300 dark:text-slate-700 hidden sm:inline"
          >
            ·
          </span>
          <span className="text-xs md:text-sm font-semibold text-amber-900/60 dark:text-slate-400 whitespace-nowrap hidden sm:inline">
            {todayFormatted}
          </span>
        </div>

        {/* Zone 2: Checklist Tabs + 평가 & 출석부 Tabs */}
        <nav
          aria-label="학급 메뉴 탭"
          className="flex items-center gap-1 p-1 rounded-2xl bg-[#FFF4E0] dark:bg-[#131726] border border-[#EFE2CD] dark:border-[#2A324B] overflow-x-auto max-w-full"
        >
          {data.tabs.map((tab) => {
            const active =
              activeSection === 'checklist' && tab.id === currentTab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveSection('checklist');
                  handleSelectTab(tab.id);
                }}
                className={`px-3 md:px-3.5 py-1.5 rounded-xl font-display text-sm md:text-base transition-all whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-orange-500 text-white shadow-xs'
                    : 'text-amber-900/75 dark:text-slate-300 hover:text-amber-950 dark:hover:text-white'
                }`}
              >
                {tab.title}
              </button>
            );
          })}
          {teacherUnlocked && (
            <button
              type="button"
              onClick={() => openSettingsAt('tabs')}
              aria-label="새 체크리스트 탭 추가"
              className="p-1.5 rounded-xl text-amber-700 hover:text-orange-600 hover:bg-white dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
            </button>
          )}

          <span
            aria-hidden="true"
            className="w-px h-5 bg-amber-200/80 dark:bg-slate-700 mx-0.5 shrink-0"
          />

          <button
            type="button"
            onClick={openGradeReport}
            className={`inline-flex items-center gap-1 px-3 md:px-3.5 py-1.5 rounded-xl font-display text-sm md:text-base transition-all whitespace-nowrap shrink-0 ${
              activeSection === 'grade_report' && teacherUnlocked
                ? 'bg-orange-500 text-white shadow-xs'
                : 'text-amber-900/75 dark:text-slate-300 hover:text-amber-950 dark:hover:text-white'
            }`}
          >
            {!teacherUnlocked && <Lock className="w-3.5 h-3.5 opacity-65" />}
            <BarChart3 className="w-4 h-4" />
            <span>평가 누적 리포트</span>
          </button>

          <button
            type="button"
            onClick={openAttendanceBook}
            className={`inline-flex items-center gap-1 px-3 md:px-3.5 py-1.5 rounded-xl font-display text-sm md:text-base transition-all whitespace-nowrap shrink-0 ${
              activeSection === 'attendance' && teacherUnlocked
                ? 'bg-orange-500 text-white shadow-xs'
                : 'text-amber-900/75 dark:text-slate-300 hover:text-amber-950 dark:hover:text-white'
            }`}
          >
            {!teacherUnlocked && <Lock className="w-3.5 h-3.5 opacity-65" />}
            <CalendarDays className="w-4 h-4" />
            <span>출석부</span>
          </button>
        </nav>

        {/* Zone 3: Teacher Lock / Settings */}
        <div className="flex items-center gap-2 shrink-0">
          {teacherUnlocked ? (
            <>
              <button
                type="button"
                onClick={() => openSettingsAt('roster')}
                className="hidden lg:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#EFE2CD] dark:border-slate-700 bg-[#FFF9EE] dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-slate-700 text-amber-950 dark:text-slate-200 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>명단·엑셀</span>
              </button>
              <button
                type="button"
                onClick={() => openSettingsAt('general')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs md:text-sm font-bold transition-colors whitespace-nowrap shrink-0"
              >
                <Settings className="w-4 h-4" />
                <span>학급 설정</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTeacherUnlocked(false);
                  setEditingNotice(false);
                  setEditingClassName(false);
                  if (activeSection !== 'checklist') {
                    setActiveSection('checklist');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#EFE2CD] dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs md:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Unlock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span className="hidden sm:inline">잠그기</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setPendingActionAfterUnlock(() => () => {
                  setSettingsInitialSection('general');
                  setSettingsOpen(true);
                });
                setLockModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#EFE2CD] dark:border-slate-700 bg-[#FFF9EE] dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-slate-700 text-amber-950 dark:text-slate-100 text-xs md:text-sm font-bold transition-colors whitespace-nowrap shrink-0"
            >
              <Lock className="w-4 h-4 text-amber-700 dark:text-slate-400" />
              <span>선생님 설정</span>
            </button>
          )}
        </div>
      </header>

      {/* 2. Announcement & Live Progress Strip (Checklist view only) */}
      {(activeSection === 'checklist' || !teacherUnlocked) && (
        <div className="px-4 md:px-5 py-1.5 border-b border-[#EFE2CD] dark:border-[#2A324B] bg-[#FFF8EB]/85 dark:bg-[#161B2E] flex flex-wrap items-center justify-between gap-3 shrink-0">
        {/* Left: Notice Banner + Active Timer */}
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <Megaphone
            className="w-4 h-4 text-orange-500 dark:text-orange-400 shrink-0"
            aria-hidden="true"
          />
          {editingNotice ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setData((prev) => ({
                  ...prev,
                  noticeText: noticeDraft.trim().slice(0, 200),
                }));
                setEditingNotice(false);
              }}
              className="flex items-center gap-2 flex-1 max-w-xl"
            >
              <input
                type="text"
                autoFocus
                value={noticeDraft}
                onChange={(e) => setNoticeDraft(e.target.value)}
                maxLength={200}
                className="flex-1 px-3 py-1 rounded-xl border border-orange-400 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                className="px-3 py-1 rounded-xl bg-orange-500 text-white text-xs font-bold whitespace-nowrap"
              >
                저장
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (teacherUnlocked) {
                  setNoticeDraft(data.noticeText);
                  setEditingNotice(true);
                }
              }}
              className={`text-left text-sm font-semibold text-amber-950 dark:text-slate-200 truncate ${
                teacherUnlocked
                  ? 'hover:text-orange-600 dark:hover:text-orange-400 cursor-pointer'
                  : 'cursor-default'
              }`}
              title={teacherUnlocked ? '클릭하여 안내 문구 수정' : undefined}
            >
              {data.noticeText || '오늘의 안내 문구가 없습니다.'}
            </button>
          )}

          {(timerRunning || timerSeconds !== timerInitialSeconds) && (
            <button
              type="button"
              onClick={() => setTimerOpen(true)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-mono tabular-nums font-bold shrink-0 ${
                timerSeconds <= 10 && timerRunning
                  ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                  : 'border-[#EFE2CD] dark:border-slate-700 bg-white dark:bg-slate-800 text-amber-950 dark:text-slate-200'
              }`}
            >
              <Timer className="w-3.5 h-3.5" />
              <span>{formatTimerMMSS(timerSeconds)}</span>
            </button>
          )}
        </div>

        {/* Right: Real-time Overall Completion */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="text-xs md:text-sm font-semibold text-amber-900/80 dark:text-slate-300 tabular-nums whitespace-nowrap">
            <span className="mr-1.5">모두 완료</span>
            <span className="font-mono font-bold text-amber-950 dark:text-white">
              {stats.doneCount}
            </span>
            <span className="text-amber-400 mx-0.5">/</span>
            <span className="font-mono">{stats.totalTarget}명</span>
            <span className="text-amber-300 dark:text-slate-700 mx-2">·</span>
            <span className="font-display text-base text-orange-600 dark:text-orange-400">
              {stats.percent}%
            </span>
            {stats.excusedCount > 0 && (
              <span className="text-xs text-amber-700/60 dark:text-slate-400 ml-2">
                (결석 {stats.excusedCount})
              </span>
            )}
          </div>
          <div className="w-28 md:w-44 h-3 rounded-full bg-amber-100 dark:bg-slate-800 overflow-hidden border border-amber-200/70 dark:border-slate-700">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                stats.percent === 100
                  ? 'bg-emerald-500'
                  : 'bg-orange-400 dark:bg-orange-500'
              }`}
              style={{ width: `${stats.percent}%` }}
            />
          </div>
        </div>
      </div>
      )}

      {/* 3. Main Content: Checklist Matrix/Grid, Grade Report, or Annual Attendance Book */}
      <main className="flex-1 min-h-0 p-2 md:p-3 overflow-hidden">
        {activeSection === 'grade_report' && teacherUnlocked ? (
          <GradeReportView
            className={data.className}
            students={data.students}
            units={assessments}
            onSaveUnit={handleSaveAssessmentUnit}
            onReorderUnits={handleReorderAssessmentUnits}
            onDeleteUnit={handleDeleteAssessmentUnit}
          />
        ) : activeSection === 'attendance' && teacherUnlocked ? (
          <AttendanceBookView
            className={data.className}
            students={data.students}
            records={attendanceRecords}
            onSaveRecords={handleSaveAttendanceRecords}
            onDeleteRecord={handleDeleteAttendanceRecord}
          />
        ) : visibleStudents.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6">
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-3">
              <Check className="w-6 h-6" />
            </div>
            <p className="text-lg font-bold text-slate-800 dark:text-slate-200 mb-1">
              {data.privacyMode === 'pending_only'
                ? '남은 미완료 학생이 없습니다'
                : '등록된 활성 학생이 없습니다'}
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {data.privacyMode === 'pending_only'
                ? '모든 학생이 완료했거나 결석 처리되었습니다.'
                : '교사 설정에서 엑셀 파일로 학생 명단을 업로드해 주세요.'}
            </p>
          </div>
        ) : layoutMode === 'matrix' ? (
          <div className="h-full w-full flex items-stretch gap-3 md:gap-4">
            <div className="flex-1 min-w-0 h-full flex">
              <RosterMatrixView
                students={visibleStudents}
                tab={currentTab}
                getEntry={getEntryForStudent}
                privacyMode={data.privacyMode}
                teacherUnlocked={teacherUnlocked}
                onToggleSubItem={handleToggleSubItem}
                onToggleWhole={handleToggleWhole}
                onToggleExcused={handleToggleExcused}
                onToggleColumnAll={handleToggleColumnAll}
                onAddChecklistItem={handleAddChecklistItem}
                onRenameChecklistItem={handleRenameChecklistItem}
                onRemoveChecklistItem={handleRemoveChecklistItem}
                onRenameStudent={handleRenameStudent}
              />
            </div>
            <ClassroomCompanionPanel
              className={data.className}
              tabTitle={currentTab.title}
              doneCount={stats.doneCount}
              totalTarget={stats.totalTarget}
              percent={stats.percent}
              excusedCount={stats.excusedCount}
              timerSeconds={timerSeconds}
              timerInitialSeconds={timerInitialSeconds}
              timerRunning={timerRunning}
              onSetDuration={(secs) => {
                setTimerRunning(false);
                setTimerSeconds(secs);
                setTimerInitialSeconds(secs);
              }}
              onToggleRun={() => setTimerRunning((prev) => !prev)}
              onResetTimer={() => {
                setTimerRunning(false);
                setTimerSeconds(timerInitialSeconds);
              }}
              onOpenTimer={() => setTimerOpen(true)}
            />
          </div>
        ) : (
          <div
            className="h-full overflow-y-auto md:overflow-hidden grid gap-3"
            style={
              isDesktopViewport
                ? {
                    gridTemplateColumns: `repeat(${gridDims.cols}, minmax(0, 1fr))`,
                    gridTemplateRows: `repeat(${gridDims.rows}, minmax(0, 1fr))`,
                  }
                : {
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  }
            }
          >
            {visibleStudents.map((student) => (
              <StudentTile
                key={student.id}
                student={student}
                tab={currentTab}
                entry={getEntryForStudent(student.id)}
                privacyMode={data.privacyMode}
                teacherUnlocked={teacherUnlocked}
                compact={isCompactTile}
                onToggleWhole={handleToggleWhole}
                onToggleSubItem={handleToggleSubItem}
                onToggleExcused={handleToggleExcused}
              />
            ))}
          </div>
        )}
      </main>

      {/* 4. Bottom Utility & Reset Bar */}
      <footer className="h-12 px-3 md:px-5 border-t-2 border-[#EFE2CD] dark:border-[#2A324B] bg-white dark:bg-[#192033] flex items-center justify-between gap-2 shrink-0 overflow-x-auto md:overflow-x-hidden">
        {/* Left: Layout Toggle + Privacy Filter */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center gap-0.5 p-1 rounded-xl bg-[#FFF4E0] dark:bg-[#131726]">
            <button
              type="button"
              onClick={() => {
                setActiveSection('checklist');
                setLayoutMode('matrix');
              }}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                activeSection === 'checklist' && layoutMode === 'matrix'
                  ? 'bg-white dark:bg-[#232B45] text-orange-600 dark:text-orange-400 shadow-xs'
                  : 'text-amber-900/70 dark:text-slate-400 hover:text-amber-950 dark:hover:text-slate-200'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>명렬표</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveSection('checklist');
                setLayoutMode('grid');
              }}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                activeSection === 'checklist' && layoutMode === 'grid'
                  ? 'bg-white dark:bg-[#232B45] text-orange-600 dark:text-orange-400 shadow-xs'
                  : 'text-amber-900/70 dark:text-slate-400 hover:text-amber-950 dark:hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>카드형</span>
            </button>
          </div>

          <div className="flex items-center gap-0.5 p-1 rounded-xl bg-[#FFF4E0] dark:bg-[#131726]">
            {privacyOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  setData((prev) => ({ ...prev, privacyMode: opt.id }))
                }
                className={`px-2 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  data.privacyMode === opt.id
                    ? 'bg-white dark:bg-[#232B45] text-amber-950 dark:text-slate-100 shadow-xs'
                    : 'text-amber-900/70 dark:text-slate-400 hover:text-amber-950 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Center: Classroom Tools */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => openSettingsAt('tabs')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#EFE2CD] dark:border-slate-700 bg-[#FFFDF9] dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-slate-700 text-xs font-semibold text-amber-950 dark:text-slate-200 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-orange-500 dark:text-orange-400" />
            <span>항목 편집</span>
          </button>

          <button
            type="button"
            onClick={() => setTimerOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#EFE2CD] dark:border-slate-700 bg-[#FFFDF9] dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-slate-700 text-xs font-semibold text-amber-950 dark:text-slate-200 whitespace-nowrap"
          >
            <Timer className="w-3.5 h-3.5 text-orange-500 dark:text-orange-400" />
            <span>타이머</span>
          </button>

          <button
            type="button"
            onClick={openGradeReport}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors ${
              activeSection === 'grade_report' && teacherUnlocked
                ? 'border-orange-400 bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300'
                : 'border-[#EFE2CD] dark:border-slate-700 bg-[#FFFDF9] dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-slate-700 text-amber-950 dark:text-slate-200'
            }`}
          >
            {!teacherUnlocked && <Lock className="w-3 h-3 opacity-65" />}
            <BarChart3 className="w-3.5 h-3.5 text-orange-500 dark:text-orange-400" />
            <span>평가 누적 리포트</span>
          </button>

          <button
            type="button"
            onClick={openAttendanceBook}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors ${
              activeSection === 'attendance' && teacherUnlocked
                ? 'border-orange-400 bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300'
                : 'border-[#EFE2CD] dark:border-slate-700 bg-[#FFFDF9] dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-slate-700 text-amber-950 dark:text-slate-200'
            }`}
          >
            {!teacherUnlocked && <Lock className="w-3 h-3 opacity-65" />}
            <CalendarDays className="w-3.5 h-3.5 text-orange-500 dark:text-orange-400" />
            <span>출석부</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setData((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
            }
            aria-label={data.soundEnabled ? '효과음 끄기' : '효과음 켜기'}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#EFE2CD] dark:border-slate-700 bg-[#FFFDF9] dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-slate-700 text-xs font-semibold text-amber-950 dark:text-slate-200 whitespace-nowrap"
          >
            {data.soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-400" />
            )}
            <span className="hidden 2xl:inline">
              {data.soundEnabled ? '효과음' : '음소거'}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              setData((prev) => ({
                ...prev,
                themeMode: prev.themeMode === 'dark' ? 'light' : 'dark',
              }))
            }
            aria-label={
              data.themeMode === 'dark' ? '라이트 테마로 전환' : '다크 테마로 전환'
            }
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#EFE2CD] dark:border-slate-700 bg-[#FFFDF9] dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-slate-700 text-xs font-semibold text-amber-950 dark:text-slate-200 whitespace-nowrap"
          >
            {data.themeMode === 'dark' ? (
              <Sun className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-amber-700" />
            )}
            <span className="hidden 2xl:inline">
              {data.themeMode === 'dark' ? '라이트' : '다크'}
            </span>
          </button>
        </div>

        {/* Right: Separate Save & Reset Buttons */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleSaveSnapshotOnly}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span>저장</span>
          </button>

          <button
            type="button"
            onClick={() => requireTeacherUnlock(() => setResetConfirmOpen(true))}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-950 dark:bg-amber-100 hover:bg-amber-900 dark:hover:bg-white text-white dark:text-amber-950 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
          >
            {!teacherUnlocked && <Lock className="w-3.5 h-3.5 opacity-75" />}
            <RotateCcw className="w-3.5 h-3.5" />
            <span>초기화</span>
          </button>
        </div>
      </footer>

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-[70] px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs md:text-sm font-semibold shadow-lg">
          {toastMessage}
        </div>
      )}

      {/* 100% Completion Celebration */}
      <CelebrationOverlay
        visible={showCelebration}
        className={data.className}
        tabTitle={currentTab.title}
        totalCount={stats.totalTarget}
        onDismiss={() => setShowCelebration(false)}
      />

      {/* Teacher PIN / 3-Second Hold Unlock Modal */}
      <TeacherLockModal
        open={lockModalOpen}
        expectedPin={data.pinCode}
        onUnlock={() => {
          setTeacherUnlocked(true);
          setLockModalOpen(false);
          if (pendingActionAfterUnlock) {
            pendingActionAfterUnlock();
            setPendingActionAfterUnlock(null);
          }
        }}
        onClose={() => {
          setLockModalOpen(false);
          setPendingActionAfterUnlock(null);
        }}
      />

      {/* Teacher Settings Modal */}
      <TeacherSettingsModal
        open={settingsOpen}
        data={data}
        user={user}
        isSyncing={isSyncing}
        initialSection={settingsInitialSection}
        onUpdateData={setData}
        onGoogleSignIn={async () => {
          try {
            await signInTeacherWithGoogle();
            showToast('Google 계정으로 클라우드 동기화가 연결되었습니다.');
            return null;
          } catch (err) {
            const friendly = getFriendlyAuthErrorMessage(err);
            showToast(friendly);
            return friendly;
          }
        }}
        onGoogleSignOut={async () => {
          await signOutTeacher();
          showToast('클라우드 연결이 해제되었습니다.');
        }}
        onForceCloudUpload={handleForceCloudUpload}
        onForceCloudDownload={handleForceCloudDownload}
        onExportBackupJson={handleExportBackupJson}
        onImportBackupJson={handleImportBackupJson}
        onClose={() => setSettingsOpen(false)}
      />

      {/* Timer Modal */}
      <TimerPopover
        open={timerOpen}
        secondsLeft={timerSeconds}
        isRunning={timerRunning}
        onSetDuration={(secs) => {
          setTimerRunning(false);
          setTimerSeconds(secs);
          setTimerInitialSeconds(secs);
        }}
        onToggleRun={() => setTimerRunning((prev) => !prev)}
        onReset={() => {
          setTimerRunning(false);
          setTimerSeconds(timerInitialSeconds);
        }}
        onClose={() => setTimerOpen(false)}
      />

      {/* Reset Confirmation Modal */}
      {resetConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xl">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-2">
              체크 표시 초기화
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mb-5 leading-relaxed">
              이미 저장된 누적 기록·출석부·평가는 그대로 유지되며, 화면의 체크 표시만 미완료 상태로 되돌립니다.
            </p>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => handleResetOnly('current')}
                className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold transition-colors"
              >
                현재 탭(&quot;{currentTab.title}&quot;)만 초기화
              </button>
              <button
                type="button"
                onClick={() => handleResetOnly('all')}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-sm font-bold transition-colors"
              >
                모든 탭({data.tabs.length}개) 일괄 초기화
              </button>
              <button
                type="button"
                onClick={() => setResetConfirmOpen(false)}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                취소
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
