import React, { useRef } from 'react';
import { Circle, MinusCircle } from 'lucide-react';
import { StampStarCheck } from './ClassroomMascot';
import type {
  ChecklistTab,
  PrivacyMode,
  Student,
  StudentCheckEntry,
} from '../types/classroom';

interface StudentTileProps {
  student: Student;
  tab: ChecklistTab;
  entry: StudentCheckEntry;
  privacyMode: PrivacyMode;
  teacherUnlocked: boolean;
  compact: boolean;
  onToggleWhole: (studentId: string) => void;
  onToggleSubItem: (studentId: string, itemIdx: number) => void;
  onToggleExcused: (studentId: string) => void;
}

export const StudentTile: React.FC<StudentTileProps> = ({
  student,
  tab,
  entry,
  privacyMode,
  teacherUnlocked,
  compact,
  onToggleWhole,
  onToggleSubItem,
  onToggleExcused,
}) => {
  const longPressTimerRef = useRef<number | null>(null);
  const didLongPressRef = useRef(false);

  const isDone = entry.status === 'DONE';
  const isExcused = entry.status === 'EXCUSED';
  const isMultiItem = tab.items.length > 1;
  const hideStatus = privacyMode === 'count_only';
  const dimPending = privacyMode === 'done_only' && !isDone && !isExcused;

  const startLongPress = () => {
    didLongPressRef.current = false;
    longPressTimerRef.current = window.setTimeout(() => {
      didLongPressRef.current = true;
      onToggleExcused(student.id);
    }, 600);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleCardClick = () => {
    if (didLongPressRef.current) {
      didLongPressRef.current = false;
      return;
    }
    if (isExcused) {
      if (teacherUnlocked) {
        onToggleExcused(student.id);
      }
      return;
    }
    onToggleWhole(student.id);
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    onToggleExcused(student.id);
  };

  let cardSurfaceClass =
    'bg-white dark:bg-[#1D243A] border-[#EFE2CD] dark:border-[#2C3552] hover:border-orange-300 dark:hover:border-orange-500/60';

  if (isExcused) {
    cardSurfaceClass =
      'bg-slate-100/80 dark:bg-slate-900/50 border-slate-200/80 dark:border-slate-800/70 opacity-55';
  } else if (!hideStatus && isDone) {
    cardSurfaceClass =
      'bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-400 dark:border-emerald-500/70 shadow-xs';
  } else if (dimPending) {
    cardSurfaceClass =
      'bg-white/60 dark:bg-[#1D243A]/50 border-[#EFE2CD]/60 dark:border-[#2C3552]/60 opacity-60';
  }

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${student.number}번 ${student.name} ${
        isExcused ? '결석 예외' : isDone ? '완료' : '미완료'
      }`}
      onClick={handleCardClick}
      onContextMenu={handleContextMenu}
      onPointerDown={startLongPress}
      onPointerUp={cancelLongPress}
      onPointerLeave={cancelLongPress}
      onPointerCancel={cancelLongPress}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleCardClick();
        }
      }}
      className={`group relative flex flex-col justify-between rounded-2xl border-2 transition-all duration-150 ease-out active:scale-[0.97] cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 ${
        compact ? 'p-2.5' : 'p-3 xl:p-3.5'
      } ${cardSurfaceClass}`}
    >
      {/* Top Row: Number + Name + Cute Stamp Status */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-6 h-6 rounded-full flex items-center justify-center font-mono tabular-nums text-xs font-bold shrink-0 ${
              !hideStatus && isDone
                ? 'bg-emerald-500 text-white'
                : 'bg-amber-100 text-amber-800 dark:bg-slate-800 dark:text-amber-300'
            }`}
          >
            {student.number}
          </span>
          <span
            className={`font-bold tracking-tight truncate ${
              compact ? 'text-base xl:text-lg' : 'text-lg xl:text-[21px]'
            } ${
              isExcused
                ? 'text-slate-500 dark:text-slate-400 line-through'
                : !hideStatus && isDone
                  ? 'text-emerald-950 dark:text-emerald-50'
                  : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {student.name}
          </span>
        </div>

        {isExcused ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0 whitespace-nowrap">
            <MinusCircle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>결석</span>
          </span>
        ) : hideStatus ? (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700/60 dark:text-slate-400 shrink-0 whitespace-nowrap">
            <Circle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>터치</span>
          </span>
        ) : isDone ? (
          <span className="inline-flex items-center gap-1 font-display text-sm text-emerald-600 dark:text-emerald-400 shrink-0 whitespace-nowrap">
            <StampStarCheck className="w-4 h-4" />
            <span>참 잘했어요</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-800/50 dark:text-slate-500 shrink-0 whitespace-nowrap">
            <Circle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>준비중</span>
          </span>
        )}
      </div>

      {/* Sub-items */}
      {isMultiItem && !isExcused ? (
        <div
          className="mt-2 flex flex-wrap gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {tab.items.map((itemLabel, idx) => {
            const checked = Boolean(entry.itemChecks[idx]);
            return (
              <button
                key={`${tab.id}_item_${idx}`}
                type="button"
                onClick={() => onToggleSubItem(student.id, idx)}
                className={`flex-1 min-w-[60px] inline-flex items-center justify-center gap-1 px-2 py-1 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap truncate ${
                  !hideStatus && checked
                    ? 'bg-emerald-500 border-emerald-500 text-white'
                    : 'bg-[#FFF9EE] dark:bg-slate-800/80 border-[#EFE2CD] dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-amber-100/60 dark:hover:bg-slate-800'
                }`}
              >
                {!hideStatus && checked && (
                  <StampStarCheck className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="truncate">{itemLabel}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <span className="text-[11px] xl:text-xs text-slate-400 dark:text-slate-500 truncate">
            {isExcused ? '달성률 제외' : tab.items[0]}
          </span>
          {teacherUnlocked && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExcused(student.id);
              }}
              className="px-2 py-0.5 text-[11px] font-semibold rounded-lg border border-amber-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-amber-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {isExcused ? '복귀' : '결석'}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
