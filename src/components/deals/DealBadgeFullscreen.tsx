'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** `DealBadgeCard` artboard. */
const BADGE_W_PX = 252;
const BADGE_H_PX = 412;
const FRAME_PAD_PX = 16;
/** Room for the close chip above the badge. */
const CLOSE_RESERVE_PX = 56;
const EXIT_MS = 200;

type DealBadgeFullscreenProps = {
  open: boolean;
  onClose: () => void;
  /** The `DealBadgeCard` to enlarge. */
  children: ReactNode;
};

/** Deal badge enlarged to fill the phone; tap anywhere to close. */
export function DealBadgeFullscreen({ open, onClose, children }: DealBadgeFullscreenProps) {
  const [present, setPresent] = useState(open);
  const [phase, setPhase] = useState<'enter' | 'exit'>('enter');
  const [scale, setScale] = useState(1);
  const frameRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setPresent(true);
      setPhase('enter');
      return undefined;
    }
    if (!present) return undefined;
    setPhase('exit');
    const t = window.setTimeout(() => setPresent(false), EXIT_MS);
    return () => window.clearTimeout(t);
  }, [open, present]);

  useLayoutEffect(() => {
    if (!present) return undefined;
    const frame = frameRef.current;
    if (!frame) return undefined;
    const sync = () => {
      const fit = Math.min(
        (frame.clientWidth - FRAME_PAD_PX * 2) / BADGE_W_PX,
        (frame.clientHeight - FRAME_PAD_PX * 2 - CLOSE_RESERVE_PX) / BADGE_H_PX
      );
      setScale(Math.max(0.5, fit));
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(frame);
    return () => ro.disconnect();
  }, [present]);

  if (!present || typeof document === 'undefined') return null;
  const motion = phase === 'exit' ? 'is-exit' : 'is-enter';

  // Portal: a transformed / blurred ancestor would otherwise trap `position: fixed`.
  return createPortal(
    <div
      ref={frameRef}
      className="fixed inset-0 z-[90] flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="תג הדיל במסך מלא"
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
      <button
        type="button"
        onClick={onClose}
        aria-label="סגירה"
        className={`deal-preview-card relative z-[1] block cursor-zoom-out ${motion}`}
        style={{ width: BADGE_W_PX * scale, height: BADGE_H_PX * scale, marginTop: CLOSE_RESERVE_PX / 2 }}
      >
        <span
          className="pointer-events-none absolute left-0 top-0 block"
          style={{
            width: BADGE_W_PX,
            height: BADGE_H_PX,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
          }}
        >
          {children}
        </span>
      </button>
    </div>,
    document.body
  );
}
