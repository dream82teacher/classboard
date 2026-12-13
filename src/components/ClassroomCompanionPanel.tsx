import React, { useState } from 'react';
import { Maximize2, Pause, Play, RotateCcw, Star, Timer } from 'lucide-react';
import SCENE_IMG from '../assets/images/classroom_storybook_scene_1796722814568.jpg';
import BEAR_IMG from '../assets/images/mascot_bear_friend_1796722814183.jpg';
import BUNNY_IMG from '../assets/images/mascot_bunny_cheer_1796722814722.jpg';
import { ClassroomMascotIcon } from './ClassroomMascot';
import { formatTimerMMSS } from './TimerPopover';

interface ClassroomCompanionPanelProps {
  className: string;
  tabTitle: string;
  doneCount: number;
  totalTarget: number;
  percent: number;
  excusedCount: number;
  timerSeconds: number;
  timerInitialSeconds: number;
  timerRunning: boolean;
  onSetDuration: (seconds: number) => void;
  onToggleRun: () => void;
  onResetTimer: () => void;
  onOpenTimer: () => void;
}

const QUICK_PRESETS = [
  { label: '1분', seconds: 60 },
  { label: '3분', seconds: 180 },
  { label: '5분', seconds: 300 },
  { label: '10분', seconds: 600 },
];

export const ClassroomCompanionPanel: React.FC<ClassroomCompanionPanelProps> = ({
  className,
  tabTitle,
  doneCount,
  totalTarget,
  percent,
  excusedCount,
  timerSeconds,
  timerInitialSeconds,
  timerRunning,
  onSetDuration,
  onToggleRun,
  onResetTimer,
  onOpenTimer,
}) => {
  const [sceneFailed, setSceneFailed] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const isComplete = totalTarget > 0 && percent === 100;

  let cheerTitle = '오늘도 파이팅!';
  let cheerBody = '내 이름 옆 동그라미를 꾹 눌러 별 도장을 모아 보자!';
  if (isComplete) {
    cheerTitle = '와! 모두 참 잘했어요!';
    cheerBody = `${className} 친구들 ${totalTarget}명 모두 반짝반짝 별 도장을 받았어요!`;
  } else if (percent >= 70) {
    cheerTitle = '거의 다 모였어요!';
    cheerBody = `${totalTarget - doneCount}명의 친구만 더 누르면 우리 반 모두 완료!`;
  } else if (percent >= 30) {
    cheerTitle = '착착 잘하고 있어요!';
    cheerBody = '서두르지 말고 차근차근 확인한 뒤 눌러 주세요.';
  }

  const timerProgress =
    timerInitialSeconds > 0
      ? Math.max(0, Math.min(100, Math.round((timerSeconds / timerInitialSeconds) * 100)))
      : 0;

  const isTimerWarning = timerSeconds <= 10 && timerSeconds > 0 && timerRunning;
  const isTimerFinished = timerSeconds === 0;

  return (
    <aside className="hidden xl:flex flex-col gap-3 w-[264px] 2xl:w-[308px] shrink-0 h-full overflow-hidden">
      {/* 1. Storybook Classroom Scene + Mascot Encouragement */}
      <div className="rounded-3xl border-2 border-[#EFE2CD] dark:border-[#2A324B] bg-white dark:bg-[#192033] overflow-hidden shadow-xs shrink-0">
        <div className="h-[144px] 2xl:h-[172px] w-full bg-[#FFF8EB] dark:bg-[#141A2B] relative overflow-hidden">
          {!sceneFailed ? (
            <img
              src={SCENE_IMG}
              alt="교실 창가에서 책을 읽는 귀여운 곰돌이, 토끼, 병아리 친구들"
              referrerPolicy="no-referrer"
              onError={() => setSceneFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-4">
              <ClassroomMascotIcon className="w-16 h-16" />
              <span className="font-display text-sm text-amber-800 dark:text-amber-200">
                {className} 친구들
              </span>
            </div>
          )}
        </div>

        <div className="p-3.5 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <div className="w-11 h-11 rounded-2xl border-2 border-amber-200 dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
              {!avatarFailed ? (
                <img
                  src={isComplete ? BUNNY_IMG : BEAR_IMG}
                  alt={isComplete ? '별을 든 응원 토끼' : '연필을 든 곰돌이 친구'}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <ClassroomMascotIcon className="w-9 h-9" />
              )}
            </div>
            <div className="min-w-0">
              <p className="font-display text-base text-amber-950 dark:text-amber-100 leading-snug">
                {cheerTitle}
              </p>
              <p className="text-xs font-medium text-amber-900/75 dark:text-slate-300 mt-0.5 leading-relaxed">
                {cheerBody}
              </p>
            </div>
          </div>

          <div className="pt-2.5 border-t border-[#F5EBDC] dark:border-[#262E45] flex items-center justify-between">
            <div className="flex items-center gap-1.5 min-w-0">
              <Star className="w-4 h-4 fill-amber-400 text-amber-500 shrink-0" />
              <span className="text-xs font-bold text-amber-950 dark:text-slate-200 truncate">
                {tabTitle}
              </span>
            </div>
            <span className="font-mono tabular-nums text-xs 2xl:text-sm font-extrabold text-orange-600 dark:text-orange-400 whitespace-nowrap">
              {doneCount}/{totalTarget}명 ({percent}%)
            </span>
          </div>
          {excusedCount > 0 && (
            <p className="text-[11px] text-amber-800/60 dark:text-slate-400 text-right">
              결석·예외 {excusedCount}명 제외
            </p>
          )}
        </div>
      </div>

      {/* 2. Large Interactive Classroom Timer Widget (fills remaining bottom-right space) */}
      <section
        aria-label="교실 타이머"
        className="flex-1 min-h-0 rounded-3xl border-2 border-[#EFE2CD] dark:border-[#2A324B] bg-white dark:bg-[#192033] p-4 flex flex-col justify-between gap-3 shadow-xs"
      >
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5">
            <Timer className="w-4 h-4 text-orange-500 shrink-0" />
            <h2 className="font-display text-base text-amber-950 dark:text-amber-100">
              교실 타이머
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            <span
              className={`text-xs font-bold ${
                isTimerFinished
                  ? 'text-rose-600 dark:text-rose-400'
                  : isTimerWarning
                    ? 'text-amber-600 dark:text-amber-400'
                    : timerRunning
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-900/60 dark:text-slate-400'
              }`}
            >
              {isTimerFinished
                ? '시간 종료'
                : timerRunning
                  ? '진행 중'
                  : '준비됨'}
            </span>
            <button
              type="button"
              onClick={onOpenTimer}
              title="타이머 크게 보기"
              aria-label="타이머 창 열기"
              className="p-1.5 rounded-xl border border-[#EFE2CD] dark:border-slate-700 bg-[#FFF9EE] dark:bg-slate-800 hover:bg-amber-100/70 dark:hover:bg-slate-700 text-amber-900/75 dark:text-slate-300 transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Center Large Readout + Visual Progress */}
        <div className="flex-1 min-h-0 rounded-2xl bg-[#FFF9EE] dark:bg-[#131828] border border-[#F2E5CF] dark:border-[#262E45] px-3 py-3 flex flex-col items-center justify-center gap-2.5">
          <div
            className={`font-mono tabular-nums text-5xl 2xl:text-[56px] font-bold tracking-tight leading-none ${
              isTimerFinished
                ? 'text-rose-600 dark:text-rose-400'
                : isTimerWarning
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-amber-950 dark:text-slate-100'
            }`}
          >
            {formatTimerMMSS(timerSeconds)}
          </div>
          <div className="w-full h-2.5 rounded-full bg-amber-100 dark:bg-slate-800 overflow-hidden border border-amber-200/70 dark:border-slate-700">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isTimerFinished
                  ? 'bg-rose-500'
                  : isTimerWarning
                    ? 'bg-amber-500'
                    : timerRunning
                      ? 'bg-emerald-500'
                      : 'bg-orange-400 dark:bg-orange-500'
              }`}
              style={{ width: `${timerProgress}%` }}
            />
          </div>
        </div>

        {/* Presets & Playback Controls */}
        <div className="space-y-2 shrink-0">
          <div className="grid grid-cols-5 gap-1.5">
            {QUICK_PRESETS.map((preset) => {
              const isSelected =
                timerInitialSeconds === preset.seconds && !timerRunning;
              return (
                <button
                  key={preset.seconds}
                  type="button"
                  onClick={() => onSetDuration(preset.seconds)}
                  className={`py-1.5 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-amber-100 dark:bg-amber-900/40 border-orange-400 text-orange-700 dark:text-orange-300'
                      : 'bg-[#FFFDF9] dark:bg-slate-800 border-[#EFE2CD] dark:border-slate-700 text-amber-950/80 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-slate-700'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onSetDuration(Math.min(3600, timerSeconds + 60))}
              className="py-1.5 rounded-xl text-xs font-bold border border-[#EFE2CD] dark:border-slate-700 bg-[#FFFDF9] dark:bg-slate-800 text-amber-950/80 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
            >
              +1분
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleRun}
              disabled={timerSeconds === 0 && !timerRunning}
              className={`flex-1 h-10 rounded-xl font-display text-sm text-white flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40 whitespace-nowrap ${
                timerRunning
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-orange-500 hover:bg-orange-600'
              }`}
            >
              {timerRunning ? (
                <>
                  <Pause className="w-4 h-4" />
                  <span>일시정지</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  <span>시작하기</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onResetTimer}
              aria-label="타이머 초기화"
              className="h-10 px-3 rounded-xl border border-[#EFE2CD] dark:border-slate-700 bg-[#FFF9EE] dark:bg-slate-800 hover:bg-amber-100/70 dark:hover:bg-slate-700 text-amber-950 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-1 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>초기화</span>
            </button>
          </div>
        </div>
      </section>
    </aside>
  );
};
