'use client';

import { useEffect, useState, type ReactNode } from 'react';

type OnboardingFunnelStepSlotProps = {
  /** Unique step id — remounts content on change */
  stepKey: string;
  children: ReactNode;
  className?: string;
  /** Applied on the keyed inner screen (e.g. reveal animation scope) */
  innerClassName?: string;
  /** When false, layers may bleed into contain letterbox (child funnel). */
  clipOverflow?: boolean;
};

/**
 * Single visible step shell — overflow clip + keyed remount so absolute
 * step layers do not stack when advancing the funnel.
 */
export function OnboardingFunnelStepSlot({
  stepKey,
  children,
  className = '',
  innerClassName = '',
  clipOverflow = true,
}: OnboardingFunnelStepSlotProps) {
  return (
    <div
      className={`absolute inset-0 z-[10] ${clipOverflow ? 'overflow-hidden' : 'overflow-visible'} ${className}`}
      aria-live="polite"
    >
      <div
        key={stepKey}
        className={`v03-funnel-screen relative h-full w-full ${innerClassName}`}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Keeps the previous step mounted through its 200ms exit so the next
 * screen never replaces it on an empty frame.
 */
export function FlowScreenStage({
  stepKey,
  children,
  exitClassName = 'v03-flow-stage-exit',
  enterClassName,
  exitAfterEnterStarts = false,
}: {
  stepKey: string;
  children: ReactNode;
  /** On the outgoing layer for its 200ms exit. */
  exitClassName?: string;
  /** On the incoming layer until its back control has faded in — never on the first mount. */
  enterClassName?: string;
  /**
   * Start the outgoing fade only when the incoming screen's enter animation starts,
   * and drop it when that fade ends — a slow first paint never leaves an empty frame.
   */
  exitAfterEnterStarts?: boolean;
}) {
  const [slots, setSlots] = useState<{ key: string; node: ReactNode }[]>([
    { key: stepKey, node: children },
  ]);
  const [enteringKey, setEnteringKey] = useState<string | null>(null);
  const [exitArmed, setExitArmed] = useState(false);
  const dropExiting = () => setSlots((prev) => (prev.length < 2 ? prev : prev.slice(-1)));

  if (slots[slots.length - 1]?.key !== stepKey) {
    setSlots((prev) => [prev[prev.length - 1], { key: stepKey, node: children }]);
    setEnteringKey(stepKey);
    setExitArmed(false);
  }

  useEffect(() => {
    if (slots.length < 2) return undefined;
    if (!exitAfterEnterStarts) {
      const timer = window.setTimeout(dropExiting, 200);
      return () => window.clearTimeout(timer);
    }
    // Fallback only (no enter animation) — counted from the first painted frame.
    let timer = 0;
    const frame = window.requestAnimationFrame(() => {
      timer = window.setTimeout(dropExiting, 800);
    });
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [slots, exitAfterEnterStarts]);

  useEffect(() => {
    if (enteringKey === null) return undefined;
    let timer = 0;
    const frame = window.requestAnimationFrame(() => {
      timer = window.setTimeout(() => setEnteringKey(null), 400);
    });
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [enteringKey]);

  return (
    <div className="relative h-full w-full">
      {slots.map((slot, index) => {
        const live = index === slots.length - 1;
        const entering = live && enterClassName && slot.key === enteringKey;
        const exitClass = !exitAfterEnterStarts || exitArmed ? exitClassName : '';
        return (
          <div
            key={slot.key}
            className={`absolute inset-0 ${
              live ? (entering ? enterClassName : '') : `${exitClass} pointer-events-none`
            }`}
            onAnimationStart={(event) => {
              if (
                live &&
                exitAfterEnterStarts &&
                (event.target as HTMLElement).classList.contains('v03-funnel-screen')
              ) {
                setExitArmed(true);
              }
            }}
            onAnimationEnd={(event) => {
              if (!live) {
                if (exitAfterEnterStarts && event.target === event.currentTarget) dropExiting();
                return;
              }
              if (entering && (event.target as HTMLElement).hasAttribute('data-onboarding-back')) {
                setEnteringKey(null);
              }
            }}
          >
            {live && slot.key === stepKey ? children : slot.node}
          </div>
        );
      })}
    </div>
  );
}
