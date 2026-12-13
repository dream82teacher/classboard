import React, { useEffect, useRef, useState } from 'react';
import { Delete, Lock, Unlock, X } from 'lucide-react';

interface TeacherLockModalProps {
  open: boolean;
  expectedPin: string;
  onUnlock: () => void;
  onClose: () => void;
}

export const TeacherLockModal: React.FC<TeacherLockModalProps> = ({
  open,
  expectedPin,
  onUnlock,
  onClose,
}) => {
  const [pinInput, setPinInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [holdProgress, setHoldProgress] = useState(0);
  const holdIntervalRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      setPinInput('');
      setErrorMsg('');
      setHoldProgress(0);
    }
    return () => {
      if (holdIntervalRef.current !== null) {
        window.clearInterval(holdIntervalRef.current);
      }
    };
  }, [open]);

  if (!open) return null;

  const handleDigit = (digit: string) => {
    if (pinInput.length >= 4) return;
    const next = pinInput + digit;
    setPinInput(next);
    setErrorMsg('');

    if (next.length === 4) {
      if (next === expectedPin) {
        onUnlock();
      } else {
        setErrorMsg('비밀번호가 일치하지 않습니다.');
        window.setTimeout(() => setPinInput(''), 350);
      }
    }
  };

  const handleBackspace = () => {
    setPinInput((prev) => prev.slice(0, -1));
    setErrorMsg('');
  };

  const startHoldUnlock = () => {
    const start = Date.now();
    const duration = 3000;
    holdIntervalRef.current = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.min(100, (elapsed / duration) * 100);
      setHoldProgress(pct);
      if (pct >= 100) {
        if (holdIntervalRef.current !== null) {
          window.clearInterval(holdIntervalRef.current);
          holdIntervalRef.current = null;
        }
        onUnlock();
      }
    }, 30);
  };

  const cancelHoldUnlock = () => {
    if (holdIntervalRef.current !== null) {
      window.clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
    setHoldProgress(0);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Lock className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              교사 잠금 해제
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">
          4자리 PIN을 입력하거나 아래 버튼을 3초간 길게 눌러 해제하세요. (기본값: 0000)
        </p>

        {/* PIN Indicators */}
        <div className="flex justify-center gap-3 mb-3">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`w-12 h-12 rounded-xl border flex items-center justify-center font-mono text-xl font-bold transition-colors ${
                pinInput.length > idx
                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-400'
              }`}
            >
              {pinInput.length > idx ? '●' : ''}
            </div>
          ))}
        </div>

        {errorMsg ? (
          <p className="text-xs font-medium text-red-600 dark:text-red-400 text-center mb-3">
            {errorMsg}
          </p>
        ) : (
          <div className="h-4 mb-3" />
        )}

        {/* Touch-Friendly Numeric Keypad */}
        <div className="grid grid-cols-3 gap-2.5 mb-4">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleDigit(digit)}
              className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-lg font-mono font-bold text-slate-900 dark:text-slate-100 active:scale-95 transition-all"
            >
              {digit}
            </button>
          ))}
          <div />
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-lg font-mono font-bold text-slate-900 dark:text-slate-100 active:scale-95 transition-all"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="지우기"
            className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-300 active:scale-95 transition-all"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        {/* 3-Second Long Press Alternative */}
        <button
          type="button"
          onPointerDown={startHoldUnlock}
          onPointerUp={cancelHoldUnlock}
          onPointerLeave={cancelHoldUnlock}
          onPointerCancel={cancelHoldUnlock}
          className="relative w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-slate-800/80 text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-2 select-none"
        >
          <div
            className="absolute inset-y-0 left-0 bg-blue-600/20 dark:bg-blue-500/25 transition-none"
            style={{ width: `${holdProgress}%` }}
          />
          <Unlock className="w-4 h-4 relative z-10" />
          <span className="relative z-10">
            {holdProgress > 0 ? '계속 누르고 계세요...' : '3초 길게 눌러서 해제'}
          </span>
        </button>
      </div>
    </div>
  );
};
