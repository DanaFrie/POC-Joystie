'use client';

import { useEffect, useState, type ReactNode } from 'react';

type CrossfadeProps = {
  fadeKey: string;
  children: ReactNode;
  className?: string;
};

/**
 * Overlap the previous child with the next for 200ms (opacity only).
 */
export function Crossfade({ fadeKey, children, className = '' }: CrossfadeProps) {
  const [slots, setSlots] = useState<{ key: string; node: ReactNode }[]>([
    { key: fadeKey, node: children },
  ]);

  if (slots[slots.length - 1]?.key !== fadeKey) {
    setSlots((prev) => [
      prev[prev.length - 1],
      { key: fadeKey, node: children },
    ]);
  }

  useEffect(() => {
    if (slots.length < 2) return undefined;
    const timer = window.setTimeout(() => {
      setSlots((prev) => prev.slice(-1));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [slots]);

  const rendered = slots.map((slot, index) => {
    const live = index === slots.length - 1;
    return (
      <div
        key={slot.key}
        className={`col-start-1 row-start-1 h-full w-full min-h-0 ${live ? 'v03-crossfade-in' : 'v03-crossfade-out'}`}
      >
        {live && slot.key === fadeKey ? children : slot.node}
      </div>
    );
  });

  return <div className={`grid ${className}`}>{rendered}</div>;
}
