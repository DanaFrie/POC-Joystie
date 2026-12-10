'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DealDrawerScreen } from '@/components/deals/DealDrawerScreen';
import {
  joystieCalculatorWeek,
  type CalculatorSnapshot,
} from '@/lib/challenge/joystieCalculator';
import { formatNumber } from '@/utils/formatting';

export type { CalculatorSnapshot, CalculatorWeekRow } from '@/lib/challenge/joystieCalculator';
export { joystieCalculatorWeek } from '@/lib/challenge/joystieCalculator';

type JoystieCalculatorDrawerProps = {
  open: boolean;
  onClose: () => void;
  /** Hide sheet while a nested editor covers this drawer (scrim stays). */
  sheetOpen?: boolean;
  /** Ignore scrim taps while a nested editor is mid-swap. */
  scrimClosable?: boolean;
  targetHours: number;
  weeklyBudget: number;
  hourlyRate: number;
  averageHours: number;
  /**
   * Snapshot from when the calculator should consider “clean”.
   * Pass pre-edit values when opening after a מגרה change so יישום שינויים enables.
   */
  openBaseline?: CalculatorSnapshot | null;
  /** Opens Figma 15121:50607 hours מגרה. */
  onEditAverageHours?: () => void;
  /** Opens Figma 15121:50607 for daily target. */
  onEditTargetHours?: () => void;
  /** Opens דמי כיס ILS מגרה. */
  onEditWeeklyBudget?: () => void;
  /** Opens Figma 15121:50608 ILS rate מגרה. */
  onEditHourlyRate?: () => void;
  /** Restore values from when the calculator opened (איפוס). */
  onReset?: (snapshot: CalculatorSnapshot) => void;
  /** יישום שינויים. Called before `onClose` only from that button. */
  onApply?: () => void;
};

function formatClockHours(hours: number): string {
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  return `${h}:${String(m).padStart(2, '0')} ש׳`;
}

function CalculatorGlyph({ size = 34 }: { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden
      className="shrink-0"
    >
      <path
        d="M6.66699 16.666H33.3337"
        stroke="#00FFB3"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M20.0003 23.1243V23.3327M26.667 23.1243V23.3327M13.3337 23.1243V23.3327M20.417 23.3327C20.417 23.1025 20.2305 22.916 20.0003 22.916C19.7702 22.916 19.5837 23.1025 19.5837 23.3327C19.5837 23.5628 19.7702 23.7493 20.0003 23.7493C20.2305 23.7493 20.417 23.5628 20.417 23.3327ZM27.0837 23.3327C27.0837 23.1025 26.8972 22.916 26.667 22.916C26.4368 22.916 26.2503 23.1025 26.2503 23.3327C26.2503 23.5628 26.4368 23.7493 26.667 23.7493C26.8972 23.7493 27.0837 23.5628 27.0837 23.3327ZM13.7503 23.3327C13.7503 23.1025 13.5638 22.916 13.3337 22.916C13.1035 22.916 12.917 23.1025 12.917 23.3327C12.917 23.5628 13.1035 23.7493 13.3337 23.7493C13.5638 23.7493 13.7503 23.5628 13.7503 23.3327Z"
        stroke="#00FFB3"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M20.0003 29.7923V30.0007M26.667 29.7923V30.0007M13.3337 29.7923V30.0007M20.417 30.0007C20.417 29.7705 20.2305 29.584 20.0003 29.584C19.7702 29.584 19.5837 29.7705 19.5837 30.0007C19.5837 30.2308 19.7702 30.4173 20.0003 30.4173C20.2305 30.4173 20.417 30.2308 20.417 30.0007ZM27.0837 30.0007C27.0837 29.7705 26.8972 29.584 26.667 29.584C26.4368 29.584 26.2503 29.7705 26.2503 30.0007C26.2503 30.2308 26.4368 30.4173 26.667 30.4173C26.8972 30.4173 27.0837 30.2308 27.0837 30.0007ZM13.7503 30.0007C13.7503 29.7705 13.5638 29.584 13.3337 29.584C13.1035 29.584 12.917 29.7705 12.917 30.0007C12.917 30.2308 13.1035 30.4173 13.3337 30.4173C13.5638 30.4173 13.7503 30.2308 13.7503 30.0007Z"
        stroke="#00FFB3"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M21.667 10H26.667"
        stroke="#00FFB3"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M33.3337 15.0007V25.0007C33.3337 30.5003 33.3337 33.2502 31.6252 34.9588C29.9165 36.6673 27.1667 36.6673 21.667 36.6673H18.3337C12.8339 36.6673 10.0841 36.6673 8.37554 34.9588C6.66699 33.2502 6.66699 30.5003 6.66699 25.0007V15.0007C6.66699 9.50093 6.66699 6.75107 8.37554 5.04253C10.0841 3.33398 12.8339 3.33398 18.3337 3.33398H21.667C27.1667 3.33398 29.9165 3.33398 31.6252 5.04253C33.3337 6.75107 33.3337 9.50093 33.3337 15.0007Z"
        stroke="#00FFB3"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Figma edit chevron — Blue/600 (#254851) disc + white down stroke (16×16). */
function ChevronDownChip() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden
      className="shrink-0"
    >
      <circle cx="8" cy="8" r="8" fill="#254851" />
      <path
        d="M5 6.5L8 9.5L11 6.5"
        stroke="white"
        strokeWidth="1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Hours as `N שעות`, number on the right. */
function HoursSheotValue({
  hours,
  className,
}: {
  hours: number;
  className: string;
}) {
  return (
    <span dir="rtl" className={`inline-flex items-baseline gap-1 ${className}`}>
      <span>{formatNumber(hours)}</span>
      <span>שעות</span>
    </span>
  );
}

/** Value + chevron. LTR keeps the chevron on the left; RTL puts the value on the right. */
function EditableMetricValue({
  children,
  onClick,
  valueClassName,
  hitClassName = 'after:-inset-[10px]',
  dir = 'ltr',
}: {
  children: ReactNode;
  onClick?: () => void;
  valueClassName?: string;
  /** Expands the hit box without changing the visible chip. */
  hitClassName?: string;
  dir?: 'ltr' | 'rtl';
}) {
  const value = (
    <span
      className={
        valueClassName ??
        'font-rubik text-[20px] font-bold leading-6 text-white'
      }
    >
      {children}
    </span>
  );
  const chevron = <ChevronDownChip />;
  return (
    <button
      type="button"
      dir={dir}
      className={`relative inline-flex items-center justify-center gap-1.5 after:absolute after:content-[''] ${hitClassName}`}
      onClick={onClick}
    >
      {dir === 'rtl' ? (
        <>
          {value}
          {chevron}
        </>
      ) : (
        <>
          {chevron}
          {value}
        </>
      )}
    </button>
  );
}

/**
 * Figma 15121:50606 — מחשבון ג׳ויסטי bottom sheet (מגרה).
 */
export function JoystieCalculatorDrawer({
  open,
  onClose,
  sheetOpen,
  scrimClosable = true,
  targetHours,
  weeklyBudget,
  hourlyRate,
  averageHours,
  openBaseline = null,
  onEditAverageHours,
  onEditTargetHours,
  onEditWeeklyBudget,
  onEditHourlyRate,
  onReset,
  onApply,
}: JoystieCalculatorDrawerProps) {
  const wasOpenRef = useRef(false);
  const openBaselineRef = useRef(openBaseline);
  openBaselineRef.current = openBaseline;
  const propsRef = useRef({ targetHours, weeklyBudget, hourlyRate, averageHours });
  propsRef.current = { targetHours, weeklyBudget, hourlyRate, averageHours };

  const [baseline, setBaseline] = useState<CalculatorSnapshot>({
    targetHours,
    weeklyBudget,
    hourlyRate,
    averageHours,
  });

  /** Capture clean snapshot only on closed → open (not when props change while open). */
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setBaseline(openBaselineRef.current ?? { ...propsRef.current });
    }
    wasOpenRef.current = open;
  }, [open]);

  const isDirty =
    targetHours !== baseline.targetHours ||
    weeklyBudget !== baseline.weeklyBudget ||
    hourlyRate !== baseline.hourlyRate ||
    averageHours !== baseline.averageHours;

  const rowsObserver = useRef<ResizeObserver | null>(null);
  const [compact, setCompact] = useState(false);

  /** Shrink chrome before the week list drops under ~2 rows. Tall phones stay at the design size. */
  const bindRows = (node: HTMLDivElement | null) => {
    rowsObserver.current?.disconnect();
    rowsObserver.current = null;
    if (!node) return;
    const measure = () => {
      const h = node.clientHeight;
      setCompact((prev) => {
        if (!prev && h < 56) return true;
        if (prev && h >= 175) return false;
        return prev;
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    rowsObserver.current = ro;
  };

  useEffect(() => {
    if (!open) setCompact(false);
    return () => rowsObserver.current?.disconnect();
  }, [open]);

  const { rows, finalRemaining, dailyAverage } = joystieCalculatorWeek({
    targetHours,
    weeklyBudget,
    hourlyRate,
    averageHours,
  });

  return (
    <DealDrawerScreen
      open={open}
      sheetOpen={sheetOpen}
      labelledBy="joystie-calculator-title"
      onClose={scrimClosable ? onClose : () => {}}
      fillHeight
    >
      <div className="v03-oauth-terms-sheet relative flex h-full max-h-full min-h-0 w-full flex-col overflow-hidden rounded-t-[32px] border-t border-white bg-[#092125] pt-[30px] shadow-[0_-8px_40px_rgba(0,0,0,0.35)]">
        {/* Mint glow — Figma Ellipse 387 */}
        <div
          className="pointer-events-none absolute bottom-[-40px] left-[-63px] size-[176px] rounded-full"
          style={{
            background: 'rgba(0, 231, 162, 0.55)',
            filter: 'blur(100px)',
          }}
          aria-hidden
        />

        <button
          type="button"
          onClick={onClose}
          aria-label="סגור"
          className="absolute left-4 top-3.5 z-[2] flex size-4 items-center justify-center text-white after:absolute after:-inset-[14px] after:content-['']"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
            <path
              d="M4 4l8 8M12 4L4 12"
              stroke="white"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </button>

        <div className="relative z-[1] flex min-h-0 flex-1 flex-col px-6 pb-[max(16px,env(safe-area-inset-bottom))]">
          <div
            className={`flex min-h-0 flex-1 flex-col overflow-hidden ${compact ? '' : 'gap-[30px]'}`}
            style={compact ? { gap: 'clamp(12px, 2.6dvh, 30px)' } : undefined}
          >
          <div className="flex shrink-0 flex-col items-center gap-3">
            <div
              className={`box-border flex shrink-0 items-center justify-center rounded-[300px] bg-[#14353C] ${
                compact ? '' : 'h-[60px] w-[60px] pb-[13px] pl-[13.5px] pr-[12.5px] pt-[13px]'
              }`}
              style={
                compact
                  ? { width: 'clamp(40px, 7dvh, 56px)', height: 'clamp(40px, 7dvh, 56px)' }
                  : undefined
              }
            >
              <CalculatorGlyph size={34} />
            </div>
            <h2
              id="joystie-calculator-title"
              className={`w-full text-center font-rubik font-bold leading-[1.15] tracking-[-0.9px] text-white ${
                compact ? '' : 'text-[30px]'
              }`}
              style={compact ? { fontSize: 'clamp(22px, 4dvh, 28px)' } : undefined}
            >
              מחשבון ג׳ויסטי
            </h2>
          </div>

          <div
            className={`flex min-h-0 flex-1 flex-col ${compact ? '' : 'gap-10'}`}
            style={compact ? { gap: 'clamp(16px, 3.5dvh, 40px)' } : undefined}
          >
            {/* Figma metrics strip — LTR columns: rate | budget | target */}
            <div className="mx-auto flex w-full max-w-[327px] shrink-0 flex-col gap-[9px]">
              <div className="h-px w-full bg-[#40626A]" aria-hidden />
              <div className="flex w-full items-center justify-center" dir="ltr">
                <div className="flex w-[109px] flex-col items-center justify-center">
                  <p className="w-full text-center font-rubik text-[12px] font-normal uppercase leading-[15px] text-[#ABBEC3]">
                    שווי שעת מסך חורגת
                  </p>
                  <EditableMetricValue onClick={onEditHourlyRate}>
                    ₪{formatNumber(hourlyRate, hourlyRate % 1 === 0 ? 0 : 1)}
                  </EditableMetricValue>
                </div>
                <div className="flex w-[109px] flex-col items-center justify-center">
                  <p className="w-full text-center font-rubik text-[12px] font-normal uppercase leading-[15px] text-[#ABBEC3]">
                    דמי כיס
                  </p>
                  <EditableMetricValue onClick={onEditWeeklyBudget}>
                    ₪{formatNumber(weeklyBudget, 0)}
                  </EditableMetricValue>
                </div>
                <div className="flex w-[109px] flex-col items-center justify-center">
                  <p className="w-full text-center font-rubik text-[12px] font-normal uppercase leading-[15px] text-[#ABBEC3]">
                    יעד מסך יומי
                  </p>
                  <EditableMetricValue dir="rtl" onClick={onEditTargetHours}>
                    <HoursSheotValue
                      hours={targetHours}
                      className="font-rubik text-[20px] font-bold leading-6 text-white"
                    />
                  </EditableMetricValue>
                </div>
              </div>
              <div className="h-px w-full bg-[#40626A]" aria-hidden />
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-1.5">
              <p className="shrink-0 px-4 text-center font-rubik text-[14px] font-bold tracking-[-0.28px] text-[#BCC8CB]">
                דוגמה לחישוב זמן מסך במבט שבועי
              </p>

              {/* Figma weekly table + footer — one outlined card, RTL */}
              <div
                className="flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-[24px] outline outline-1 outline-[#97ABB1] outline-offset-[-1px]"
                dir="rtl"
              >
                <div className="flex min-h-0 flex-1 flex-col gap-3 border-b border-[#97ABB1] bg-[#0A232A] pb-[11px]">
                  <div className="flex w-full shrink-0 items-center bg-[#14353C] px-[15px] py-2.5">
                    <span className="min-w-0 flex-1 text-right font-rubik text-[14px] font-normal leading-[17.5px] text-[#BCC8CB]">
                      יום בשבוע
                    </span>
                    <span className="min-w-0 flex-1 text-right font-rubik text-[14px] font-normal leading-[17.5px] text-[#BCC8CB]">
                      זמן מסך
                    </span>
                    <span className="min-w-0 flex-1 text-right font-rubik text-[14px] font-normal leading-[17.5px] text-[#BCC8CB]">
                      שחיקה
                    </span>
                    <span className="min-w-0 flex-1 text-right font-rubik text-[14px] font-normal leading-[17.5px] text-[#BCC8CB]">
                      יתרת דמי כיס
                    </span>
                  </div>
                  <div
                    ref={bindRows}
                    className="redeem-calc-rows flex min-h-0 flex-1 flex-col overflow-y-auto"
                  >
                    {rows.map((row) => (
                      <div
                        key={row.day}
                        className="flex w-full min-h-[26px] flex-1 items-center px-[15px]"
                      >
                        <span className="min-w-0 flex-1 text-right font-rubik text-[14px] font-normal leading-[17.5px] text-[#ABBEC3]">
                          {row.day}
                        </span>
                        <span className="min-w-0 flex-1 text-right font-rubik text-[14px] font-normal leading-[17.5px] text-[#ABBEC3]">
                          {formatClockHours(row.hours)}
                        </span>
                        <span
                          dir="ltr"
                          className="min-w-0 flex-1 text-right font-rubik text-[14px] font-normal leading-[17.5px] text-[#ABBEC3]"
                        >
                          {row.burn > 0
                            ? `₪-${formatNumber(row.burn, row.burn % 1 === 0 ? 0 : 1)}`
                            : '-'}
                        </span>
                        <span className="min-w-0 flex-1 text-right font-rubik text-[14px] font-normal leading-[17.5px] text-[#ABBEC3]">
                          ₪{formatNumber(row.remaining, 0)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex shrink-0 flex-col gap-1.5 overflow-hidden rounded-b-[18px] bg-[#14353C] py-[5px]">
                  <div className="flex w-full items-stretch px-[15px] py-2.5">
                    <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5">
                      <p className="w-full text-center font-rubik text-[12px] font-normal leading-[15px] text-[#00FFB3]">
                        ממוצע זמן מסך יומי בפועל
                      </p>
                      {onEditAverageHours ? (
                        <EditableMetricValue
                          dir="rtl"
                          onClick={onEditAverageHours}
                          valueClassName="whitespace-nowrap font-rubik text-[18px] font-bold leading-[21.6px] text-white"
                        >
                          <HoursSheotValue
                            hours={dailyAverage}
                            className="font-rubik text-[18px] font-bold leading-[21.6px] text-white"
                          />
                        </EditableMetricValue>
                      ) : (
                        <HoursSheotValue
                          hours={dailyAverage}
                          className="whitespace-nowrap font-rubik text-[18px] font-bold leading-[21.6px] text-white"
                        />
                      )}
                    </div>
                    <div
                      className="mx-2 w-px shrink-0 self-stretch"
                      style={{
                        backgroundImage:
                          'repeating-linear-gradient(to bottom, #ABBEC3 0 2px, transparent 2px 6px)',
                      }}
                      aria-hidden
                    />
                    <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5">
                      <p className="w-full text-center font-rubik text-[12px] font-normal leading-[15px] text-[#00FFB3]">
                        יתרת דמי כיס
                      </p>
                      <p className="w-full text-center font-rubik text-[18px] font-bold leading-[21.6px] text-white">
                        ₪{formatNumber(finalRemaining, 0)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          </div>

          <div className="mt-[30px] flex w-full shrink-0 flex-col gap-[7px]">
            <button
              type="button"
              disabled={!isDirty}
              onClick={() => {
                onApply?.();
                onClose();
              }}
              className="flex h-12 w-full items-center justify-center gap-2 overflow-hidden rounded-[18px] bg-white px-[15px] py-2 font-rubik text-[16px] font-bold leading-[1.28] tracking-[-0.32px] text-[#092125] shadow-[2px_2px_20px_rgba(109,109,109,0.15)] transition disabled:opacity-30"
            >
              יישום שינויים
            </button>
            <button
              type="button"
              disabled={!isDirty}
              onClick={() => onReset?.(baseline)}
              className="flex h-12 w-full items-center justify-center gap-2 overflow-hidden rounded-[18px] border border-white bg-transparent px-[15px] py-2 font-rubik text-[16px] font-bold leading-[1.28] tracking-[-0.32px] text-white shadow-[2px_2px_20px_rgba(109,109,109,0.15)] transition disabled:opacity-60"
            >
              איפוס
            </button>
          </div>
        </div>
      </div>
    </DealDrawerScreen>
  );
}
