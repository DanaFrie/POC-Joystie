'use client';

import type { ReactNode } from 'react';

type BallGameBlurFrameProps = {
  children: ReactNode;
  zIndex?: number;
  /** Blur the court behind the card, same 15px scrim as onboarding. */
  blur?: boolean;
  'aria-labelledby'?: string;
};

/** Dim scrim for ready / failure cards. Blur is opt-in so the ball court stays sharp. */
export function BallGameBlurFrame({
  children,
  zIndex = 40,
  blur = false,
  'aria-labelledby': ariaLabelledBy,
}: BallGameBlurFrameProps) {
  return (
    <div
      className={`v03-scroll-hidden absolute inset-0 isolate flex items-center justify-center overflow-x-hidden overflow-y-auto bg-[rgba(0,0,0,0.20)] px-v03-gutter ${
        blur ? 'backdrop-blur-[15px]' : ''
      }`}
      style={{
        zIndex,
        paddingTop: 'max(24px, env(safe-area-inset-top))',
        paddingBottom: 'max(24px, env(safe-area-inset-bottom))',
        ...(blur ? { WebkitBackdropFilter: 'blur(15px)' } : {}),
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={ariaLabelledBy}
    >
      {children}
    </div>
  );
}
