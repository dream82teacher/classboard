import React, { useState } from 'react';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import BUNNY_CHEER_IMG from '../assets/images/mascot_bunny_cheer_1796722814722.jpg';
import { ClassroomMascotIcon } from './ClassroomMascot';

interface CelebrationOverlayProps {
  visible: boolean;
  className: string;
  tabTitle: string;
  totalCount: number;
  onDismiss: () => void;
}

export const CelebrationOverlay: React.FC<CelebrationOverlayProps> = ({
  visible,
  className,
  tabTitle,
  totalCount,
  onDismiss,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: -16, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12, scale: 0.95 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="fixed top-20 left-1/2 -translate-x-1/2 z-50 pointer-events-auto"
        >
          <div className="flex items-center gap-4 px-5 py-3.5 rounded-3xl bg-emerald-500 text-white shadow-xl border-2 border-amber-300">
            <div className="w-12 h-12 rounded-2xl overflow-hidden border-2 border-white/80 bg-emerald-50 shrink-0 flex items-center justify-center">
              {!imgFailed ? (
                <img
                  src={BUNNY_CHEER_IMG}
                  alt="금빛 별을 들고 응원하는 귀여운 토끼 캐릭터"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <ClassroomMascotIcon className="w-10 h-10" />
              )}
            </div>
            <div className="min-w-0">
              <p className="font-display text-lg font-normal whitespace-nowrap">
                {className} 모두 참 잘했어요! (100%)
              </p>
              <p className="text-xs font-semibold text-emerald-50 whitespace-nowrap">
                {tabTitle} · {totalCount}명 친구들 모두 완료했습니다
              </p>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="축하 알림 닫기"
              className="p-1.5 rounded-xl hover:bg-white/20 transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
