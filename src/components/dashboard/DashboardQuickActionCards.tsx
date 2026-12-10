'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

type DashboardContractImageCardProps = {
  visible: boolean;
  imageUrl: string | null;
  childName: string;
  onClose: () => void;
  /** Defaults to the agreement title. */
  title?: string;
  emptyLabel?: string;
};

const CONTRACT_EXIT_MS = 200;

/** Contract image, same chrome as the deal-badge preview: blur and an X on the left. */
export function DashboardContractImageCard({
  visible,
  imageUrl,
  childName,
  onClose,
  title,
  emptyLabel = 'אין תמונת חוזה זמינה כרגע',
}: DashboardContractImageCardProps) {
  const name = childName || 'הילד';
  const heading = title || `החוזה עם ${name}`;
  const [present, setPresent] = useState(visible);
  const [phase, setPhase] = useState<'enter' | 'exit'>('enter');

  useEffect(() => {
    if (visible) {
      setPresent(true);
      setPhase('enter');
      return undefined;
    }
    if (!present) return undefined;
    setPhase('exit');
    const timer = window.setTimeout(() => setPresent(false), CONTRACT_EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [visible, present]);

  if (!present || typeof document === 'undefined') return null;
  const motion = phase === 'exit' ? 'is-exit' : 'is-enter';

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label={heading}
      dir="rtl"
    >
      <button
        type="button"
        aria-label="סגירה"
        className={`deal-preview-backdrop absolute inset-0 cursor-default bg-black/40 backdrop-blur-[18px] ${motion}`}
        onClick={onClose}
      />
      <button
        type="button"
        onClick={onClose}
        aria-label="סגירה"
        className="absolute left-4 top-[max(16px,env(safe-area-inset-top))] z-[2] flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/30 backdrop-blur-[6.5px] before:absolute before:-inset-[8px] before:content-['']"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
          <path d="M4 4l8 8M12 4L4 12" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
      <div className={`deal-preview-card relative z-[1] mx-6 flex max-h-[calc(100dvh-120px)] max-w-[min(327px,calc(100vw-48px))] items-center justify-center ${motion}`}>
        {imageUrl ? (
          <div className="overflow-hidden rounded-[40px]">
            <Image
              src={imageUrl}
              alt={heading}
              width={560}
              height={700}
              className="block h-auto max-h-[calc(100dvh-120px)] w-auto max-w-full object-contain"
              unoptimized
            />
          </div>
        ) : (
          <p className="px-4 py-10 text-center font-simpler text-[15px] text-white/80">
            {emptyLabel}
          </p>
        )}
      </div>
    </div>,
    document.body
  );
}
