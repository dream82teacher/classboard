import React from 'react';
import { Pause, Play, RotateCcw, Timer, X } from 'lucide-react';

interface TimerPopoverProps {
  open: boolean;
  secondsLeft: number;
  isRunning: boolean;
  onSetDuration: (seconds: number) => void;
  onToggleRun: () => void;
  onReset: () => void;
  onClose: () => void;
}

export function formatTimerMMSS(totalSeconds: number): string {
  const mins = Math.floor(Math.max(0, totalSeconds) / 60);
  const secs = Math.max(0, totalSeconds) % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const TimerPopover: React.FC<TimerPopoverProps> = ({
  open,
  secondsLeft,
  isRunning,
  onSetDuration,
  onToggleRun,
  onReset,
  onClose,
}) => {
  if (!open) return null;

  const presets = [
    { label: '1분', seconds: 60 },
    { label: '3분', seconds: 180 },
    { label: '5분', seconds: 300 },
    { label: '10분', seconds: 600 },
    { label: '15분', seconds: 900 },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-xs p-4">
      <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Timer className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              교실 타이머
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="타이머 창 닫기"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Digital Readout */}
        <div className="py-5 mb-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-center">
          <span
            className={`font-mono tabular-nums text-5xl font-bold tracking-tight ${
              secondsLeft <= 10 && secondsLeft > 0
                ? 'text-amber-600 dark:text-amber-400'
                : secondsLeft === 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {formatTimerMMSS(secondsLeft)}
          </span>
        </div>

        {/* Presets */}
        <div className="grid grid-cols-5 gap-1.5 mb-3">
          {presets.map((preset) => (
            <button
              key={preset.seconds}
              type="button"
              onClick={() => onSetDuration(preset.seconds)}
              className="py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Fine Adjustments */}
        <div className="grid grid-cols-2 gap-2 mb-5">
          <button
            type="button"
            onClick={() => onSetDuration(Math.max(10, secondsLeft - 30))}
            className="py-2 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            -30초
          </button>
          <button
            type="button"
            onClick={() => onSetDuration(Math.min(3600, secondsLeft + 60))}
            className="py-2 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            +1분
          </button>
        </div>

        {/* Playback Controls */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleRun}
            disabled={secondsLeft === 0 && !isRunning}
            className="flex-1 h-11 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
          >
            {isRunning ? (
              <>
                <Pause className="w-4 h-4" />
                <span>일시정지</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                <span>시작</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onReset}
            className="h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            <span>리셋</span>
          </button>
        </div>
      </div>
    </div>
  );
};
