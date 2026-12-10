'use client';

import { useEffect, useRef } from 'react';

const WELCOME_SPLASH_MS = 3800;

type OnboardingWelcomeSplashStepProps = {
  onContinue: () => void;
};

/** Full-screen welcome — tap or a short pause continues. */
export function OnboardingWelcomeSplashStep({
  onContinue,
}: OnboardingWelcomeSplashStepProps) {
  const continuedRef = useRef(false);
  const onContinueRef = useRef(onContinue);
  onContinueRef.current = onContinue;

  const continueOnce = () => {
    if (continuedRef.current) return;
    continuedRef.current = true;
    onContinueRef.current();
  };

  useEffect(() => {
    const timer = window.setTimeout(continueOnce, WELCOME_SPLASH_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="relative h-full min-h-[320px] w-full">
      <button
        type="button"
        onClick={continueOnce}
        className="absolute inset-0 z-[1]"
        aria-label="ברוכים הבאים לג׳ויסטי"
      />
      <div className="pointer-events-none absolute inset-0 z-[2] flex items-center justify-center px-v03-gutter">
        <span
          className="absolute bottom-[167px] left-1/2 h-[272px] w-[272px] -translate-x-1/2 rounded-full bg-[#00d978] opacity-30 blur-[90px]"
          aria-hidden
        />
        <span className="v03-welcome-splash-in relative w-[227px] text-center font-simpler font-bold leading-[1.1] tracking-[-1.2px] text-white">
          <span className="block text-[40px]">ברוכים הבאים</span>
          <span className="block text-[40px]">
            לג׳ויסטי <span className="text-[32px]">👋</span>
          </span>
        </span>
      </div>
    </div>
  );
}
