import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  CalendarPlus,
  Compass,
  Download,
  HeartPulse,
  Pencil,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { exportAttendanceToCsv } from '../lib/csvExport';
import { getTodayDateString } from '../lib/defaultData';
import type {
  AttendanceRecord,
  AttendanceType,
  Student,
} from '../types/classroom';

interface AttendanceBookViewProps {
  className: string;
  students: Student[];
  records: AttendanceRecord[];
  onSaveRecords: (newRecords: Array<Omit<AttendanceRecord, 'id'>>) => void;
  onDeleteRecord: (recordId: string) => void;
}

const ATTENDANCE_META: Record<
  AttendanceType,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    activeBtnClass: string;
    textClass: string;
    icon: React.FC<{ className?: string }>;
  }
> = {
  EXPERIENCE: {
    label: '교외체험학습',
    shortLabel: '체험',
    badgeClass:
      'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800',
    activeBtnClass:
      'bg-sky-600 text-white border-sky-600 shadow-xs',
    textClass: 'text-sky-700 dark:text-sky-300',
    icon: Compass,
  },
  SICK: {
    label: '병결석',
    shortLabel: '병결',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
    activeBtnClass:
      'bg-amber-500 text-white border-amber-500 shadow-xs',
    textClass: 'text-amber-700 dark:text-amber-300',
    icon: HeartPulse,
  },
  UNEXCUSED: {
    label: '미인정 결석',
    shortLabel: '미인정',
    badgeClass:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
    activeBtnClass:
      'bg-rose-600 text-white border-rose-600 shadow-xs',
    textClass: 'text-rose-700 dark:text-rose-300',
    icon: AlertCircle,
  },
};

function getDefaultSchoolYear(): number {
  const now = new Date();
  const month = now.getMonth() + 1;
  return month >= 3 ? now.getFullYear() : now.getFullYear() - 1;
}

function formatDateWithWeekday(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
  return `${dateStr} (${weekdays[dt.getDay()]})`;
}

function formatShortMMDD(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[1]}.${parts[2]}`;
}

function expandDateRange(
  startStr: string,
  endStr: string,
  excludeWeekends: boolean
): string[] {
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [ey, em, ed] = endStr.split('-').map(Number);
  if ([sy, sm, sd, ey, em, ed].some(Number.isNaN)) return [startStr];

  const start = new Date(sy, sm - 1, sd);
  const end = new Date(ey, em - 1, ed);
  if (end < start) return [startStr];

  const dates: string[] = [];
  const cursor = new Date(start);
  let safety = 0;

  while (cursor <= end && safety < 62) {
    const day = cursor.getDay();
    if (!excludeWeekends || (day !== 0 && day !== 6)) {
      const y = cursor.getFullYear();
      const m = String(cursor.getMonth() + 1).padStart(2, '0');
      const d = String(cursor.getDate()).padStart(2, '0');
      dates.push(`${y}-${m}-${d}`);
    }
    cursor.setDate(cursor.getDate() + 1);
    safety += 1;
  }

  return dates.length > 0 ? dates : [startStr];
}

export const AttendanceBookView: React.FC<AttendanceBookViewProps> = ({
  className,
  students,
  records,
  onSaveRecords,
  onDeleteRecord,
}) => {
  const activeStudents = useMemo(
    () => [...students].filter((s) => s.isActive).sort((a, b) => a.number - b.number),
    [students]
  );

  const defaultYear = useMemo(() => getDefaultSchoolYear(), []);
  const [schoolYear, setSchoolYear] = useState<number | 'ALL'>(defaultYear);
  const [viewMode, setViewMode] = useState<'student' | 'overview'>('student');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    () => activeStudents[0]?.id ?? ''
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyWithRecords, setOnlyWithRecords] = useState(false);

  // Entry form state
  const today = useMemo(() => getTodayDateString(), []);
  const [rangeMode, setRangeMode] = useState<'single' | 'range'>('single');
  const [dateInput, setDateInput] = useState(today);
  const [endDateInput, setEndDateInput] = useState(today);
  const [excludeWeekends, setExcludeWeekends] = useState(true);
  const [selectedType, setSelectedType] = useState<AttendanceType>('EXPERIENCE');
  const [noteInput, setNoteInput] = useState('');
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);

  // Student detail table filter & sort
  const [typeFilter, setTypeFilter] = useState<AttendanceType | 'ALL'>('ALL');
  const [sortDesc, setSortDesc] = useState(true);

  const currentStudent =
    activeStudents.find((s) => s.id === selectedStudentId) ?? activeStudents[0];

  const yearOptions = useMemo(() => {
    const base = new Set<number>([defaultYear - 1, defaultYear, defaultYear + 1]);
    for (const r of records) {
      const [y, m] = r.date.split('-').map(Number);
      if (!Number.isNaN(y) && !Number.isNaN(m)) {
        base.add(m >= 3 ? y : y - 1);
      }
    }
    return Array.from(base).sort((a, b) => b - a);
  }, [defaultYear, records]);

  // Filter records to the chosen school year (March 1 ~ Feb 29)
  const yearRecords = useMemo(() => {
    if (schoolYear === 'ALL') return records;
    const startDate = `${schoolYear}-03-01`;
    const endDate = `${schoolYear + 1}-02-29`;
    return records.filter((r) => r.date >= startDate && r.date <= endDate);
  }, [records, schoolYear]);

  // Per-student breakdown across the entire selected year
  const studentCountsMap = useMemo(() => {
    const map = new Map<
      string,
      { EXPERIENCE: AttendanceRecord[]; SICK: AttendanceRecord[]; UNEXCUSED: AttendanceRecord[]; total: number }
    >();
    for (const stu of activeStudents) {
      map.set(stu.id, { EXPERIENCE: [], SICK: [], UNEXCUSED: [], total: 0 });
    }
    for (const rec of yearRecords) {
      const bucket = map.get(rec.studentId);
      if (!bucket) continue;
      bucket[rec.type].push(rec);
      bucket.total += 1;
    }
    for (const bucket of map.values()) {
      bucket.EXPERIENCE.sort((a, b) => a.date.localeCompare(b.date));
      bucket.SICK.sort((a, b) => a.date.localeCompare(b.date));
      bucket.UNEXCUSED.sort((a, b) => a.date.localeCompare(b.date));
    }
    return map;
  }, [activeStudents, yearRecords]);

  // Class totals for the year
  const classTotals = useMemo(() => {
    let experience = 0;
    let sick = 0;
    let unexcused = 0;
    for (const rec of yearRecords) {
      if (rec.type === 'EXPERIENCE') experience += 1;
      else if (rec.type === 'SICK') sick += 1;
      else if (rec.type === 'UNEXCUSED') unexcused += 1;
    }
    return {
      experience,
      sick,
      unexcused,
      total: yearRecords.length,
    };
  }, [yearRecords]);

  // Filtered roster list on the left
  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeStudents.filter((stu) => {
      if (onlyWithRecords) {
        const counts = studentCountsMap.get(stu.id);
        if (!counts || counts.total === 0) return false;
      }
      if (!q) return true;
      return (
        stu.name.toLowerCase().includes(q) || String(stu.number).includes(q)
      );
    });
  }, [activeStudents, searchQuery, onlyWithRecords, studentCountsMap]);

  // Records for currently selected student
  const selectedStudentRecords = useMemo(() => {
    if (!currentStudent) return [];
    const list = yearRecords.filter((r) => {
      if (r.studentId !== currentStudent.id) return false;
      if (typeFilter !== 'ALL' && r.type !== typeFilter) return false;
      return true;
    });
    return [...list].sort((a, b) =>
      sortDesc ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)
    );
  }, [currentStudent, yearRecords, typeFilter, sortDesc]);

  const selectedCounts = currentStudent
    ? studentCountsMap.get(currentStudent.id) ?? {
        EXPERIENCE: [],
        SICK: [],
        UNEXCUSED: [],
        total: 0,
      }
    : { EXPERIENCE: [], SICK: [], UNEXCUSED: [], total: 0 };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentStudent || !dateInput) return;

    const trimmedNote = noteInput.trim().slice(0, 120);

    if (editingRecordId) {
      const targetOld = records.find((r) => r.id === editingRecordId);
      if (targetOld && targetOld.date !== dateInput) {
        onDeleteRecord(editingRecordId);
      }
      onSaveRecords([
        {
          studentId: currentStudent.id,
          date: dateInput,
          type: selectedType,
          note: trimmedNote,
        },
      ]);
      setEditingRecordId(null);
      setNoteInput('');
      return;
    }

    const datesToSave =
      rangeMode === 'range'
        ? expandDateRange(dateInput, endDateInput || dateInput, excludeWeekends)
        : [dateInput];

    onSaveRecords(
      datesToSave.map((d) => ({
        studentId: currentStudent.id,
        date: d,
        type: selectedType,
        note: trimmedNote,
      }))
    );

    setNoteInput('');
  };

  const handleStartEdit = (rec: AttendanceRecord) => {
    setEditingRecordId(rec.id);
    setRangeMode('single');
    setDateInput(rec.date);
    setSelectedType(rec.type);
    setNoteInput(rec.note);
  };

  const handleCancelEdit = () => {
    setEditingRecordId(null);
    setNoteInput('');
  };

  const yearLabel =
    schoolYear === 'ALL' ? '전체기간' : `${schoolYear}학년도`;

  return (
    <div className="h-full w-full flex flex-col gap-3 overflow-hidden">
      {/* Top Summary & Controls Header */}
      <div className="rounded-3xl border-2 border-[#EFE2CD] dark:border-[#2A324B] bg-white dark:bg-[#192033] px-4 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-orange-500 shrink-0" />
            <h1 className="font-display text-lg md:text-xl text-amber-950 dark:text-amber-100 whitespace-nowrap">
              연간 학생별 출석부
            </h1>
          </div>

          <select
            aria-label="학년도 선택"
            value={schoolYear}
            onChange={(e) => {
              const val = e.target.value;
              setSchoolYear(val === 'ALL' ? 'ALL' : Number(val));
            }}
            className="px-3 py-1.5 rounded-xl border border-[#EFE2CD] dark:border-slate-700 bg-[#FFF9EE] dark:bg-slate-800 text-xs font-bold text-amber-950 dark:text-slate-100"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y}학년도 ({y}.03 ~ {y + 1}.02)
              </option>
            ))}
            <option value="ALL">전체 기간</option>
          </select>

          <span
            aria-hidden="true"
            className="text-amber-300 dark:text-slate-700 hidden md:inline"
          >
            ·
          </span>

          {/* Class-wide clean unboxed metrics */}
          <div className="hidden md:flex items-center gap-3 text-xs font-semibold tabular-nums">
            <span className="text-sky-700 dark:text-sky-300 whitespace-nowrap">
              교외체험학습 <strong className="font-mono">{classTotals.experience}</strong>일
            </span>
            <span className="text-amber-200 dark:text-slate-700">/</span>
            <span className="text-amber-700 dark:text-amber-300 whitespace-nowrap">
              병결석 <strong className="font-mono">{classTotals.sick}</strong>일
            </span>
            <span className="text-amber-200 dark:text-slate-700">/</span>
            <span className="text-rose-700 dark:text-rose-300 whitespace-nowrap">
              미인정 결석 <strong className="font-mono">{classTotals.unexcused}</strong>일
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-0.5 p-1 rounded-xl bg-[#FFF4E0] dark:bg-[#131726]">
            <button
              type="button"
              onClick={() => setViewMode('student')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                viewMode === 'student'
                  ? 'bg-white dark:bg-[#232B45] text-orange-600 dark:text-orange-400 shadow-xs'
                  : 'text-amber-900/70 dark:text-slate-400 hover:text-amber-950 dark:hover:text-slate-200'
              }`}
            >
              학생별 기록
            </button>
            <button
              type="button"
              onClick={() => setViewMode('overview')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                viewMode === 'overview'
                  ? 'bg-white dark:bg-[#232B45] text-orange-600 dark:text-orange-400 shadow-xs'
                  : 'text-amber-900/70 dark:text-slate-400 hover:text-amber-950 dark:hover:text-slate-200'
              }`}
            >
              전체 학생 일람
            </button>
          </div>

          <button
            type="button"
            disabled={yearRecords.length === 0}
            onClick={() =>
              exportAttendanceToCsv(className, yearLabel, yearRecords, activeStudents)
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-white text-xs font-bold transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV 저장</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      {viewMode === 'overview' ? (
        /* Class-wide 1-Year Overview Table */
        <div className="flex-1 min-h-0 rounded-3xl border-2 border-[#EFE2CD] dark:border-[#2A324B] bg-white dark:bg-[#192033] overflow-hidden flex flex-col shadow-xs">
          <div className="flex-1 min-h-0 overflow-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#FFF8EB] dark:bg-[#141A2B] border-b-2 border-[#EFE2CD] dark:border-[#2A324B] text-xs font-bold text-amber-950 dark:text-amber-100">
                <tr>
                  <th className="py-2.5 px-3 w-14 text-center">번호</th>
                  <th className="py-2.5 px-3 w-28">이름</th>
                  <th className="py-2.5 px-3">교외체험학습 (날짜)</th>
                  <th className="py-2.5 px-3">병결석 (날짜)</th>
                  <th className="py-2.5 px-3">미인정 결석 (날짜)</th>
                  <th className="py-2.5 px-3 w-20 text-right">합계</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5EBDC] dark:divide-[#262E45] text-sm">
                {activeStudents.map((stu) => {
                  const counts = studentCountsMap.get(stu.id) ?? {
                    EXPERIENCE: [],
                    SICK: [],
                    UNEXCUSED: [],
                    total: 0,
                  };
                  return (
                    <tr
                      key={stu.id}
                      onClick={() => {
                        setSelectedStudentId(stu.id);
                        setViewMode('student');
                      }}
                      className="hover:bg-amber-50/70 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-3 text-center font-mono tabular-nums font-bold text-amber-900/70 dark:text-slate-400">
                        {String(stu.number).padStart(2, '0')}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {stu.name}
                      </td>
                      <td className="py-2.5 px-3">
                        {counts.EXPERIENCE.length === 0 ? (
                          <span className="text-xs text-slate-300 dark:text-slate-700">-</span>
                        ) : (
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <span className="font-mono tabular-nums font-bold text-sky-700 dark:text-sky-300 text-xs shrink-0">
                              {counts.EXPERIENCE.length}일
                            </span>
                            <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
                              {counts.EXPERIENCE.map((r) => formatShortMMDD(r.date)).join(', ')}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        {counts.SICK.length === 0 ? (
                          <span className="text-xs text-slate-300 dark:text-slate-700">-</span>
                        ) : (
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <span className="font-mono tabular-nums font-bold text-amber-700 dark:text-amber-300 text-xs shrink-0">
                              {counts.SICK.length}일
                            </span>
                            <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
                              {counts.SICK.map((r) => formatShortMMDD(r.date)).join(', ')}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        {counts.UNEXCUSED.length === 0 ? (
                          <span className="text-xs text-slate-300 dark:text-slate-700">-</span>
                        ) : (
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <span className="font-mono tabular-nums font-bold text-rose-700 dark:text-rose-300 text-xs shrink-0">
                              {counts.UNEXCUSED.length}일
                            </span>
                            <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
                              {counts.UNEXCUSED.map((r) => formatShortMMDD(r.date)).join(', ')}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-800 dark:text-slate-200">
                        {counts.total}일
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Student-by-Student Detailed 1-Year Attendance Ledger */
        <div className="flex-1 min-h-0 flex flex-col md:flex-row gap-3 overflow-hidden">
          {/* Left: Student List with Annual Tallies */}
          <aside className="w-full md:w-[290px] lg:w-[320px] h-48 md:h-full shrink-0 rounded-3xl border-2 border-[#EFE2CD] dark:border-[#2A324B] bg-white dark:bg-[#192033] flex flex-col overflow-hidden shadow-xs">
            <div className="p-3 border-b border-[#EFE2CD] dark:border-[#2A324B] bg-[#FFF8EB] dark:bg-[#141A2B] space-y-2 shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-amber-700/60 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="번호·이름 검색"
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-[#EFE2CD] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-amber-900/70 dark:text-slate-400">
                  학생 선택 ({filteredStudents.length}명)
                </span>
                <button
                  type="button"
                  onClick={() => setOnlyWithRecords((prev) => !prev)}
                  className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border transition-colors ${
                    onlyWithRecords
                      ? 'bg-orange-500 text-white border-orange-500'
                      : 'bg-white dark:bg-slate-800 border-[#EFE2CD] dark:border-slate-700 text-amber-900/75 dark:text-slate-300'
                  }`}
                >
                  기록 있는 학생만
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#F5EBDC] dark:divide-[#262E45]">
              {filteredStudents.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  조건에 맞는 학생이 없습니다.
                </div>
              ) : (
                filteredStudents.map((stu) => {
                  const isSelected = currentStudent?.id === stu.id;
                  const counts = studentCountsMap.get(stu.id) ?? {
                    EXPERIENCE: [],
                    SICK: [],
                    UNEXCUSED: [],
                    total: 0,
                  };
                  return (
                    <button
                      key={stu.id}
                      type="button"
                      onClick={() => {
                        setSelectedStudentId(stu.id);
                        setEditingRecordId(null);
                      }}
                      className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors ${
                        isSelected
                          ? 'bg-orange-50 dark:bg-orange-950/30'
                          : 'hover:bg-amber-50/50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center font-mono tabular-nums text-[11px] font-bold shrink-0 ${
                            isSelected
                              ? 'bg-orange-500 text-white'
                              : 'bg-amber-100 text-amber-900 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {stu.number}
                        </span>
                        <span
                          className={`text-sm font-bold truncate ${
                            isSelected
                              ? 'text-orange-700 dark:text-orange-300'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {stu.name}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 font-mono tabular-nums text-[11px] shrink-0">
                        <span
                          className={
                            counts.EXPERIENCE.length > 0
                              ? 'font-bold text-sky-700 dark:text-sky-300'
                              : 'text-slate-300 dark:text-slate-600'
                          }
                        >
                          체{counts.EXPERIENCE.length}
                        </span>
                        <span
                          className={
                            counts.SICK.length > 0
                              ? 'font-bold text-amber-700 dark:text-amber-300'
                              : 'text-slate-300 dark:text-slate-600'
                          }
                        >
                          병{counts.SICK.length}
                        </span>
                        <span
                          className={
                            counts.UNEXCUSED.length > 0
                              ? 'font-bold text-rose-700 dark:text-rose-300'
                              : 'text-slate-300 dark:text-slate-600'
                          }
                        >
                          미{counts.UNEXCUSED.length}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right: Selected Student 1-Year Ledger & Record Form */}
          <section className="flex-1 min-w-0 min-h-0 rounded-3xl border-2 border-[#EFE2CD] dark:border-[#2A324B] bg-white dark:bg-[#192033] flex flex-col overflow-hidden shadow-xs">
            {currentStudent ? (
              <>
                {/* Selected Student Header & Summary */}
                <div className="px-5 py-3.5 border-b border-[#EFE2CD] dark:border-[#2A324B] bg-[#FFF8EB]/70 dark:bg-[#141A2B] flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div>
                    <h2 className="font-display text-lg md:text-xl text-amber-950 dark:text-amber-100">
                      {currentStudent.number}번 {currentStudent.name} · {yearLabel} 출결 기록
                    </h2>
                    <p className="text-xs text-amber-900/70 dark:text-slate-400 mt-0.5">
                      날짜별 교외체험학습, 병결석, 미인정 결석 내역을 한눈에 확인하고 기록합니다.
                    </p>
                  </div>

                  <div className="flex items-center gap-4 text-xs md:text-sm font-semibold tabular-nums">
                    <span className="text-sky-700 dark:text-sky-300">
                      교외체험학습 <strong className="font-mono text-base">{selectedCounts.EXPERIENCE.length}</strong>일
                    </span>
                    <span className="text-amber-200 dark:text-slate-700">·</span>
                    <span className="text-amber-700 dark:text-amber-300">
                      병결석 <strong className="font-mono text-base">{selectedCounts.SICK.length}</strong>일
                    </span>
                    <span className="text-amber-200 dark:text-slate-700">·</span>
                    <span className="text-rose-700 dark:text-rose-300">
                      미인정 결석 <strong className="font-mono text-base">{selectedCounts.UNEXCUSED.length}</strong>일
                    </span>
                  </div>
                </div>

                {/* Inline Add / Edit Form */}
                <form
                  onSubmit={handleSubmit}
                  className="px-5 py-3.5 border-b border-[#EFE2CD] dark:border-[#2A324B] bg-[#FFFDF9] dark:bg-[#171D30] space-y-2.5 shrink-0"
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    {!editingRecordId && (
                      <div className="flex items-center gap-0.5 p-0.5 rounded-xl bg-[#FFF4E0] dark:bg-[#131726] border border-[#EFE2CD] dark:border-slate-700">
                        <button
                          type="button"
                          onClick={() => setRangeMode('single')}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                            rangeMode === 'single'
                              ? 'bg-white dark:bg-[#232B45] text-amber-950 dark:text-slate-100 shadow-xs'
                              : 'text-amber-900/70 dark:text-slate-400'
                          }`}
                        >
                          하루
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRangeMode('range');
                            if (endDateInput < dateInput) setEndDateInput(dateInput);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                            rangeMode === 'range'
                              ? 'bg-white dark:bg-[#232B45] text-amber-950 dark:text-slate-100 shadow-xs'
                              : 'text-amber-900/70 dark:text-slate-400'
                          }`}
                        >
                          기간(연속)
                        </button>
                      </div>
                    )}

                    <div className="flex items-center gap-1.5">
                      <input
                        type="date"
                        required
                        aria-label="출결 날짜"
                        value={dateInput}
                        onChange={(e) => {
                          setDateInput(e.target.value);
                          if (endDateInput < e.target.value) {
                            setEndDateInput(e.target.value);
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-xl border border-[#EFE2CD] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-semibold text-slate-900 dark:text-slate-100"
                      />
                      {rangeMode === 'range' && !editingRecordId && (
                        <>
                          <span className="text-xs text-slate-400">~</span>
                          <input
                            type="date"
                            required
                            aria-label="종료 날짜"
                            min={dateInput}
                            value={endDateInput}
                            onChange={(e) => setEndDateInput(e.target.value)}
                            className="px-2.5 py-1.5 rounded-xl border border-[#EFE2CD] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-semibold text-slate-900 dark:text-slate-100"
                          />
                          <label className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 ml-1 cursor-pointer whitespace-nowrap">
                            <input
                              type="checkbox"
                              checked={excludeWeekends}
                              onChange={(e) => setExcludeWeekends(e.target.checked)}
                              className="rounded border-slate-300 text-orange-500 focus:ring-orange-400"
                            />
                            <span>주말 제외</span>
                          </label>
                        </>
                      )}
                    </div>

                    {/* 3 Attendance Category Buttons */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {(['EXPERIENCE', 'SICK', 'UNEXCUSED'] as AttendanceType[]).map(
                        (typeKey) => {
                          const meta = ATTENDANCE_META[typeKey];
                          const Icon = meta.icon;
                          const isSelected = selectedType === typeKey;
                          return (
                            <button
                              key={typeKey}
                              type="button"
                              onClick={() => setSelectedType(typeKey)}
                              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors whitespace-nowrap ${
                                isSelected
                                  ? meta.activeBtnClass
                                  : 'bg-white dark:bg-slate-800 border-[#EFE2CD] dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-amber-50 dark:hover:bg-slate-700'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                              <span>{meta.label}</span>
                            </button>
                          );
                        }
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={noteInput}
                      maxLength={120}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="사유 또는 비고 (예: 가족 동반 제주 체험학습, 감기 병원 진료)"
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-[#EFE2CD] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs md:text-sm text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs md:text-sm font-bold transition-colors whitespace-nowrap shrink-0"
                    >
                      <CalendarPlus className="w-4 h-4" />
                      <span>{editingRecordId ? '수정 저장' : '기록 추가'}</span>
                    </button>
                    {editingRecordId && (
                      <button
                        type="button"
                        onClick={handleCancelEdit}
                        className="px-3 py-2 rounded-xl border border-[#EFE2CD] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap"
                      >
                        취소
                      </button>
                    )}
                  </div>
                </form>

                {/* Filter & Sort Sub-bar */}
                <div className="px-5 py-2 border-b border-[#F5EBDC] dark:border-[#262E45] flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-1">
                    {(['ALL', 'EXPERIENCE', 'SICK', 'UNEXCUSED'] as const).map(
                      (filterKey) => {
                        const label =
                          filterKey === 'ALL'
                            ? '전체'
                            : ATTENDANCE_META[filterKey].label;
                        const active = typeFilter === filterKey;
                        return (
                          <button
                            key={filterKey}
                            type="button"
                            onClick={() => setTypeFilter(filterKey)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-amber-950 text-white dark:bg-amber-100 dark:text-amber-950'
                                : 'text-amber-900/70 dark:text-slate-400 hover:bg-amber-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      }
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setSortDesc((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#EFE2CD] dark:border-slate-700 text-xs font-semibold text-amber-900/80 dark:text-slate-300 hover:bg-amber-50 dark:hover:bg-slate-800"
                  >
                    <ArrowUpDown className="w-3.5 h-3.5" />
                    <span>{sortDesc ? '최신 날짜순' : '오래된 날짜순'}</span>
                  </button>
                </div>

                {/* Chronological 1-Year Attendance Table */}
                <div className="flex-1 min-h-0 overflow-y-auto px-5 py-2">
                  {selectedStudentRecords.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center py-10">
                      <p className="font-display text-base text-amber-950 dark:text-amber-100 mb-1">
                        {currentStudent.name} 학생의 출결 기록이 없습니다
                      </p>
                      <p className="text-xs text-amber-900/60 dark:text-slate-400">
                        위 입력란에서 날짜와 구분(교외체험학습·병결석·미인정 결석)을 선택해 바로 기록할 수 있습니다.
                      </p>
                    </div>
                  ) : (
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#EFE2CD] dark:border-[#2A324B] text-xs font-bold text-amber-900/70 dark:text-slate-400">
                          <th className="py-2 pr-4 w-40">날짜</th>
                          <th className="py-2 pr-4 w-36">출결 구분</th>
                          <th className="py-2 pr-4">사유 / 비고</th>
                          <th className="py-2 text-right w-24">관리</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F5EBDC] dark:divide-[#262E45] text-sm">
                        {selectedStudentRecords.map((rec) => {
                          const meta = ATTENDANCE_META[rec.type];
                          const Icon = meta.icon;
                          const isEditingRow = editingRecordId === rec.id;
                          return (
                            <tr
                              key={rec.id}
                              className={
                                isEditingRow
                                  ? 'bg-orange-50/70 dark:bg-orange-950/20'
                                  : 'hover:bg-amber-50/40 dark:hover:bg-slate-800/30'
                              }
                            >
                              <td className="py-2.5 pr-4 font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                                {formatDateWithWeekday(rec.date)}
                              </td>
                              <td className="py-2.5 pr-4 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border text-xs font-bold ${meta.badgeClass}`}
                                >
                                  <Icon className="w-3.5 h-3.5" />
                                  <span>{meta.label}</span>
                                </span>
                              </td>
                              <td className="py-2.5 pr-4 text-slate-700 dark:text-slate-300">
                                {rec.note || (
                                  <span className="text-xs text-slate-400 dark:text-slate-600">
                                    기록된 비고 없음
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleStartEdit(rec)}
                                    aria-label="출결 기록 수정"
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-orange-600 hover:bg-amber-50 dark:hover:bg-slate-800"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (editingRecordId === rec.id) {
                                        handleCancelEdit();
                                      }
                                      onDeleteRecord(rec.id);
                                    }}
                                    aria-label="출결 기록 삭제"
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                등록된 학생이 없습니다.
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
