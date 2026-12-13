import React, { useRef, useState } from 'react';
import {
  CheckCheck,
  Columns2,
  MinusCircle,
  Pencil,
  Plus,
  Rows3,
  Star,
  Trash2,
} from 'lucide-react';
import { StampStarCheck } from './ClassroomMascot';
import type {
  ChecklistTab,
  PrivacyMode,
  Student,
  StudentCheckEntry,
} from '../types/classroom';

interface RosterMatrixViewProps {
  students: Student[];
  tab: ChecklistTab;
  getEntry: (studentId: string) => StudentCheckEntry;
  privacyMode: PrivacyMode;
  teacherUnlocked: boolean;
  onToggleSubItem: (studentId: string, itemIdx: number) => void;
  onToggleWhole: (studentId: string) => void;
  onToggleExcused: (studentId: string) => void;
  onToggleColumnAll: (itemIdx: number) => void;
  onAddChecklistItem: (label: string) => void;
  onRenameChecklistItem: (itemIdx: number, label: string) => void;
  onRemoveChecklistItem: (itemIdx: number) => void;
  onRenameStudent: (studentId: string, newName: string) => void;
}

const NUMBER_BADGE_COLORS = [
  'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
  'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
];

export const RosterMatrixView: React.FC<RosterMatrixViewProps> = ({
  students,
  tab,
  getEntry,
  privacyMode,
  teacherUnlocked,
  onToggleSubItem,
  onToggleWhole,
  onToggleExcused,
  onToggleColumnAll,
  onAddChecklistItem,
  onRenameChecklistItem,
  onRemoveChecklistItem,
  onRenameStudent,
}) => {
  const [splitPref, setSplitPref] = useState<'auto' | 'single' | 'split'>('auto');

  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [studentNameDraft, setStudentNameDraft] = useState('');

  const [editingColIdx, setEditingColIdx] = useState<number | null>(null);
  const [colLabelDraft, setColLabelDraft] = useState('');

  const [addingCol, setAddingCol] = useState(false);
  const [newColLabel, setNewColLabel] = useState('');

  const longPressTimerRef = useRef<number | null>(null);
  const didLongPressRef = useRef(false);

  const hideStatus = privacyMode === 'count_only';

  const useSplitView =
    splitPref === 'split'
      ? students.length > 10
      : splitPref === 'single'
        ? false
        : students.length > 16 && tab.items.length <= 7;

  const startLongPress = (studentId: string) => {
    didLongPressRef.current = false;
    longPressTimerRef.current = window.setTimeout(() => {
      didLongPressRef.current = true;
      onToggleExcused(studentId);
    }, 600);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const columnStats = tab.items.map((_, colIdx) => {
    let done = 0;
    let target = 0;
    for (const stu of students) {
      const entry = getEntry(stu.id);
      if (entry.status === 'EXCUSED') continue;
      target += 1;
      if (entry.itemChecks[colIdx]) done += 1;
    }
    const percent = target > 0 ? Math.round((done / target) * 100) : 0;
    return { done, target, percent };
  });

  const handleCommitStudentRename = (studentId: string) => {
    const trimmed = studentNameDraft.trim().slice(0, 30);
    if (trimmed) {
      onRenameStudent(studentId, trimmed);
    }
    setEditingStudentId(null);
  };

  const handleCommitColRename = (colIdx: number) => {
    const trimmed = colLabelDraft.trim().slice(0, 30);
    if (trimmed) {
      onRenameChecklistItem(colIdx, trimmed);
    }
    setEditingColIdx(null);
  };

  const handleAddColSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newColLabel.trim().slice(0, 30);
    if (!trimmed) return;
    onAddChecklistItem(trimmed);
    setNewColLabel('');
    setAddingCol(false);
  };

  const renderPanel = (
    panelStudents: Student[],
    startIndexOffset: number,
    showAddColAndToggle: boolean,
    panelLabel: string
  ) => {
    const isDenseSingle = !useSplitView && panelStudents.length > 20;
    const colWidthClass = useSplitView
      ? 'flex-1 min-w-[44px]'
      : 'flex-1 min-w-[52px]';
    const nameWidthClass = teacherUnlocked
      ? 'w-[126px] md:w-[136px]'
      : 'w-[100px] md:w-[108px]';
    const summaryWidthClass = useSplitView ? 'w-[46px]' : 'w-[54px]';

    return (
      <div className="h-full flex-1 min-w-0 w-full rounded-3xl border-2 border-[#EFE2CD] dark:border-[#2A324B] bg-white dark:bg-[#192033] overflow-hidden flex flex-col shadow-xs">
        <div className="flex-1 min-h-0 overflow-x-auto overflow-y-hidden">
          <div className="h-full min-w-fit w-full flex flex-col">
            {/* Sticky-style Flex Header Row */}
            <div className="shrink-0 flex items-stretch bg-[#FFF8EB] dark:bg-[#141A2B] border-b-2 border-[#EFE2CD] dark:border-[#2A324B]">
              {/* Left Student Header */}
              <div
                className={`${nameWidthClass} shrink-0 px-2 py-1.5 border-r-2 border-[#EFE2CD] dark:border-[#2A324B] flex items-center justify-between gap-1`}
              >
                <span className="font-display text-xs text-amber-950 dark:text-amber-100 whitespace-nowrap">
                  {panelLabel}
                </span>
                {showAddColAndToggle && students.length > 10 && (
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

              {/* Compact Horizontal Checklist Columns */}
              {tab.items.map((itemLabel, colIdx) => {
                const stat = columnStats[colIdx];
                const isEditingCol = editingColIdx === colIdx;

                return (
                  <div
                    key={`${tab.id}_col_${colIdx}`}
                    className={`${colWidthClass} px-1 py-1.5 border-r border-[#F2E7D5] dark:border-[#262E45] flex flex-col justify-between`}
                  >
                    {isEditingCol ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleCommitColRename(colIdx);
                        }}
                      >
                        <input
                          type="text"
                          autoFocus
                          value={colLabelDraft}
                          maxLength={30}
                          onChange={(e) => setColLabelDraft(e.target.value)}
                          onBlur={() => handleCommitColRename(colIdx)}
                          className="w-full px-1 py-0.5 rounded border border-orange-400 bg-white dark:bg-slate-900 text-[11px] font-bold text-slate-900 dark:text-slate-100"
                        />
                      </form>
                    ) : (
                      <div className="space-y-1 text-center">
                        <span
                          onClick={() => {
                            if (teacherUnlocked) {
                              setColLabelDraft(itemLabel);
                              setEditingColIdx(colIdx);
                            }
                          }}
                          title={
                            teacherUnlocked
                              ? `${itemLabel} (클릭하여 수정)`
                              : itemLabel
                          }
                          className={`font-display text-[10px] md:text-[11px] leading-tight text-slate-800 dark:text-slate-100 truncate block ${
                            teacherUnlocked
                              ? 'cursor-pointer hover:text-orange-600 dark:hover:text-orange-400'
                              : ''
                          }`}
                        >
                          {itemLabel}
                        </span>

                        {teacherUnlocked && (
                          <div className="flex items-center justify-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => onToggleColumnAll(colIdx)}
                              title={`${itemLabel} 전체 체크/해제`}
                              className="p-0.5 rounded hover:bg-amber-100 dark:hover:bg-slate-800 text-slate-500 hover:text-orange-600"
                            >
                              <CheckCheck className="w-3 h-3" />
                            </button>
                            {tab.items.length > 1 && (
                              <button
                                type="button"
                                onClick={() => onRemoveChecklistItem(colIdx)}
                                title={`${itemLabel} 항목 삭제`}
                                className="p-0.5 rounded hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}

                        <div className="flex items-center gap-0.5 px-0.5">
                          <div className="flex-1 h-1 rounded-full bg-amber-100/90 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-200 ${
                                stat.percent === 100 && stat.target > 0
                                  ? 'bg-emerald-500'
                                  : 'bg-orange-400 dark:bg-orange-500'
                              }`}
                              style={{ width: `${stat.percent}%` }}
                            />
                          </div>
                          <span className="font-mono tabular-nums text-[9px] font-bold text-amber-900/70 dark:text-slate-400 shrink-0">
                            {stat.done}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Add Horizontal Column (Teacher Unlocked, Last Panel) */}
              {showAddColAndToggle &&
                teacherUnlocked &&
                tab.items.length < 20 && (
                  <div className="w-[74px] shrink-0 px-1 py-1.5 border-r border-[#F2E7D5] dark:border-[#262E45] flex items-center justify-center">
                    {addingCol ? (
                      <form
                        onSubmit={handleAddColSubmit}
                        className="flex flex-col gap-0.5 w-full"
                      >
                        <input
                          type="text"
                          autoFocus
                          value={newColLabel}
                          maxLength={30}
                          onChange={(e) => setNewColLabel(e.target.value)}
                          placeholder="항목명"
                          className="w-full px-1 py-0.5 rounded border border-orange-400 bg-white dark:bg-slate-900 text-[11px]"
                        />
                        <button
                          type="submit"
                          className="w-full py-0.5 rounded bg-orange-500 text-white text-[10px] font-bold"
                        >
                          추가
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAddingCol(true)}
                        className="w-full py-1 px-1 rounded-xl border border-dashed border-amber-300 dark:border-slate-700 hover:border-orange-400 text-[10px] font-bold text-amber-800 dark:text-slate-300 hover:text-orange-600 inline-flex items-center justify-center gap-0.5 whitespace-nowrap"
                      >
                        <Plus className="w-3 h-3" />
                        <span>추가</span>
                      </button>
                    )}
                  </div>
                )}

              {/* Star Summary Header */}
              <div
                className={`${summaryWidthClass} shrink-0 px-1 py-1.5 flex items-center justify-center`}
              >
                <span className="font-display text-[11px] text-amber-950 dark:text-amber-100 whitespace-nowrap">
                  별도장
                </span>
              </div>
            </div>

            {/* Zero-Scroll Flex Body Rows */}
            <div className="flex-1 min-h-0 flex flex-col divide-y divide-[#F5EBDC] dark:divide-[#262E45]">
              {panelStudents.map((student, localIdx) => {
                const globalIdx = startIndexOffset + localIdx;
                const entry = getEntry(student.id);
                const isExcused = entry.status === 'EXCUSED';
                const isDoneAll = entry.status === 'DONE';
                const dimPending =
                  privacyMode === 'done_only' && !isDoneAll && !isExcused;
                const checkedCount = entry.itemChecks.filter(Boolean).length;
                const isEditingThisStudent = editingStudentId === student.id;
                const badgeColor =
                  NUMBER_BADGE_COLORS[globalIdx % NUMBER_BADGE_COLORS.length];

                return (
                  <div
                    key={student.id}
                    className={`flex-1 min-h-0 flex items-stretch transition-colors ${
                      isExcused
                        ? 'bg-slate-100/70 dark:bg-slate-900/40 opacity-55'
                        : !hideStatus && isDoneAll
                          ? 'bg-emerald-50/60 dark:bg-emerald-950/20'
                          : dimPending
                            ? 'opacity-60'
                            : 'even:bg-[#FFFDF9] dark:even:bg-[#1D243A]/50 hover:bg-amber-50/50 dark:hover:bg-slate-800/30'
                    }`}
                  >
                    {/* Student Number + Name */}
                    <div
                      onContextMenu={(e) => {
                        e.preventDefault();
                        onToggleExcused(student.id);
                      }}
                      onPointerDown={() => startLongPress(student.id)}
                      onPointerUp={cancelLongPress}
                      onPointerLeave={cancelLongPress}
                      onPointerCancel={cancelLongPress}
                      className={`${nameWidthClass} shrink-0 px-1.5 border-r-2 border-[#EFE2CD] dark:border-[#2A324B] flex items-center justify-between gap-0.5`}
                    >
                      {isEditingThisStudent ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleCommitStudentRename(student.id);
                          }}
                          className="flex items-center gap-1 w-full"
                        >
                          <span className="font-mono tabular-nums text-[10px] text-slate-400">
                            {student.number}
                          </span>
                          <input
                            type="text"
                            autoFocus
                            value={studentNameDraft}
                            maxLength={30}
                            onChange={(e) =>
                              setStudentNameDraft(e.target.value)
                            }
                            onBlur={() =>
                              handleCommitStudentRename(student.id)
                            }
                            className="flex-1 min-w-0 px-1 py-0.5 rounded border border-orange-400 bg-white dark:bg-slate-950 text-xs font-bold text-slate-900 dark:text-slate-100"
                          />
                        </form>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              if (didLongPressRef.current) {
                                didLongPressRef.current = false;
                                return;
                              }
                              if (!isExcused) {
                                onToggleWhole(student.id);
                              } else if (teacherUnlocked) {
                                onToggleExcused(student.id);
                              }
                            }}
                            className="flex items-center gap-1 text-left min-w-0 flex-1 h-full"
                          >
                            <span
                              className={`rounded-full flex items-center justify-center font-mono tabular-nums font-bold shrink-0 ${
                                isDenseSingle
                                  ? 'w-4 h-4 text-[10px]'
                                  : 'w-[18px] h-[18px] md:w-5 md:h-5 text-[10px]'
                              } ${
                                isExcused
                                  ? 'bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                                  : badgeColor
                              }`}
                            >
                              {student.number}
                            </span>
                            <span
                              className={`font-bold truncate leading-none ${
                                isDenseSingle
                                  ? 'text-xs'
                                  : 'text-xs md:text-[13px]'
                              } ${
                                isExcused
                                  ? 'line-through text-slate-500 dark:text-slate-400'
                                  : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {student.name}
                            </span>
                          </button>

                          {teacherUnlocked && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setStudentNameDraft(student.name);
                                  setEditingStudentId(student.id);
                                }}
                                aria-label={`${student.name} 이름 수정`}
                                className="p-0.5 rounded text-slate-400 hover:text-orange-600 hover:bg-amber-50 dark:hover:bg-slate-800"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onToggleExcused(student.id)}
                                className="px-1 py-0.5 rounded text-[9px] font-semibold border border-amber-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-amber-50 dark:hover:bg-slate-800 whitespace-nowrap"
                              >
                                {isExcused ? '복귀' : '결석'}
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    {/* Checklist Touch Cells */}
                    {tab.items.map((itemLabel, colIdx) => {
                      const checked = Boolean(entry.itemChecks[colIdx]);
                      return (
                        <div
                          key={`${student.id}_col_${colIdx}`}
                          className={`${colWidthClass} p-0.5 border-r border-[#F5EBDC]/70 dark:border-[#262E45]/70 flex items-center justify-center`}
                        >
                          {isExcused ? (
                            <MinusCircle className="w-3.5 h-3.5 text-slate-400 dark:text-slate-600" />
                          ) : (
                            <button
                              type="button"
                              aria-label={`${student.number}번 ${student.name} - ${itemLabel} ${
                                checked ? '완료' : '미완료'
                              }`}
                              onClick={() =>
                                onToggleSubItem(student.id, colIdx)
                              }
                              className={`w-full max-w-[44px] flex items-center justify-center rounded-xl transition-all active:scale-90 ${
                                isDenseSingle
                                  ? 'h-[86%] max-h-[22px]'
                                  : 'h-[82%] max-h-[30px]'
                              } ${
                                !hideStatus && checked
                                  ? 'bg-emerald-500 text-white shadow-2xs animate-stamp-pop'
                                  : 'bg-[#FAF5EB] dark:bg-[#222A42] hover:bg-amber-100/70 dark:hover:bg-[#2B3554] text-amber-300 dark:text-slate-600'
                              }`}
                            >
                              {!hideStatus && checked ? (
                                <StampStarCheck
                                  className={
                                    isDenseSingle ? 'w-3.5 h-3.5' : 'w-4 h-4'
                                  }
                                />
                              ) : (
                                <span
                                  className={`rounded-full border-2 border-amber-300/90 dark:border-slate-600 inline-block bg-white/80 dark:bg-slate-900/40 ${
                                    isDenseSingle ? 'w-3 h-3' : 'w-3.5 h-3.5'
                                  }`}
                                />
                              )}
                            </button>
                          )}
                        </div>
                      );
                    })}

                    {/* Spacer under "+ 추가" */}
                    {showAddColAndToggle &&
                      teacherUnlocked &&
                      tab.items.length < 20 && (
                        <div className="w-[74px] shrink-0 border-r border-[#F5EBDC]/70 dark:border-[#262E45]/70" />
                      )}

                    {/* Row Summary */}
                    <div
                      className={`${summaryWidthClass} shrink-0 px-1 flex items-center justify-center whitespace-nowrap`}
                    >
                      {isExcused ? (
                        <span className="text-[10px] font-semibold text-slate-400">
                          결석
                        </span>
                      ) : hideStatus ? (
                        <span className="text-[11px] font-mono text-slate-400">
                          -
                        </span>
                      ) : isDoneAll ? (
                        <span className="inline-flex items-center gap-0.5 font-display text-[11px] text-emerald-600 dark:text-emerald-400">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                          <span>완료</span>
                        </span>
                      ) : (
                        <span className="font-mono tabular-nums text-[10px] md:text-[11px] font-bold text-amber-900/60 dark:text-slate-400">
                          {checkedCount}/{tab.items.length}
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

  if (useSplitView) {
    const mid = Math.ceil(students.length / 2);
    const leftStudents = students.slice(0, mid);
    const rightStudents = students.slice(mid);

    return (
      <div className="h-full w-full flex items-stretch gap-2.5 md:gap-3 overflow-hidden">
        {renderPanel(
          leftStudents,
          0,
          false,
          `${leftStudents[0]?.number ?? 1}~${leftStudents[leftStudents.length - 1]?.number ?? mid}번`
        )}
        {renderPanel(
          rightStudents,
          mid,
          true,
          `${rightStudents[0]?.number ?? mid + 1}~${rightStudents[rightStudents.length - 1]?.number ?? students.length}`
        )}
      </div>
    );
  }

  return renderPanel(students, 0, true, `우리 반 (${students.length}명)`);
};
