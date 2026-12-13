import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Download,
  GripVertical,
  Pencil,
  Plus,
  Rows3,
  Trash2,
  X,
} from 'lucide-react';
import { exportAssessmentsToCsv } from '../lib/csvExport';
import { getTodayDateString } from '../lib/defaultData';
import type {
  AssessmentUnit,
  Student,
  StudentScoreEntry,
} from '../types/classroom';

interface GradeReportViewProps {
  className: string;
  students: Student[];
  units: AssessmentUnit[];
  onSaveUnit: (unit: AssessmentUnit, options?: { silent?: boolean }) => void;
  onReorderUnits: (updatedUnits: AssessmentUnit[]) => void;
  onDeleteUnit: (unitId: string) => void;
}

const NUMBER_BADGE_COLORS = [
  'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
  'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
];

const SUBJECT_PRESETS = [
  '국어',
  '수학',
  '바른생활',
  '슬기로운생활',
  '즐거운생활',
  '받아쓰기',
];

const SUBJECT_TEXT_CLASS: Record<string, string> = {
  국어: 'text-rose-600 dark:text-rose-400',
  수학: 'text-sky-600 dark:text-sky-400',
  바른생활: 'text-emerald-600 dark:text-emerald-400',
  슬기로운생활: 'text-amber-700 dark:text-amber-400',
  즐거운생활: 'text-violet-600 dark:text-violet-400',
  받아쓰기: 'text-orange-600 dark:text-orange-400',
};

function getSubjectTextClass(subject: string): string {
  return (
    SUBJECT_TEXT_CLASS[subject] ?? 'text-amber-800 dark:text-amber-300'
  );
}

function areScoresEqual(
  a: Record<string, StudentScoreEntry>,
  b: Record<string, StudentScoreEntry>
): boolean {
  const keysA = Object.keys(a).filter(
    (k) => a[k] && (a[k].score !== null || Boolean(a[k].note?.trim()))
  );
  const keysB = Object.keys(b).filter(
    (k) => b[k] && (b[k].score !== null || Boolean(b[k].note?.trim()))
  );
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    const ea = a[k];
    const eb = b[k];
    if (!eb) return false;
    if (ea.score !== eb.score) return false;
    if ((ea.note ?? '').trim() !== (eb.note ?? '').trim()) return false;
  }
  return true;
}

export const GradeReportView: React.FC<GradeReportViewProps> = ({
  className,
  students,
  units,
  onSaveUnit,
  onReorderUnits,
  onDeleteUnit,
}) => {
  const activeStudents = useMemo(
    () =>
      [...students]
        .filter((s) => s.isActive)
        .sort((a, b) => a.number - b.number),
    [students]
  );

  const [splitPref, setSplitPref] = useState<'auto' | 'single' | 'split'>('auto');
  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');

  // Draft scores map keyed by unitId -> studentId -> StudentScoreEntry
  const [draftScoresByUnit, setDraftScoresByUnit] = useState<
    Record<string, Record<string, StudentScoreEntry>>
  >({});

  // Quick Add / Edit column modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [subjectInput, setSubjectInput] = useState('국어');
  const [unitNameInput, setUnitNameInput] = useState('');
  const [dateInput, setDateInput] = useState(() => getTodayDateString());
  const [maxScoreInput, setMaxScoreInput] = useState('100');

  // Inline rename column title on double-click/click
  const [inlineRenamingUnitId, setInlineRenamingUnitId] = useState<string | null>(
    null
  );
  const [inlineUnitNameDraft, setInlineUnitNameDraft] = useState('');

  // Confirm delete column modal
  const [deleteTargetUnit, setDeleteTargetUnit] =
    useState<AssessmentUnit | null>(null);

  // Drag-and-drop column reordering state
  const [draggedUnitId, setDraggedUnitId] = useState<string | null>(null);
  const [dragOverUnitId, setDragOverUnitId] = useState<string | null>(null);

  // Cell memo popover
  const [noteEditor, setNoteEditor] = useState<{
    unitId: string;
    studentId: string;
    studentLabel: string;
    unitLabel: string;
    noteDraft: string;
  } | null>(null);

  // Cell refs keyed by `${unitId}__${studentId}` for vertical Enter/Arrow navigation
  const cellRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Sync incoming units into draft map cleanly when units load/change
  useEffect(() => {
    setDraftScoresByUnit((prev) => {
      const next: Record<string, Record<string, StudentScoreEntry>> = {};
      for (const u of units) {
        const existingDraft = prev[u.id];
        if (!existingDraft || areScoresEqual(existingDraft, u.scores ?? {})) {
          next[u.id] = u.scores ?? {};
        } else {
          next[u.id] = existingDraft;
        }
      }
      return next;
    });
  }, [units]);

  const sortedUnits = useMemo(
    () =>
      [...units].sort((a, b) => {
        const oa = a.order ?? Number.MAX_SAFE_INTEGER;
        const ob = b.order ?? Number.MAX_SAFE_INTEGER;
        if (oa !== ob) return oa - ob;
        return a.date.localeCompare(b.date);
      }),
    [units]
  );

  const uniqueSubjects = useMemo(() => {
    const set = new Set<string>();
    for (const u of sortedUnits) {
      if (u.subject.trim()) set.add(u.subject.trim());
    }
    return Array.from(set);
  }, [sortedUnits]);

  useEffect(() => {
    if (subjectFilter !== 'ALL' && !uniqueSubjects.includes(subjectFilter)) {
      setSubjectFilter('ALL');
    }
  }, [subjectFilter, uniqueSubjects]);

  const displayUnits = useMemo(() => {
    if (subjectFilter === 'ALL') return sortedUnits;
    return sortedUnits.filter((u) => u.subject === subjectFilter);
  }, [sortedUnits, subjectFilter]);

  const hasUnsavedChanges = useMemo(
    () =>
      sortedUnits.some((u) => {
        const draft = draftScoresByUnit[u.id];
        if (!draft) return false;
        return !areScoresEqual(draft, u.scores ?? {});
      }),
    [sortedUnits, draftScoresByUnit]
  );

  const useSplitView =
    splitPref === 'split'
      ? activeStudents.length > 10
      : splitPref === 'single'
        ? false
        : activeStudents.length > 16 && displayUnits.length <= 6;

  const commitUnitDraft = (unitId: string, silent = true) => {
    const targetUnit = sortedUnits.find((u) => u.id === unitId);
    if (!targetUnit) return;
    const draft = draftScoresByUnit[unitId] ?? targetUnit.scores ?? {};
    if (areScoresEqual(draft, targetUnit.scores ?? {})) return;
    onSaveUnit({ ...targetUnit, scores: draft }, { silent });
  };

  const commitAllDrafts = () => {
    let savedAny = false;
    for (const unit of sortedUnits) {
      const draft = draftScoresByUnit[unit.id];
      if (draft && !areScoresEqual(draft, unit.scores ?? {})) {
        onSaveUnit({ ...unit, scores: draft }, { silent: true });
        savedAny = true;
      }
    }
    if (savedAny) {
      // Trigger one non-silent confirmation on the first modified unit or via toast
      const firstChanged = sortedUnits.find((u) => {
        const draft = draftScoresByUnit[u.id];
        return draft && !areScoresEqual(draft, u.scores ?? {});
      });
      if (firstChanged) {
        onSaveUnit(
          {
            ...firstChanged,
            scores: draftScoresByUnit[firstChanged.id] ?? firstChanged.scores,
          },
          { silent: false }
        );
      }
    }
  };

  const handleCellScoreChange = (
    unit: AssessmentUnit,
    studentId: string,
    rawValue: string
  ) => {
    setDraftScoresByUnit((prev) => {
      const unitMap = { ...(prev[unit.id] ?? unit.scores ?? {}) };
      const existingNote = unitMap[studentId]?.note ?? '';

      if (rawValue.trim() === '') {
        if (!existingNote.trim()) {
          delete unitMap[studentId];
        } else {
          unitMap[studentId] = { score: null, note: existingNote };
        }
        return { ...prev, [unit.id]: unitMap };
      }

      const num = Number(rawValue);
      if (!Number.isFinite(num)) return prev;
      const clamped = Math.max(0, Math.min(unit.maxScore, num));

      unitMap[studentId] = {
        score: clamped,
        ...(existingNote ? { note: existingNote } : {}),
      };
      return { ...prev, [unit.id]: unitMap };
    });
  };

  const handleReorderByOffset = (unitId: string, delta: -1 | 1) => {
    const visibleIdx = displayUnits.findIndex((u) => u.id === unitId);
    const targetVisibleIdx = visibleIdx + delta;
    if (
      visibleIdx < 0 ||
      targetVisibleIdx < 0 ||
      targetVisibleIdx >= displayUnits.length
    ) {
      return;
    }

    const neighborId = displayUnits[targetVisibleIdx].id;
    const nextFull = [...sortedUnits];
    const fullIdxA = nextFull.findIndex((u) => u.id === unitId);
    const fullIdxB = nextFull.findIndex((u) => u.id === neighborId);
    if (fullIdxA < 0 || fullIdxB < 0) return;

    const temp = nextFull[fullIdxA];
    nextFull[fullIdxA] = nextFull[fullIdxB];
    nextFull[fullIdxB] = temp;

    const normalized = nextFull.map((u, idx) => ({ ...u, order: idx }));
    onReorderUnits(normalized);
  };

  const handleReorderDrop = (sourceUnitId: string, targetUnitId: string) => {
    if (!sourceUnitId || sourceUnitId === targetUnitId) return;
    const nextFull = [...sortedUnits];
    const fromIdx = nextFull.findIndex((u) => u.id === sourceUnitId);
    const toIdx = nextFull.findIndex((u) => u.id === targetUnitId);
    if (fromIdx < 0 || toIdx < 0) return;

    const [moved] = nextFull.splice(fromIdx, 1);
    nextFull.splice(toIdx, 0, moved);

    const normalized = nextFull.map((u, idx) => ({ ...u, order: idx }));
    onReorderUnits(normalized);
  };

  const openCreateModal = () => {
    setEditingUnitId(null);
    setSubjectInput(
      subjectFilter !== 'ALL' ? subjectFilter : SUBJECT_PRESETS[0]
    );
    setUnitNameInput('');
    setDateInput(getTodayDateString());
    setMaxScoreInput('100');
    setFormOpen(true);
  };

  const openEditModal = (unit: AssessmentUnit) => {
    setEditingUnitId(unit.id);
    setSubjectInput(unit.subject);
    setUnitNameInput(unit.unitName);
    setDateInput(unit.date);
    setMaxScoreInput(String(unit.maxScore));
    setFormOpen(true);
  };

  const handleSubmitColumnForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSubject = subjectInput.trim().slice(0, 30);
    const cleanUnitName = unitNameInput.trim().slice(0, 50);
    if (!cleanSubject || !cleanUnitName || !dateInput) return;

    const parsedMax = Number(maxScoreInput);
    const safeMax = Number.isFinite(parsedMax)
      ? Math.max(1, Math.min(1000, Math.round(parsedMax)))
      : 100;

    if (editingUnitId) {
      const target = sortedUnits.find((u) => u.id === editingUnitId);
      if (target) {
        onSaveUnit({
          ...target,
          subject: cleanSubject,
          unitName: cleanUnitName,
          date: dateInput,
          maxScore: safeMax,
          scores: draftScoresByUnit[target.id] ?? target.scores,
        });
      }
    } else {
      const nextOrder =
        sortedUnits.length > 0
          ? Math.max(...sortedUnits.map((u, i) => u.order ?? i)) + 1
          : 0;
      const newId = `unit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      onSaveUnit({
        id: newId,
        subject: cleanSubject,
        unitName: cleanUnitName,
        date: dateInput,
        maxScore: safeMax,
        order: nextOrder,
        scores: {},
      });
    }

    setFormOpen(false);
    setEditingUnitId(null);
  };

  const handleCommitInlineRename = (unit: AssessmentUnit) => {
    const trimmed = inlineUnitNameDraft.trim().slice(0, 50);
    if (trimmed && trimmed !== unit.unitName) {
      onSaveUnit(
        {
          ...unit,
          unitName: trimmed,
          scores: draftScoresByUnit[unit.id] ?? unit.scores,
        },
        { silent: true }
      );
    }
    setInlineRenamingUnitId(null);
  };

  const columnStatsMap = useMemo(() => {
    const map = new Map<
      string,
      { avg: number | null; pct: number; count: number }
    >();
    for (const unit of displayUnits) {
      const scoreMap = draftScoresByUnit[unit.id] ?? unit.scores ?? {};
      let sum = 0;
      let count = 0;
      for (const stu of activeStudents) {
        const entry = scoreMap[stu.id];
        if (
          entry &&
          entry.score !== null &&
          entry.score !== undefined &&
          Number.isFinite(entry.score)
        ) {
          sum += Number(entry.score);
          count += 1;
        }
      }
      const avg = count > 0 ? Math.round((sum / count) * 10) / 10 : null;
      const pct =
        avg !== null && unit.maxScore > 0
          ? Math.min(100, Math.round((avg / unit.maxScore) * 100))
          : 0;
      map.set(unit.id, { avg, pct, count });
    }
    return map;
  }, [displayUnits, draftScoresByUnit, activeStudents]);

  const allSameMaxScore = useMemo(() => {
    if (displayUnits.length === 0) return true;
    const first = displayUnits[0].maxScore;
    return displayUnits.every((u) => u.maxScore === first);
  }, [displayUnits]);

  const renderPanel = (
    panelStudents: Student[],
    startIndexOffset: number,
    showAddColAndToggle: boolean,
    panelLabel: string
  ) => {
    const isDenseSingle = !useSplitView && panelStudents.length > 20;
    const colWidthClass = useSplitView
      ? 'flex-1 min-w-[78px]'
      : 'flex-1 min-w-[92px]';
    const nameWidthClass = 'w-[104px] md:w-[116px]';
    const summaryWidthClass = useSplitView ? 'w-[54px]' : 'w-[66px]';

    return (
      <div className="h-full flex-1 min-w-0 w-full rounded-3xl border-2 border-[#EFE2CD] dark:border-[#2A324B] bg-white dark:bg-[#192033] overflow-hidden flex flex-col shadow-xs">
        <div className="flex-1 min-h-0 overflow-x-auto overflow-y-hidden">
          <div className="h-full min-w-fit w-full flex flex-col">
            {/* Sticky-style Flex Header Row (Matches RosterMatrixView) */}
            <div className="shrink-0 flex items-stretch bg-[#FFF8EB] dark:bg-[#141A2B] border-b-2 border-[#EFE2CD] dark:border-[#2A324B]">
              {/* Left Student Header + 1단/2단 Toggle */}
              <div
                className={`${nameWidthClass} shrink-0 px-2 py-1.5 border-r-2 border-[#EFE2CD] dark:border-[#2A324B] flex items-center justify-between gap-1`}
              >
                <span className="font-display text-xs text-amber-950 dark:text-amber-100 whitespace-nowrap">
                  {panelLabel}
                </span>
                {showAddColAndToggle && activeStudents.length > 10 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSplitPref(useSplitView ? 'single' : 'split')
                    }
                    title={
                      useSplitView
                        ? '1줄(세로)로 보기'
                        : '2단(좌·우)으로 크게 보기'
                    }
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg border border-amber-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-amber-50 text-[10px] font-bold text-amber-900 dark:text-slate-200 whitespace-nowrap shrink-0"
                  >
                    {useSplitView ? (
                      <>
                        <Rows3 className="w-3 h-3" />
                        <span>1단</span>
                      </>
                    ) : (
                      <>
                        <Columns2 className="w-3 h-3" />
                        <span>2단</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* Horizontal Assessment Columns */}
              {displayUnits.map((unit, colIdx) => {
                const stat = columnStatsMap.get(unit.id) ?? {
                  avg: null,
                  pct: 0,
                  count: 0,
                };
                const isInlineRenaming = inlineRenamingUnitId === unit.id;
                const isDragOver =
                  dragOverUnitId === unit.id && draggedUnitId !== unit.id;

                return (
                  <div
                    key={unit.id}
                    draggable={!isInlineRenaming}
                    onDragStart={(e) => {
                      setDraggedUnitId(unit.id);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', unit.id);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverUnitId !== unit.id) {
                        setDragOverUnitId(unit.id);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverUnitId === unit.id) {
                        setDragOverUnitId(null);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const srcId =
                        draggedUnitId || e.dataTransfer.getData('text/plain');
                      setDraggedUnitId(null);
                      setDragOverUnitId(null);
                      if (srcId) {
                        handleReorderDrop(srcId, unit.id);
                      }
                    }}
                    onDragEnd={() => {
                      setDraggedUnitId(null);
                      setDragOverUnitId(null);
                    }}
                    className={`${colWidthClass} px-1.5 py-1.5 border-r border-[#F2E7D5] dark:border-[#262E45] flex flex-col justify-between transition-colors ${
                      isDragOver
                        ? 'bg-orange-100/75 dark:bg-orange-950/50 ring-2 ring-inset ring-orange-400'
                        : draggedUnitId === unit.id
                          ? 'opacity-50'
                          : ''
                    }`}
                  >
                    {isInlineRenaming ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleCommitInlineRename(unit);
                        }}
                      >
                        <input
                          type="text"
                          autoFocus
                          value={inlineUnitNameDraft}
                          maxLength={50}
                          onChange={(e) =>
                            setInlineUnitNameDraft(e.target.value)
                          }
                          onBlur={() => handleCommitInlineRename(unit)}
                          className="w-full px-1 py-0.5 rounded border border-orange-400 bg-white dark:bg-slate-900 text-[11px] font-bold text-slate-900 dark:text-slate-100"
                        />
                      </form>
                    ) : (
                      <div className="space-y-1 text-center">
                        {/* Subject + Max Score tiny metadata line */}
                        <div className="flex items-center justify-center gap-1 text-[10px] leading-none">
                          <GripVertical
                            className="w-2.5 h-2.5 text-amber-400/80 dark:text-slate-600 cursor-grab shrink-0"
                            aria-hidden="true"
                          />
                          <span
                            className={`font-bold truncate ${getSubjectTextClass(
                              unit.subject
                            )}`}
                          >
                            {unit.subject}
                          </span>
                          <span className="text-amber-900/45 dark:text-slate-500 font-mono shrink-0">
                            /{unit.maxScore}
                          </span>
                        </div>

                        {/* Unit Title (clickable inline rename) */}
                        <span
                          onClick={() => {
                            setInlineUnitNameDraft(unit.unitName);
                            setInlineRenamingUnitId(unit.id);
                          }}
                          title={`${unit.subject} · ${unit.unitName} (${unit.date}, ${unit.maxScore}점 만점) — 클릭하여 이름 수정`}
                          className="font-display text-[11px] md:text-xs leading-tight text-slate-800 dark:text-slate-100 truncate block cursor-pointer hover:text-orange-600 dark:hover:text-orange-400"
                        >
                          {unit.unitName}
                        </span>

                        {/* Reorder (< >) + Edit + Delete Controls */}
                        <div className="flex items-center justify-center gap-0.5">
                          <button
                            type="button"
                            disabled={colIdx === 0}
                            onClick={() => handleReorderByOffset(unit.id, -1)}
                            title="왼쪽으로 순서 이동"
                            aria-label={`${unit.unitName} 왼쪽으로 이동`}
                            className="p-0.5 rounded hover:bg-amber-100 dark:hover:bg-slate-800 disabled:opacity-25 text-slate-500 hover:text-orange-600"
                          >
                            <ChevronLeft className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(unit)}
                            title="과목·단원·만점 수정"
                            aria-label={`${unit.unitName} 정보 수정`}
                            className="p-0.5 rounded hover:bg-amber-100 dark:hover:bg-slate-800 text-slate-500 hover:text-orange-600"
                          >
                            <Pencil className="w-2.5 h-2.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTargetUnit(unit)}
                            title={`${unit.unitName} 항목 삭제`}
                            aria-label={`${unit.unitName} 항목 삭제`}
                            className="p-0.5 rounded hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                          <button
                            type="button"
                            disabled={colIdx === displayUnits.length - 1}
                            onClick={() => handleReorderByOffset(unit.id, 1)}
                            title="오른쪽으로 순서 이동"
                            aria-label={`${unit.unitName} 오른쪽으로 이동`}
                            className="p-0.5 rounded hover:bg-amber-100 dark:hover:bg-slate-800 disabled:opacity-25 text-slate-500 hover:text-orange-600"
                          >
                            <ChevronRight className="w-3 h-3" />
                          </button>
                        </div>

                        {/* Class Average Progress Bar + Avg Number */}
                        <div className="flex items-center gap-1 px-0.5">
                          <div className="flex-1 h-1 rounded-full bg-amber-100/90 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-200 ${
                                stat.pct >= 85 && stat.count > 0
                                  ? 'bg-emerald-500'
                                  : 'bg-orange-400 dark:bg-orange-500'
                              }`}
                              style={{ width: `${stat.pct}%` }}
                            />
                          </div>
                          <span className="font-mono tabular-nums text-[9px] font-bold text-amber-900/75 dark:text-slate-400 shrink-0">
                            {stat.avg !== null ? stat.avg : '-'}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Add Horizontal Assessment Column (Just like RosterMatrixView "+ 추가") */}
              {showAddColAndToggle && (
                <div className="w-[70px] shrink-0 px-1 py-1.5 border-r border-[#F2E7D5] dark:border-[#262E45] flex items-center justify-center">
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="w-full py-1.5 px-1 rounded-xl border border-dashed border-amber-300 dark:border-slate-700 hover:border-orange-400 text-[11px] font-bold text-amber-800 dark:text-slate-300 hover:text-orange-600 inline-flex items-center justify-center gap-0.5 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>추가</span>
                  </button>
                </div>
              )}

              {/* Student Average Summary Header (Analogous to "별도장") */}
              <div
                className={`${summaryWidthClass} shrink-0 px-1 py-1.5 flex flex-col items-center justify-center`}
              >
                <span className="font-display text-[11px] text-amber-950 dark:text-amber-100 whitespace-nowrap">
                  평균
                </span>
                {!allSameMaxScore && displayUnits.length > 0 && (
                  <span className="text-[9px] text-amber-900/55 dark:text-slate-400 whitespace-nowrap">
                    100환산
                  </span>
                )}
              </div>
            </div>

            {/* Zero-Scroll Flex Body Rows */}
            <div className="flex-1 min-h-0 flex flex-col divide-y divide-[#F5EBDC] dark:divide-[#262E45]">
              {panelStudents.map((student, localIdx) => {
                const globalIdx = startIndexOffset + localIdx;
                const badgeColor =
                  NUMBER_BADGE_COLORS[globalIdx % NUMBER_BADGE_COLORS.length];

                // Compute student cumulative average across displayUnits
                let rawSum = 0;
                let pctSum = 0;
                let scoredCount = 0;
                for (const unit of displayUnits) {
                  const scoreMap =
                    draftScoresByUnit[unit.id] ?? unit.scores ?? {};
                  const entry = scoreMap[student.id];
                  if (
                    entry &&
                    entry.score !== null &&
                    entry.score !== undefined &&
                    Number.isFinite(entry.score)
                  ) {
                    const val = Number(entry.score);
                    rawSum += val;
                    pctSum += unit.maxScore > 0 ? (val / unit.maxScore) * 100 : 0;
                    scoredCount += 1;
                  }
                }
                const rowAvg =
                  scoredCount > 0
                    ? allSameMaxScore
                      ? Math.round((rawSum / scoredCount) * 10) / 10
                      : Math.round((pctSum / scoredCount) * 10) / 10
                    : null;

                return (
                  <div
                    key={student.id}
                    className="flex-1 min-h-0 flex items-stretch even:bg-[#FFFDF9] dark:even:bg-[#1D243A]/50 hover:bg-amber-50/50 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    {/* Student Number + Name */}
                    <div
                      className={`${nameWidthClass} shrink-0 px-2 border-r-2 border-[#EFE2CD] dark:border-[#2A324B] flex items-center gap-1.5`}
                    >
                      <span
                        className={`rounded-full flex items-center justify-center font-mono tabular-nums font-bold shrink-0 ${
                          isDenseSingle
                            ? 'w-4 h-4 text-[10px]'
                            : 'w-[18px] h-[18px] md:w-5 md:h-5 text-[10px]'
                        } ${badgeColor}`}
                      >
                        {student.number}
                      </span>
                      <span
                        className={`font-bold truncate leading-none text-slate-900 dark:text-slate-100 ${
                          isDenseSingle ? 'text-xs' : 'text-xs md:text-[13px]'
                        }`}
                      >
                        {student.name}
                      </span>
                    </div>

                    {/* Score Cells */}
                    {displayUnits.map((unit) => {
                      const scoreMap =
                        draftScoresByUnit[unit.id] ?? unit.scores ?? {};
                      const entry = scoreMap[student.id];
                      const val =
                        entry &&
                        entry.score !== null &&
                        entry.score !== undefined
                          ? String(entry.score)
                          : '';
                      const ratio =
                        val !== '' && unit.maxScore > 0
                          ? Number(val) / unit.maxScore
                          : null;
                      const hasNote = Boolean(entry?.note?.trim());

                      return (
                        <div
                          key={`${student.id}__${unit.id}`}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            setNoteEditor({
                              unitId: unit.id,
                              studentId: student.id,
                              studentLabel: `${student.number}번 ${student.name}`,
                              unitLabel: `${unit.subject} · ${unit.unitName}`,
                              noteDraft: entry?.note ?? '',
                            });
                          }}
                          title={
                            hasNote
                              ? `메모: ${entry?.note} (우클릭으로 메모 수정)`
                              : '점수 입력 (우클릭으로 메모 입력)'
                          }
                          className={`${colWidthClass} p-0.5 border-r border-[#F5EBDC]/70 dark:border-[#262E45]/70 flex items-center justify-center relative`}
                        >
                          <input
                            ref={(el) => {
                              cellRefs.current[`${unit.id}__${student.id}`] =
                                el;
                            }}
                            type="number"
                            min={0}
                            max={unit.maxScore}
                            step="any"
                            aria-label={`${student.number}번 ${student.name} - ${unit.subject} ${unit.unitName} 점수`}
                            value={val}
                            placeholder="-"
                            onChange={(e) =>
                              handleCellScoreChange(
                                unit,
                                student.id,
                                e.target.value
                              )
                            }
                            onBlur={() => commitUnitDraft(unit.id, true)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === 'ArrowDown') {
                                e.preventDefault();
                                const allIdx = activeStudents.findIndex(
                                  (s) => s.id === student.id
                                );
                                const nextStudent = activeStudents[allIdx + 1];
                                if (nextStudent) {
                                  const nextEl =
                                    cellRefs.current[
                                      `${unit.id}__${nextStudent.id}`
                                    ];
                                  nextEl?.focus();
                                  nextEl?.select();
                                } else {
                                  commitUnitDraft(unit.id, false);
                                }
                              } else if (e.key === 'ArrowUp') {
                                e.preventDefault();
                                const allIdx = activeStudents.findIndex(
                                  (s) => s.id === student.id
                                );
                                const prevStudent = activeStudents[allIdx - 1];
                                if (prevStudent) {
                                  const prevEl =
                                    cellRefs.current[
                                      `${unit.id}__${prevStudent.id}`
                                    ];
                                  prevEl?.focus();
                                  prevEl?.select();
                                }
                              }
                            }}
                            className={`w-full max-w-[68px] text-center font-mono tabular-nums font-bold rounded-xl border transition-colors focus:outline-none focus:border-orange-400 focus:bg-white dark:focus:bg-slate-900 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
                              isDenseSingle
                                ? 'h-[86%] max-h-[22px] text-xs'
                                : 'h-[84%] max-h-[30px] text-xs md:text-sm'
                            } ${
                              val !== ''
                                ? ratio !== null && ratio >= 0.9
                                  ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                                  : ratio !== null && ratio < 0.6
                                    ? 'border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400'
                                    : 'border-[#E6D6BE] dark:border-slate-700 bg-[#FFFDF9] dark:bg-slate-900/70 text-slate-900 dark:text-slate-100'
                                : 'border-transparent bg-[#FAF5EB] dark:bg-[#222A42] hover:bg-amber-100/60 dark:hover:bg-[#2B3554] text-amber-300 dark:text-slate-500 placeholder:text-amber-900/25 dark:placeholder:text-slate-600'
                            }`}
                          />
                          {hasNote && (
                            <span
                              aria-hidden="true"
                              className="w-1.5 h-1.5 rounded-full bg-orange-500 absolute top-1 right-1.5 pointer-events-none"
                            />
                          )}
                        </div>
                      );
                    })}

                    {/* Spacer under "+ 추가" */}
                    {showAddColAndToggle && (
                      <div className="w-[70px] shrink-0 border-r border-[#F5EBDC]/70 dark:border-[#262E45]/70" />
                    )}

                    {/* Row Average Summary */}
                    <div
                      className={`${summaryWidthClass} shrink-0 px-1 flex items-center justify-center whitespace-nowrap font-mono tabular-nums`}
                    >
                      {rowAvg !== null ? (
                        <span className="text-xs md:text-[13px] font-bold text-orange-600 dark:text-orange-400">
                          {rowAvg}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-300 dark:text-slate-600">
                          -
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const subjectLabelForCsv =
    subjectFilter === 'ALL' ? '전체과목' : subjectFilter;

  return (
    <div className="h-full w-full flex flex-col gap-2.5 overflow-hidden">
      {/* Compact Top Control Strip */}
      <div className="rounded-2xl border-2 border-[#EFE2CD] dark:border-[#2A324B] bg-white dark:bg-[#192033] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2.5 shrink-0 shadow-xs">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="flex items-center gap-1.5 shrink-0">
            <BarChart3 className="w-4 h-4 text-orange-500 shrink-0" />
            <h1 className="font-display text-base md:text-lg text-amber-950 dark:text-amber-100 whitespace-nowrap">
              평가 누적 리포트
            </h1>
          </div>

          <span
            aria-hidden="true"
            className="text-amber-300 dark:text-slate-700 hidden sm:inline"
          >
            ·
          </span>

          {/* Subject Filter Chips */}
          <div className="flex items-center gap-1 flex-wrap">
            <button
              type="button"
              onClick={() => setSubjectFilter('ALL')}
              className={`px-2.5 py-1 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap ${
                subjectFilter === 'ALL'
                  ? 'bg-amber-950 text-white border-amber-950 dark:bg-amber-100 dark:text-amber-950 dark:border-amber-100'
                  : 'bg-[#FFF9EE] dark:bg-slate-800 border-[#EFE2CD] dark:border-slate-700 text-amber-900/75 dark:text-slate-300 hover:bg-amber-50 dark:hover:bg-slate-700'
              }`}
            >
              전체 ({sortedUnits.length})
            </button>
            {uniqueSubjects.map((subj) => {
              const count = sortedUnits.filter((u) => u.subject === subj).length;
              const active = subjectFilter === subj;
              return (
                <button
                  key={subj}
                  type="button"
                  onClick={() => setSubjectFilter(subj)}
                  className={`px-2.5 py-1 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-orange-500 text-white border-orange-500'
                      : 'bg-white dark:bg-slate-800 border-[#EFE2CD] dark:border-slate-700 text-amber-900/80 dark:text-slate-300 hover:bg-amber-50 dark:hover:bg-slate-700'
                  }`}
                >
                  {subj} ({count})
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          <span className="text-[11px] text-amber-900/60 dark:text-slate-400 hidden xl:inline mr-1">
            헤더 드래그 또는 &lt; &gt; 순서 변경 · 우클릭 메모
          </span>

          {hasUnsavedChanges && (
            <button
              type="button"
              onClick={commitAllDrafts}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              <span>점수 저장</span>
            </button>
          )}

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>가로항목 추가</span>
          </button>

          <button
            type="button"
            disabled={displayUnits.length === 0}
            onClick={() => {
              if (hasUnsavedChanges) commitAllDrafts();
              exportAssessmentsToCsv(
                className,
                subjectLabelForCsv,
                displayUnits,
                activeStudents
              );
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#EFE2CD] dark:border-slate-700 bg-[#FFF9EE] dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-slate-700 disabled:opacity-40 text-amber-950 dark:text-slate-200 text-xs font-bold transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-orange-500" />
            <span>CSV 저장</span>
          </button>
        </div>
      </div>

      {/* Main Roster Matrix (1단 / 2단 split matching 슬기로운 학교 생활) */}
      <div className="flex-1 min-h-0 flex items-stretch gap-2.5 md:gap-3 overflow-hidden">
        {useSplitView ? (
          <>
            {(() => {
              const mid = Math.ceil(activeStudents.length / 2);
              const leftStudents = activeStudents.slice(0, mid);
              const rightStudents = activeStudents.slice(mid);
              return (
                <>
                  {renderPanel(
                    leftStudents,
                    0,
                    false,
                    `${leftStudents[0]?.number ?? 1}~${
                      leftStudents[leftStudents.length - 1]?.number ?? mid
                    }번`
                  )}
                  {renderPanel(
                    rightStudents,
                    mid,
                    true,
                    `${rightStudents[0]?.number ?? mid + 1}~${
                      rightStudents[rightStudents.length - 1]?.number ??
                      activeStudents.length
                    }`
                  )}
                </>
              );
            })()}
          </>
        ) : (
          renderPanel(
            activeStudents,
            0,
            true,
            `우리 반 (${activeStudents.length}명)`
          )
        )}
      </div>

      {/* Add / Edit Horizontal Column Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <form
            onSubmit={handleSubmitColumnForm}
            className="w-full max-w-lg rounded-3xl border-2 border-[#EFE2CD] dark:border-[#2A324B] bg-white dark:bg-[#192033] p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg text-amber-950 dark:text-amber-100">
                {editingUnitId ? '가로항목(평가) 수정' : '새 가로항목(평가) 추가'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setEditingUnitId(null);
                }}
                aria-label="닫기"
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <span className="block text-xs font-bold text-amber-900/75 dark:text-slate-300 mb-1.5">
                과목 빠른 선택
              </span>
              <div className="flex flex-wrap gap-1.5">
                {SUBJECT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSubjectInput(preset)}
                    className={`px-2.5 py-1 rounded-xl text-xs font-bold border transition-colors ${
                      subjectInput === preset
                        ? 'bg-orange-500 text-white border-orange-500'
                        : 'bg-[#FFF9EE] dark:bg-slate-800 border-[#EFE2CD] dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-amber-50'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-amber-900/80 dark:text-slate-300 mb-1">
                  과목명
                </label>
                <input
                  type="text"
                  required
                  maxLength={30}
                  value={subjectInput}
                  onChange={(e) => setSubjectInput(e.target.value)}
                  placeholder="예: 국어, 수학, 받아쓰기"
                  className="w-full px-3 py-2 rounded-xl border border-[#EFE2CD] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-amber-900/80 dark:text-slate-300 mb-1">
                  만점 (배점)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    required
                    min={1}
                    max={1000}
                    value={maxScoreInput}
                    onChange={(e) => setMaxScoreInput(e.target.value)}
                    className="w-24 px-3 py-2 rounded-xl border border-[#EFE2CD] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                  />
                  {[100, 20, 10].map((presetMax) => (
                    <button
                      key={presetMax}
                      type="button"
                      onClick={() => setMaxScoreInput(String(presetMax))}
                      className={`px-2 py-1.5 rounded-lg text-xs font-mono font-bold border ${
                        maxScoreInput === String(presetMax)
                          ? 'bg-amber-950 text-white border-amber-950 dark:bg-amber-100 dark:text-amber-950'
                          : 'border-[#EFE2CD] dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {presetMax}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-amber-900/80 dark:text-slate-300 mb-1">
                  단원 / 평가 항목명
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  maxLength={50}
                  value={unitNameInput}
                  onChange={(e) => setUnitNameInput(e.target.value)}
                  placeholder="예: 1단원 단원평가, 받아쓰기 3급"
                  className="w-full px-3 py-2 rounded-xl border border-[#EFE2CD] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-amber-900/80 dark:text-slate-300 mb-1">
                  실시 날짜
                </label>
                <input
                  type="date"
                  required
                  value={dateInput}
                  onChange={(e) => setDateInput(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-[#EFE2CD] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-semibold text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setEditingUnitId(null);
                }}
                className="px-4 py-2 rounded-xl border border-[#EFE2CD] dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                취소
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs md:text-sm font-bold transition-colors"
              >
                <Check className="w-4 h-4" />
                <span>{editingUnitId ? '수정 저장' : '항목 추가'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTargetUnit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-3xl border-2 border-[#EFE2CD] dark:border-[#2A324B] bg-white dark:bg-[#192033] p-5 shadow-2xl space-y-4">
            <h2 className="font-display text-lg text-amber-950 dark:text-amber-100">
              가로항목 삭제
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              <strong className="text-amber-950 dark:text-white">
                [{deleteTargetUnit.subject}] {deleteTargetUnit.unitName}
              </strong>{' '}
              항목과 입력된 학생 점수를 삭제할까요?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTargetUnit(null)}
                className="px-4 py-2 rounded-xl border border-[#EFE2CD] dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                취소
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteUnit(deleteTargetUnit.id);
                  setDeleteTargetUnit(null);
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
              >
                삭제하기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Right-Click Cell Memo Modal */}
      {noteEditor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const targetUnit = sortedUnits.find(
                (u) => u.id === noteEditor.unitId
              );
              if (!targetUnit) {
                setNoteEditor(null);
                return;
              }
              const unitMap = {
                ...(draftScoresByUnit[targetUnit.id] ??
                  targetUnit.scores ??
                  {}),
              };
              const curScore = unitMap[noteEditor.studentId]?.score ?? null;
              const trimmed = noteEditor.noteDraft.trim().slice(0, 60);
              if (curScore === null && !trimmed) {
                delete unitMap[noteEditor.studentId];
              } else {
                unitMap[noteEditor.studentId] = {
                  score: curScore,
                  ...(trimmed ? { note: trimmed } : {}),
                };
              }
              setDraftScoresByUnit((prev) => ({
                ...prev,
                [targetUnit.id]: unitMap,
              }));
              onSaveUnit(
                { ...targetUnit, scores: unitMap },
                { silent: false }
              );
              setNoteEditor(null);
            }}
            className="w-full max-w-sm rounded-3xl border-2 border-[#EFE2CD] dark:border-[#2A324B] bg-white dark:bg-[#192033] p-5 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-base text-amber-950 dark:text-amber-100">
                  {noteEditor.studentLabel} 메모
                </h2>
                <p className="text-xs text-amber-900/65 dark:text-slate-400">
                  {noteEditor.unitLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNoteEditor(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              maxLength={60}
              value={noteEditor.noteDraft}
              onChange={(e) =>
                setNoteEditor((prev) =>
                  prev ? { ...prev, noteDraft: e.target.value } : null
                )
              }
              placeholder="예: 재시험 완료, 결시, 보충 지도"
              className="w-full px-3 py-2 rounded-xl border border-[#EFE2CD] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoteEditor(null)}
                className="px-3 py-1.5 rounded-xl border border-[#EFE2CD] dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                취소
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold"
              >
                저장
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
