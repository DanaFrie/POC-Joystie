'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { BudgetStepper } from '@/components/dashboard/challenge/BudgetStepper';
import { HoursHebrewStepper } from '@/components/temp/HoursHebrewStepper';
import { TempDealDrawerScreen } from '@/components/temp/TempDealDrawerScreen';

type ShellProps = {
  open: boolean;
  title: string;
  titleId: string;
  onClose: () => void;
  onConfirm: () => void;
  confirmLabel?: string;
  /** Parent calculator already shows the scrim — sheet-only swap. */
  suppressScrim?: boolean;
  children: ReactNode;
};

function EditDrawerShell({
  open,
  title,
  titleId,
  onClose,
  onConfirm,
  confirmLabel = 'הצגת חישוב',
  suppressScrim = false,
  children,
}: ShellProps) {
  return (
    <TempDealDrawerScreen
      open={open}
      labelledBy={titleId}
      onClose={onClose}
      suppressScrim={suppressScrim}
    >
      <div className="v03-oauth-terms-sheet relative flex h-auto max-h-full min-h-0 w-full flex-col overflow-hidden rounded-t-[32px] border-t border-white bg-[#092125] px-6 pt-[50px] pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[25px]">
        <button
          type="button"
          onClick={onClose}
          aria-label="סגור"
          className="absolute left-[17px] top-[14px] z-[2] flex size-7 items-center justify-center text-white"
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

        <div className="flex min-h-0 w-full flex-col gap-6 overflow-y-auto pb-2 v03-scroll-hidden">
          <div className="flex w-full flex-col items-center gap-3">
            <p
              id={titleId}
              className="w-full text-center font-rubik text-[18px] font-normal leading-[1.25] tracking-[-0.36px] text-white"
            >
              {title}
            </p>
            {children}
          </div>

          <button
            type="button"
            onClick={onConfirm}
            className="flex h-12 w-full shrink-0 items-center justify-center rounded-[18px] bg-white px-[15px] font-rubik text-[16px] font-bold leading-[1.28] tracking-[-0.32px] text-[#092125] shadow-[2px_2px_20px_rgba(109,109,109,0.15)]"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </TempDealDrawerScreen>
  );
}

type HoursEditDrawerProps = {
  open: boolean;
  /** Figma 15121:50607 default title, or יעד זמן מסך when editing the daily target. */
  title?: string;
  value: number;
  min: number;
  max: number;
  onClose: () => void;
  onConfirm: (value: number) => void;
  /** Live preview while stepping (e.g. update calculator ₪ under the מגרה). */
  onDraftChange?: (value: number) => void;
  confirmLabel?: string;
  suppressScrim?: boolean;
};

/**
 * Figma 15121:50607 — hours edit מגרה (daily target / average with arrow).
 */
export function TempHoursEditDrawer({
  open,
  title = 'ממוצע זמן מסך יומי בפועל',
  value,
  min,
  max,
  onClose,
  onConfirm,
  onDraftChange,
  confirmLabel,
  suppressScrim = false,
}: HoursEditDrawerProps) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    if (open) setDraft(value);
  }, [open, value]);

  return (
    <EditDrawerShell
      open={open}
      title={title}
      titleId="hours-edit-drawer-title"
      onClose={onClose}
      onConfirm={() => onConfirm(draft)}
      confirmLabel={confirmLabel}
      suppressScrim={suppressScrim}
    >
      <HoursHebrewStepper
        value={draft}
        min={min}
        max={max}
        onChange={(next) => {
          setDraft(next);
          onDraftChange?.(next);
        }}
        fullWidth
        minusOnLeft
      />
    </EditDrawerShell>
  );
}

type RateEditDrawerProps = {
  open: boolean;
  value: number;
  min: number;
  max: number;
  step: number;
  decimals?: number;
  onClose: () => void;
  onConfirm: (value: number) => void;
  onDraftChange?: (value: number) => void;
  confirmLabel?: string;
  suppressScrim?: boolean;
};

/**
 * Figma 15121:50608 — hourly rate מגרה.
 * Figma mock shows Hebrew hours by mistake; value is ILS (₪).
 */
export function TempHourlyRateEditDrawer({
  open,
  value,
  min,
  max,
  step,
  decimals = 1,
  onClose,
  onConfirm,
  onDraftChange,
  confirmLabel,
  suppressScrim = false,
}: RateEditDrawerProps) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    if (open) setDraft(value);
  }, [open, value]);

  return (
    <EditDrawerShell
      open={open}
      title="שווי שעת מסך חורגת"
      titleId="rate-edit-drawer-title"
      onClose={onClose}
      onConfirm={() => onConfirm(draft)}
      confirmLabel={confirmLabel}
      suppressScrim={suppressScrim}
    >
      <div className="flex w-full justify-center">
        <BudgetStepper
          value={draft}
          min={min}
          max={max}
          step={step}
          decimals={decimals}
          prefix="₪"
          minusOnLeft
          onChange={(next) => {
            setDraft(next);
            onDraftChange?.(next);
          }}
        />
      </div>
    </EditDrawerShell>
  );
}

type BudgetEditDrawerProps = {
  open: boolean;
  value: number;
  min: number;
  max: number;
  step: number;
  onClose: () => void;
  onConfirm: (value: number) => void;
  onDraftChange?: (value: number) => void;
  confirmLabel?: string;
  suppressScrim?: boolean;
};

/** דמי כיס מגרה — same ILS stepper pattern as 15121:50608. */
export function TempBudgetEditDrawer({
  open,
  value,
  min,
  max,
  step,
  onClose,
  onConfirm,
  onDraftChange,
  confirmLabel,
  suppressScrim = false,
}: BudgetEditDrawerProps) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    if (open) setDraft(value);
  }, [open, value]);

  return (
    <EditDrawerShell
      open={open}
      title="דמי כיס"
      titleId="budget-edit-drawer-title"
      onClose={onClose}
      onConfirm={() => onConfirm(draft)}
      confirmLabel={confirmLabel}
      suppressScrim={suppressScrim}
    >
      <div className="flex w-full justify-center">
        <BudgetStepper
          value={draft}
          min={min}
          max={max}
          step={step}
          decimals={0}
          prefix="₪"
          minusOnLeft
          onChange={(next) => {
            setDraft(next);
            onDraftChange?.(next);
          }}
        />
      </div>
    </EditDrawerShell>
  );
}
