import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Cloud,
  CloudOff,
  Download,
  FileSpreadsheet,
  LogOut,
  Plus,
  Settings,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  downloadExcelRosterTemplate,
  parseExcelStudentFile,
} from '../lib/excelRoster';
import { parseStudentRosterText } from '../lib/rosterParser';
import type {
  ChecklistTab,
  ClassroomData,
  ResetCycle,
  Student,
} from '../types/classroom';

interface TeacherSettingsModalProps {
  open: boolean;
  data: ClassroomData;
  user: User | null;
  isSyncing: boolean;
  initialSection?: 'general' | 'roster' | 'tabs';
  onUpdateData: (updater: (prev: ClassroomData) => ClassroomData) => void;
  onGoogleSignIn: () => Promise<string | null>;
  onGoogleSignOut: () => Promise<void>;
  onForceCloudUpload: () => Promise<string | null>;
  onForceCloudDownload: () => Promise<string | null>;
  onExportBackupJson: () => void;
  onImportBackupJson: (file: File) => Promise<string | null>;
  onClose: () => void;
}

function parseGradeAndClass(className: string): { grade: string; classNum: string } {
  const match = className.match(/(\d+)\s*학년\s*([a-zA-Z가-힣0-9]+)\s*반/);
  if (match) {
    return { grade: match[1], classNum: match[2] };
  }
  return { grade: '', classNum: '' };
}

export const TeacherSettingsModal: React.FC<TeacherSettingsModalProps> = ({
  open,
  data,
  user,
  isSyncing,
  initialSection = 'general',
  onUpdateData,
  onGoogleSignIn,
  onGoogleSignOut,
  onForceCloudUpload,
  onForceCloudDownload,
  onExportBackupJson,
  onImportBackupJson,
  onClose,
}) => {
  const [section, setSection] = useState<'general' | 'roster' | 'tabs'>(
    initialSection
  );

  // General form states
  const parsedClass = parseGradeAndClass(data.className);
  const [gradeInput, setGradeInput] = useState(parsedClass.grade);
  const [classNumInput, setClassNumInput] = useState(parsedClass.classNum);
  const [classNameInput, setClassNameInput] = useState(data.className);
  const [noticeInput, setNoticeInput] = useState(data.noticeText);
  const [pinInput, setPinInput] = useState(data.pinCode);
  const [savedMsg, setSavedMsg] = useState('');
  const [authConnecting, setAuthConnecting] = useState(false);
  const [authError, setAuthError] = useState('');
  const [syncError, setSyncError] = useState('');

  // Excel & Bulk Roster states
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const [excelFileName, setExcelFileName] = useState('');
  const [excelPreview, setExcelPreview] = useState<Student[]>([]);
  const [excelError, setExcelError] = useState('');
  const [backupError, setBackupError] = useState('');

  const [bulkText, setBulkText] = useState('');
  const [newStuNum, setNewStuNum] = useState(
    String((data.students[data.students.length - 1]?.number ?? 0) + 1)
  );
  const [newStuName, setNewStuName] = useState('');

  // Tab states
  const [newTabTitle, setNewTabTitle] = useState('');
  const [newTabItems, setNewTabItems] = useState('아침 등교, 알림장, 1인 1역');
  const [newTabCycle, setNewTabCycle] = useState<ResetCycle>('daily');
  const [newItemDrafts, setNewItemDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open) {
      setSection(initialSection);
      const parsed = parseGradeAndClass(data.className);
      setGradeInput(parsed.grade);
      setClassNumInput(parsed.classNum);
      setClassNameInput(data.className);
      setNoticeInput(data.noticeText);
      setPinInput(data.pinCode);
      setExcelPreview([]);
      setExcelFileName('');
      setExcelError('');
      setBackupError('');
      setAuthError('');
      setAuthConnecting(false);
    }
  }, [open, initialSection, data.className, data.noticeText, data.pinCode]);

  const parsedTextPreview = useMemo(() => {
    if (!bulkText.trim()) return [];
    return parseStudentRosterText(bulkText);
  }, [bulkText]);

  if (!open) return null;

  const flashMsg = (msg: string) => {
    setSavedMsg(msg);
    window.setTimeout(() => setSavedMsg(''), 2800);
  };

  const handleGradeOrClassChange = (nextGrade: string, nextClassNum: string) => {
    setGradeInput(nextGrade);
    setClassNumInput(nextClassNum);
    if (nextGrade.trim() && nextClassNum.trim()) {
      setClassNameInput(`${nextGrade.trim()}학년 ${nextClassNum.trim()}반`);
    }
  };

  const handleSaveGeneral = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = /^[0-9]{4}$/.test(pinInput) ? pinInput : data.pinCode;
    const composedName =
      classNameInput.trim().slice(0, 60) ||
      (gradeInput.trim() && classNumInput.trim()
        ? `${gradeInput.trim()}학년 ${classNumInput.trim()}반`
        : data.className);

    onUpdateData((prev) => ({
      ...prev,
      className: composedName,
      noticeText: noticeInput.trim().slice(0, 200),
      pinCode: cleanPin,
    }));
    setPinInput(cleanPin);
    flashMsg('학년·반 및 기본 설정이 저장되었습니다.');
  };

  const handleExcelFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExcelError('');
    setExcelFileName(file.name);
    try {
      const students = await parseExcelStudentFile(file);
      if (students.length === 0) {
        setExcelError(
          '학생 이름을 찾지 못했습니다. 첫 번째 시트에 "번호", "이름" 열이 있는지 확인해 주세요.'
        );
        setExcelPreview([]);
      } else {
        setExcelPreview(students);
      }
    } catch {
      setExcelError(
        '엑셀 파일을 읽는 중 오류가 발생했습니다. (.xlsx, .xls, .csv 지원)'
      );
      setExcelPreview([]);
    }
    e.target.value = '';
  };

  const handleApplyExcelRoster = () => {
    if (excelPreview.length === 0) return;
    onUpdateData((prev) => ({
      ...prev,
      students: excelPreview,
      activeState: {},
    }));
    flashMsg(`엑셀에서 ${excelPreview.length}명의 명단을 불러왔습니다.`);
    setExcelPreview([]);
    setExcelFileName('');
  };

  const handleApplyBulkRoster = () => {
    if (parsedTextPreview.length === 0) return;
    onUpdateData((prev) => ({
      ...prev,
      students: parsedTextPreview,
      activeState: {},
    }));
    setBulkText('');
    flashMsg(`${parsedTextPreview.length}명의 학생 명단이 반영되었습니다.`);
  };

  const handleAddSingleStudent = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newStuName.trim().slice(0, 30);
    if (!cleanName) return;
    const num = Math.max(1, Math.min(999, parseInt(newStuNum, 10) || 1));
    const newStudent: Student = {
      id: `stu_${Date.now()}`,
      number: num,
      name: cleanName,
      isActive: true,
    };
    onUpdateData((prev) => ({
      ...prev,
      students: [...prev.students, newStudent]
        .sort((a, b) => a.number - b.number)
        .slice(0, 60),
    }));
    setNewStuName('');
    setNewStuNum(String(num + 1));
  };

  const handleUpdateStudentField = (
    studentId: string,
    patch: Partial<Student>
  ) => {
    onUpdateData((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        s.id === studentId ? { ...s, ...patch } : s
      ),
    }));
  };

  const handleRemoveStudent = (studentId: string) => {
    onUpdateData((prev) => ({
      ...prev,
      students: prev.students.filter((s) => s.id !== studentId),
    }));
  };

  const handleAddTab = (e: React.FormEvent) => {
    e.preventDefault();
    if (data.tabs.length >= 12) return;
    const title = newTabTitle.trim().slice(0, 40);
    if (!title) return;
    const items = newTabItems
      .split(',')
      .map((s) => s.trim().slice(0, 30))
      .filter(Boolean)
      .slice(0, 20);
    const finalItems = items.length > 0 ? items : ['완료 확인'];

    const newTab: ChecklistTab = {
      id: `tab_${Date.now()}`,
      title,
      items: finalItems,
      resetCycle: newTabCycle,
    };
    onUpdateData((prev) => ({
      ...prev,
      tabs: [...prev.tabs, newTab],
    }));
    setNewTabTitle('');
    setNewTabItems('아침 등교, 알림장, 1인 1역');
  };

  const handleUpdateTabField = (tabId: string, patch: Partial<ChecklistTab>) => {
    onUpdateData((prev) => ({
      ...prev,
      tabs: prev.tabs.map((t) => (t.id === tabId ? { ...t, ...patch } : t)),
    }));
  };

  const handleAddTabItem = (tabId: string) => {
    const label = (newItemDrafts[tabId] ?? '').trim().slice(0, 30);
    if (!label) return;
    onUpdateData((prev) => ({
      ...prev,
      tabs: prev.tabs.map((t) =>
        t.id === tabId && t.items.length < 20
          ? { ...t, items: [...t.items, label] }
          : t
      ),
    }));
    setNewItemDrafts((prev) => ({ ...prev, [tabId]: '' }));
  };

  const handleRenameTabItem = (tabId: string, idx: number, value: string) => {
    onUpdateData((prev) => ({
      ...prev,
      tabs: prev.tabs.map((t) => {
        if (t.id !== tabId) return t;
        const nextItems = [...t.items];
        nextItems[idx] = value.slice(0, 30);
        return { ...t, items: nextItems };
      }),
    }));
  };

  const handleDeleteTabItem = (tabId: string, idx: number) => {
    onUpdateData((prev) => ({
      ...prev,
      tabs: prev.tabs.map((t) => {
        if (t.id !== tabId || t.items.length <= 1) return t;
        return { ...t, items: t.items.filter((_, i) => i !== idx) };
      }),
    }));
  };

  const handleDeleteTab = (tabId: string) => {
    if (data.tabs.length <= 1) return;
    onUpdateData((prev) => {
      const nextState = { ...prev.activeState };
      delete nextState[tabId];
      return {
        ...prev,
        tabs: prev.tabs.filter((t) => t.id !== tabId),
        activeState: nextState,
      };
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <Settings className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              교사 관리 및 학급 설정
            </h2>
          </div>
          <div className="flex items-center gap-3">
            {savedMsg && (
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                {savedMsg}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="설정 닫기"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 px-6 pt-3 border-b border-slate-200 dark:border-slate-800 shrink-0 overflow-x-auto">
          {[
            { id: 'general', label: '학년·반·안내·동기화' },
            {
              id: 'roster',
              label: `학생 명단·엑셀 (${data.students.filter((s) => s.isActive).length}명)`,
            },
            { id: 'tabs', label: `가로 체크리스트 (${data.tabs.length}개 탭)` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id as 'general' | 'roster' | 'tabs')}
              className={`px-3.5 py-2.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                section === item.id
                  ? 'border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {section === 'general' && (
            <div className="space-y-6">
              <form onSubmit={handleSaveGeneral} className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                      학년
                    </label>
                    <input
                      type="text"
                      value={gradeInput}
                      onChange={(e) =>
                        handleGradeOrClassChange(
                          e.target.value.replace(/[^\d]/g, '').slice(0, 2),
                          classNumInput
                        )
                      }
                      placeholder="3"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                      반
                    </label>
                    <input
                      type="text"
                      value={classNumInput}
                      onChange={(e) =>
                        handleGradeOrClassChange(
                          gradeInput,
                          e.target.value.slice(0, 10)
                        )
                      }
                      placeholder="2"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                      표시 학급명 (직접 수정 가능)
                    </label>
                    <input
                      type="text"
                      value={classNameInput}
                      onChange={(e) => setClassNameInput(e.target.value)}
                      maxLength={60}
                      placeholder="예: 3학년 2반"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-bold text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                      상단 오늘의 안내 문구
                    </label>
                    <input
                      type="text"
                      value={noticeInput}
                      onChange={(e) => setNoticeInput(e.target.value)}
                      maxLength={200}
                      placeholder="예: 가방 정리 후 아침 독서 책을 꺼내 자리에 앉아 주세요."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                      교사 잠금 PIN (4자리)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{4}"
                      maxLength={4}
                      value={pinInput}
                      onChange={(e) =>
                        setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold transition-colors"
                  >
                    학년·반 및 기본 설정 저장
                  </button>
                </div>
              </form>

              <div className="pt-5 border-t border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-1.5">
                  클라우드 백업 및 기기 간 동기화
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                  현재 브라우저(LocalStorage)에 즉시 저장되며, 교사 Google 계정으로 로그인하면 다른 전자칠판·PC에서도 학급 명단과 누적 기록을 안전하게 불러올 수 있습니다.
                </p>

                {user ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                      <div className="flex items-center gap-3 min-w-0">
                        <Cloud className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {user.displayName || '교사 계정'} ({user.email})
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {isSyncing
                              ? '클라우드와 동기화 중...'
                              : '클라우드 자동 동기화 활성화됨'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onGoogleSignOut()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>연결 해제</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isSyncing}
                        onClick={async () => {
                          setSyncError('');
                          const err = await onForceCloudUpload();
                          if (err) setSyncError(err);
                          else flashMsg('클라우드에 안전하게 올렸습니다.');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>현재 화면 클라우드에 올리기</span>
                      </button>
                      <button
                        type="button"
                        disabled={isSyncing}
                        onClick={async () => {
                          setSyncError('');
                          const err = await onForceCloudDownload();
                          if (err) setSyncError(err);
                          else flashMsg('클라우드 자료를 불러왔습니다.');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-800 dark:text-slate-100 text-xs font-bold transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>클라우드에서 다시 불러오기</span>
                      </button>
                    </div>

                    {syncError && (
                      <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300 leading-relaxed">
                        {syncError}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      disabled={authConnecting}
                      onClick={async () => {
                        setAuthError('');
                        setAuthConnecting(true);
                        try {
                          const errMsg = await onGoogleSignIn();
                          if (errMsg) {
                            setAuthError(errMsg);
                          }
                        } finally {
                          setAuthConnecting(false);
                        }
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 text-sm font-semibold text-slate-800 dark:text-slate-100 transition-colors"
                    >
                      <CloudOff className="w-4 h-4 text-slate-500" />
                      <span>
                        {authConnecting
                          ? 'Google 로그인 창 여는 중...'
                          : 'Google 계정으로 클라우드 동기화 연결'}
                      </span>
                    </button>

                    {authError && (
                      <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300 leading-relaxed">
                        {authError}
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    파일로 직접 백업하거나 다른 컴퓨터로 옮길 수도 있습니다.
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      ref={backupInputRef}
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setBackupError('');
                        const err = await onImportBackupJson(file);
                        if (err) setBackupError(err);
                        else flashMsg('백업 파일에서 데이터를 복원했습니다.');
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={onExportBackupJson}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>백업 파일 저장(.json)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => backupInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>백업 파일 불러오기</span>
                    </button>
                  </div>
                  {backupError && (
                    <p className="w-full text-xs font-semibold text-rose-600 dark:text-rose-400">
                      {backupError}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {section === 'roster' && (
            <div className="space-y-6">
              {/* 1. Excel File Upload (.xlsx / .xls / .csv) */}
              <div className="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/25 border border-blue-200 dark:border-blue-900/60">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      엑셀 파일로 학생 이름 한 번에 업로드
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadExcelRosterTemplate(data.students)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-300 dark:border-blue-800 bg-white dark:bg-slate-900 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-slate-800"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>엑셀 양식(.xlsx) 다운로드</span>
                  </button>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mb-3">
                  나이스(NEIS)나 학급 명렬표 엑셀 파일(.xlsx, .xls, .csv)을 선택하면 번호·이름 열을 자동으로 인식해 명단을 교체합니다.
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleExcelFileChange}
                  className="hidden"
                />

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors"
                  >
                    <Upload className="w-4 h-4" />
                    <span>엑셀 파일 선택 (.xlsx / .xls / .csv)</span>
                  </button>
                  {excelFileName && (
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      선택된 파일: {excelFileName}
                    </span>
                  )}
                </div>

                {excelError && (
                  <p className="mt-2.5 text-xs font-semibold text-red-600 dark:text-red-400">
                    {excelError}
                  </p>
                )}

                {excelPreview.length > 0 && (
                  <div className="mt-3 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {excelPreview.length}명의 학생이 인식되었습니다
                      </span>
                      <button
                        type="button"
                        onClick={handleApplyExcelRoster}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                      >
                        업로드 명단 전체 적용
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto text-xs text-slate-700 dark:text-slate-300">
                      {excelPreview.map((s) => (
                        <span
                          key={s.id}
                          className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono"
                        >
                          {s.number}. {s.name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Copy-Paste NEIS/Excel Text */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2 mb-2">
                  <Users className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    텍스트 복사·붙여넣기로 일괄 등록
                  </h3>
                </div>
                <textarea
                  rows={3}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={`1\t김민준\n2\t이서연\n3\t박도윤`}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-slate-100 mb-2.5"
                />
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {parsedTextPreview.length > 0
                      ? `${parsedTextPreview.length}명 인식됨`
                      : '번호와 이름을 붙여넣으세요'}
                  </span>
                  <button
                    type="button"
                    disabled={parsedTextPreview.length === 0}
                    onClick={handleApplyBulkRoster}
                    className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 disabled:opacity-40 text-white dark:text-slate-900 text-xs font-bold"
                  >
                    텍스트 명단 적용
                  </button>
                </div>
              </div>

              {/* 3. Add Single Student */}
              <form
                onSubmit={handleAddSingleStudent}
                className="flex flex-wrap items-end gap-2.5"
              >
                <div className="w-24">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    출석번호
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={newStuNum}
                    onChange={(e) => setNewStuNum(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="flex-1 min-w-[160px]">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    학생 이름 (개별 추가)
                  </label>
                  <input
                    type="text"
                    value={newStuName}
                    onChange={(e) => setNewStuName(e.target.value)}
                    maxLength={30}
                    placeholder="이름 입력"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!newStuName.trim() || data.students.length >= 60}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-bold disabled:opacity-40"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>추가</span>
                </button>
              </form>

              {/* 4. Editable Individual Student List */}
              <div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                  아래 표에서 학생 번호와 이름을 바로 수정할 수 있습니다.
                </p>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  {data.students.map((stu) => (
                    <div
                      key={stu.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 bg-white dark:bg-slate-900"
                    >
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <input
                          type="number"
                          min={1}
                          max={999}
                          aria-label={`${stu.name} 번호`}
                          value={stu.number}
                          onChange={(e) =>
                            handleUpdateStudentField(stu.id, {
                              number: Math.max(
                                1,
                                Math.min(999, parseInt(e.target.value, 10) || 1)
                              ),
                            })
                          }
                          className="w-16 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono tabular-nums text-xs font-bold text-slate-700 dark:text-slate-200"
                        />
                        <input
                          type="text"
                          maxLength={30}
                          aria-label={`${stu.number}번 학생 이름`}
                          value={stu.name}
                          onChange={(e) =>
                            handleUpdateStudentField(stu.id, {
                              name: e.target.value,
                            })
                          }
                          className={`flex-1 min-w-0 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-semibold ${
                            stu.isActive
                              ? 'text-slate-900 dark:text-slate-100'
                              : 'text-slate-400 line-through'
                          }`}
                        />
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateStudentField(stu.id, {
                              isActive: !stu.isActive,
                            })
                          }
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                            stu.isActive
                              ? 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                              : 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {stu.isActive ? '전출/숨김' : '활성화'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveStudent(stu.id)}
                          aria-label={`${stu.name} 삭제`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {section === 'tabs' && (
            <div className="space-y-6">
              {/* Add Tab Form */}
              <form
                onSubmit={handleAddTab}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  새 체크리스트 탭 추가
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      탭 이름
                    </label>
                    <input
                      type="text"
                      value={newTabTitle}
                      onChange={(e) => setNewTabTitle(e.target.value)}
                      maxLength={40}
                      placeholder="예: 방과후 점검"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      가로 체크 항목 (쉼표로 구분, 최대 20개)
                    </label>
                    <input
                      type="text"
                      value={newTabItems}
                      onChange={(e) => setNewTabItems(e.target.value)}
                      placeholder="예: 아침 등교, 알림장, 1인 1역"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      초기화 주기
                    </label>
                    <select
                      value={newTabCycle}
                      onChange={(e) =>
                        setNewTabCycle(e.target.value as ResetCycle)
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
                    >
                      <option value="daily">매일</option>
                      <option value="weekly">매주</option>
                      <option value="manual">수동</option>
                    </select>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={!newTabTitle.trim() || data.tabs.length >= 12}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-bold"
                  >
                    <Plus className="w-4 h-4" />
                    <span>탭 추가</span>
                  </button>
                </div>
              </form>

              {/* Existing Tabs & Horizontal Items */}
              <div className="space-y-4">
                {data.tabs.map((tab) => (
                  <div
                    key={tab.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <input
                        type="text"
                        value={tab.title}
                        maxLength={40}
                        onChange={(e) =>
                          handleUpdateTabField(tab.id, {
                            title: e.target.value,
                          })
                        }
                        className="font-bold text-sm px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`${tab.title} 초기화 주기`}
                          value={tab.resetCycle}
                          onChange={(e) =>
                            handleUpdateTabField(tab.id, {
                              resetCycle: e.target.value as ResetCycle,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                          <option value="daily">매일</option>
                          <option value="weekly">매주</option>
                          <option value="manual">수동</option>
                        </select>
                        <button
                          type="button"
                          disabled={data.tabs.length <= 1}
                          onClick={() => handleDeleteTab(tab.id)}
                          aria-label={`${tab.title} 탭 삭제`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 disabled:opacity-30"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Individual Horizontal Checklist Columns */}
                    <div>
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                        가로 체크리스트 항목 ({tab.items.length}/20개)
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2.5">
                        {tab.items.map((itemLabel, idx) => (
                          <div
                            key={`${tab.id}_edit_item_${idx}`}
                            className="flex items-center gap-1.5"
                          >
                            <span className="font-mono text-xs text-slate-400 w-5 text-right shrink-0">
                              {idx + 1}.
                            </span>
                            <input
                              type="text"
                              value={itemLabel}
                              maxLength={30}
                              onChange={(e) =>
                                handleRenameTabItem(tab.id, idx, e.target.value)
                              }
                              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-100"
                            />
                            <button
                              type="button"
                              disabled={tab.items.length <= 1}
                              onClick={() => handleDeleteTabItem(tab.id, idx)}
                              aria-label={`${itemLabel} 삭제`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 disabled:opacity-30"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>

                      {tab.items.length < 20 && (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={newItemDrafts[tab.id] ?? ''}
                            onChange={(e) =>
                              setNewItemDrafts((prev) => ({
                                ...prev,
                                [tab.id]: e.target.value,
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddTabItem(tab.id);
                              }
                            }}
                            maxLength={30}
                            placeholder="새 가로 체크 항목 이름 입력"
                            className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddTabItem(tab.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 text-xs font-bold whitespace-nowrap"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>항목 추가</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
