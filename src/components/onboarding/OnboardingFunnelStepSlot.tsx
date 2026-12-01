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
}: {
  stepKey: string;
  children: ReactNode;
}) {
  const [slots, setSlots] = useState<{ key: string; node: ReactNode }[]>([
    { key: stepKey, node: children },
  ]);

  if (slots[slots.length - 1]?.key !== stepKey) {
    setSlots((prev) => [prev[prev.length - 1], { key: stepKey, node: children }]);
  }

  useEffect(() => {
    if (slots.length < 2) return undefined;
    const timer = window.setTimeout(() => {
      setSlots((prev) => (prev.length < 2 ? prev : prev.slice(-1)));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [slots]);

  return (
    <div className="relative h-full w-full">
      {slots.map((slot, index) => {
        const live = index === slots.length - 1;
        return (
          <div
            key={slot.key}
            className={`absolute inset-0 ${live ? '' : 'v03-flow-stage-exit pointer-events-none'}`}
          >
            {live && slot.key === stepKey ? children : slot.node}
          </div>
        );
      })}
    </div>
  );
}
