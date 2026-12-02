'use client';

import type { ReactNode } from 'react';
import { roundMoney } from '@/lib/challenge/v03ChallengeMath';
import {
  formatHebrewHoursLabel,
  formatNumber,
  isHebrewHoursBareNoun,
} from '@/utils/formatting';

/** Boxed / stepper value — RTL: noun on the right, number on the left (שעות 2.5). */
export function HebrewHoursValue({
  hours,
  className = 'font-rubik text-[30px] font-extrabold tracking-[-0.9px] text-white',
}: {
  hours: number;
  className?: string;
}) {
  if (isHebrewHoursBareNoun(hours)) {
    return <p className={className}>{formatHebrewHoursLabel(hours)}</p>;
  }
  return (
    <p
      className={`inline-flex flex-row items-baseline justify-center gap-1 ${className}`}
      dir="rtl"
    >
      <span>{formatNumber(hours)}</span>
      <span>שעות</span>
    </p>
  );
}

/** DSM `הגדרת זמן מסך` / BudgetStepper circles — + left · value · − right. */
function HoursCircleButton({
  label,
  disabled,
  onClick,
  children,
  revealClassName,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
  revealClassName?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      tabIndex={revealClassName?.includes('is-hidden') ? -1 : undefined}
      className={`deal-hours-control box-border flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-white/10 p-0 outline outline-1 outline-[#EFEFEF] outline-offset-[-1px] transition ${
        disabled ? 'opacity-50' : ''
      } ${revealClassName ?? ''}`}
    >
      {children}
    </button>
  );
}

type HoursHebrewStepperProps = {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  /** Edit variant of הגדרת זמן מסך מצוי — hours inside Reward Container. */
  boxed?: boolean;
  /** Stretch controls across the full row (מגירה). */
  fullWidth?: boolean;
  /** Magira / calc: − left · value · + right. */
  minusOnLeft?: boolean;
  /** Replay a short tick when the value changes (deal-setup). */
  softValue?: boolean;
  /**
   * When false, +/− keep their layout space but stay invisible
   * (opacity 0 + pointer-events none) until revealed.
   */
  controlsVisible?: boolean;
  /** Staggered opacity/scale/slide enter (baseline «עריכה»). */
  animateControls?: boolean;
  /** Brand-green border on the boxed value (edit mode). */
  boxedActive?: boolean;
};

export function HoursHebrewStepper({
  value,
  min,
  max,
  onChange,
  boxed = false,
  fullWidth = false,
  minusOnLeft = false,
  softValue = false,
  controlsVisible = true,
  animateControls = false,
  boxedActive = false,
}: HoursHebrewStepperProps) {
  const step = 0.5;
  const atMax = value >= max;
  const atMin = value <= min;
  const revealClass = !controlsVisible
    ? 'is-hidden'
    : animateControls
      ? 'is-revealed'
      : '';

  const plusBtn = (
    <HoursCircleButton
      label="הוספה"
      disabled={atMax || !controlsVisible}
      onClick={() => onChange(roundMoney(Math.min(max, value + step), 1))}
      revealClassName={`${revealClass} deal-hours-control-start`}
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M12 5v14M5 12h14"
          stroke="white"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </HoursCircleButton>
  );

  const minusBtn = (
    <HoursCircleButton
      label="הפחתה"
      disabled={atMin || !controlsVisible}
      onClick={() => onChange(roundMoney(Math.max(min, value - step), 1))}
      revealClassName={`${revealClass} deal-hours-control-end`}
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path d="M5 12h14" stroke="white" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </HoursCircleButton>
  );

  const valueNode = boxed ? (
    <div
      className={`deal-hours-boxed flex h-[78px] w-[149px] items-center justify-center rounded-[12px] border bg-white/5 shadow-[0_0_6.7px_rgba(0,0,0,0.08)] ${
        boxedActive ? 'is-active' : ''
      }`}
    >
      <HebrewHoursValue hours={value} />
    </div>
  ) : (
    <HebrewHoursValue
      hours={value}
      className="min-w-[4ch] text-center font-rubik text-[30px] font-extrabold leading-[1.1] tracking-[-0.9px] text-white"
    />
  );

  return (
    <div
      className={
        fullWidth
          ? 'flex w-full flex-row items-center justify-between'
          : 'inline-flex shrink-0 flex-row items-center justify-center gap-2.5'
      }
      dir="ltr"
      role="group"
      aria-label="זמן מסך"
    >
      {minusOnLeft ? minusBtn : plusBtn}
      <span key={softValue ? value : undefined} className={softValue ? 'deal-setup-tick inline-flex' : 'inline-flex'}>
        {valueNode}
      </span>
      {minusOnLeft ? plusBtn : minusBtn}
    </div>
  );
}
