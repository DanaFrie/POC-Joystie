'use client';

import type { ReactNode } from 'react';
import { formatNumber } from '@/utils/formatting';

type BudgetStepperProps = {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  /** Prefix shown before the value (default ₪). Pass '' for unit-free. */
  prefix?: string;
  /** Suffix shown after the value (e.g. ש'). */
  suffix?: string;
  /** When true, value+suffix render RTL (Hebrew units). */
  rtlValue?: boolean;
  /** Decimal places for display and step rounding (default 0). */
  decimals?: number;
  /** Magira / calc: − left · value · + right. */
  minusOnLeft?: boolean;
  /** Replay a short tick when the value changes (deal-setup). */
  softValue?: boolean;
  /** Circle +/− size classes (default 52px). */
  circleClassName?: string;
};

function roundToStep(value: number, step: number, decimals: number): number {
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  const stepped = Math.round(rounded / step) * step;
  return Math.round(stepped * factor) / factor;
}

function CircleButton({
  label,
  disabled,
  onClick,
  children,
  circleClassName,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
  circleClassName: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`box-border flex shrink-0 items-center justify-center rounded-full bg-white/10 p-0 outline outline-1 outline-[#EFEFEF] outline-offset-[-1px] transition ${circleClassName} ${
        disabled ? 'opacity-50' : ''
      }`}
    >
      {children}
    </button>
  );
}

/** + / − stepper with custom step size (e.g. ₪10 budget jumps). */
export function BudgetStepper({
  value,
  min,
  max,
  step,
  onChange,
  prefix = '₪',
  suffix = '',
  rtlValue = false,
  decimals = 0,
  minusOnLeft = false,
  softValue = false,
  circleClassName = 'h-[52px] w-[52px]',
}: BudgetStepperProps) {
  const atMin = value <= min;
  const atMax = value >= max;

  const bump = (delta: number) => {
    onChange(roundToStep(Math.min(max, Math.max(min, value + delta)), step, decimals));
  };

  const formatted = formatNumber(value, decimals);

  const plusBtn = (
    <CircleButton
      label="הוספה"
      disabled={atMax}
      onClick={() => bump(step)}
      circleClassName={circleClassName}
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M12 5v14M5 12h14"
          stroke="white"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </CircleButton>
  );

  const minusBtn = (
    <CircleButton
      label="הפחתה"
      disabled={atMin}
      onClick={() => bump(-step)}
      circleClassName={circleClassName}
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path d="M5 12h14" stroke="white" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </CircleButton>
  );

  return (
    <div
      dir="ltr"
      className="inline-flex shrink-0 flex-row items-center justify-center gap-[20px]"
      role="group"
      aria-label="תקציב"
    >
      {minusOnLeft ? minusBtn : plusBtn}

      <span
        key={softValue ? formatted : undefined}
        dir={rtlValue ? 'rtl' : 'ltr'}
        className={`min-w-[4ch] text-center font-simpler text-[clamp(32px,6dvh,40px)] font-black leading-[clamp(36px,6.5dvh,44px)] text-white${
          softValue ? ' deal-setup-tick inline-block' : ''
        }`}
        aria-live="polite"
        aria-atomic="true"
      >
        {rtlValue ? (
          <>
            <bdi>{formatted}</bdi>
            {suffix ? ` ${suffix}` : null}
          </>
        ) : (
          <>
            {prefix}
            {formatted}
            {suffix}
          </>
        )}
      </span>

      {minusOnLeft ? plusBtn : minusBtn}
    </div>
  );
}
