'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import Image from 'next/image';
import {
  BudgetEditDrawer,
  HourlyRateEditDrawer,
  HoursEditDrawer,
} from '@/components/deals/DealValueEditDrawers';
import { JoystieCalculatorDrawer } from '@/components/deals/JoystieCalculatorDrawer';
import {
  FunnelViewportProvider,
  type FunnelViewportMetrics,
} from '@/components/ui/FunnelViewportContext';
import { DEAL_SETUP_ASSETS } from '@/constants/deal-setup';
import { V03_CHALLENGE_BUDGET, V03_CHALLENGE_HOURLY_RATE } from '@/constants/v03-challenge';
import type { CalculatorSnapshot } from '@/lib/challenge/joystieCalculator';

export type DealTermsDraft = {
  targetHours: number;
  weeklyBudget: number;
  hourlyRate: number;
  averageHours: number;
};

type DashboardDealTermsEditorProps = {
  open: boolean;
  initial: DealTermsDraft;
  onClose: () => void;
  /** Fired only when יישום שינויים changes target, budget, or rate. */
  onApplied: (next: Pick<DealTermsDraft, 'targetHours' | 'weeklyBudget' | 'hourlyRate'>) => void;
};

function termsChanged(initial: DealTermsDraft, next: DealTermsDraft): boolean {
  return (
    Math.abs(initial.targetHours - next.targetHours) >= 0.05 ||
    Math.abs(initial.weeklyBudget - next.weeklyBudget) >= 0.01 ||
    Math.abs(initial.hourlyRate - next.hourlyRate) >= 0.05
  );
}

function motionMs(full: number): number {
  if (typeof window === 'undefined') return full;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : full;
}

/** Calculator from parent redeem. Confirm schedules the new terms; it does not rewrite this week. */
export function DashboardDealTermsEditor({
  open,
  initial,
  onClose,
  onApplied,
}: DashboardDealTermsEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const appliedRef = useRef(false);
  const seededRef = useRef<DealTermsDraft | null>(null);
  const [metrics, setMetrics] = useState<FunnelViewportMetrics | null>(null);
  const [targetHours, setTargetHours] = useState(initial.targetHours);
  const [weeklyBudget, setWeeklyBudget] = useState(initial.weeklyBudget);
  const [hourlyRate, setHourlyRate] = useState(initial.hourlyRate);
  const [averageHours, setAverageHours] = useState(initial.averageHours);
  const [calcOpenBaseline, setCalcOpenBaseline] = useState<CalculatorSnapshot | null>(null);
  const [calcSheetCovered, setCalcSheetCovered] = useState(false);
  const [hoursEditOpen, setHoursEditOpen] = useState(false);
  const [hoursEditMode, setHoursEditMode] = useState<'average' | 'target'>('target');
  const [budgetEditOpen, setBudgetEditOpen] = useState(false);
  const [rateEditOpen, setRateEditOpen] = useState(false);

  if (!open && seededRef.current) {
    seededRef.current = null;
  }
  if (open && !seededRef.current) {
    seededRef.current = initial;
    setTargetHours(initial.targetHours);
    setWeeklyBudget(initial.weeklyBudget);
    setHourlyRate(initial.hourlyRate);
    setAverageHours(initial.averageHours);
    setCalcOpenBaseline({
      targetHours: initial.targetHours,
      weeklyBudget: initial.weeklyBudget,
      hourlyRate: initial.hourlyRate,
      averageHours: initial.averageHours,
    });
    setCalcSheetCovered(false);
    setHoursEditOpen(false);
    setBudgetEditOpen(false);
    setRateEditOpen(false);
    appliedRef.current = false;
  }

  useLayoutEffect(() => {
    if (!open) return undefined;
    const el = hostRef.current;
    if (!el) return undefined;
    const measure = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;
      if (width <= 0 || height <= 0) return;
      setMetrics({
        scale: 1,
        offsetX: 0,
        offsetY: 0,
        designWidth: width,
        viewportWidth: width,
        viewportHeight: height,
        needsVerticalScroll: false,
        usableCanvasHeightPx: height,
        canvasHeightPx: height,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [open]);

  const uncoverCalcSheet = () => {
    window.setTimeout(() => setCalcSheetCovered(false), motionMs(200));
  };

  const openNestedEditor = (openEditor: () => void) => {
    setCalcSheetCovered(true);
    window.setTimeout(openEditor, motionMs(180));
  };

  const snapshot = (): CalculatorSnapshot => ({
    targetHours,
    weeklyBudget,
    hourlyRate,
    averageHours,
  });

  const finish = () => {
    const seed = seededRef.current;
    const applied = appliedRef.current;
    appliedRef.current = false;
    onClose();
    if (!applied || !seed) return;
    const next = { targetHours, weeklyBudget, hourlyRate, averageHours };
    if (!termsChanged(seed, next)) return;
    onApplied({
      targetHours: next.targetHours,
      weeklyBudget: next.weeklyBudget,
      hourlyRate: next.hourlyRate,
    });
  };

  if (!open) return null;

  return (
    <div ref={hostRef} data-v03-funnel className="absolute inset-0 z-[75]">
      {metrics ? (
        <FunnelViewportProvider isDesktop={false} metrics={metrics} layoutReady>
          <JoystieCalculatorDrawer
            open
            sheetOpen={!calcSheetCovered}
            scrimClosable={!calcSheetCovered}
            targetHours={targetHours}
            weeklyBudget={weeklyBudget}
            hourlyRate={hourlyRate}
            averageHours={averageHours}
            openBaseline={calcOpenBaseline}
            onClose={finish}
            onApply={() => {
              appliedRef.current = true;
            }}
            onEditTargetHours={() => {
              setHoursEditMode('target');
              openNestedEditor(() => setHoursEditOpen(true));
            }}
            onEditAverageHours={() => {
              setHoursEditMode('average');
              openNestedEditor(() => setHoursEditOpen(true));
            }}
            onEditWeeklyBudget={() => openNestedEditor(() => setBudgetEditOpen(true))}
            onEditHourlyRate={() => openNestedEditor(() => setRateEditOpen(true))}
            onReset={(restored) => {
              setTargetHours(restored.targetHours);
              setWeeklyBudget(restored.weeklyBudget);
              setHourlyRate(restored.hourlyRate);
              setAverageHours(restored.averageHours);
            }}
          />
          <HoursEditDrawer
            open={hoursEditOpen}
            suppressScrim
            title={hoursEditMode === 'target' ? 'יעד מסך יומי' : 'ממוצע זמן מסך יומי בפועל'}
            value={hoursEditMode === 'target' ? targetHours : averageHours}
            min={0.5}
            max={hoursEditMode === 'target' ? Math.max(averageHours, 4) : 8}
            onClose={() => {
              setHoursEditOpen(false);
              uncoverCalcSheet();
            }}
            onConfirm={(next) => {
              const baseline = snapshot();
              if (hoursEditMode === 'target') setTargetHours(next);
              else setAverageHours(next);
              setHoursEditOpen(false);
              setCalcOpenBaseline(baseline);
              uncoverCalcSheet();
            }}
          />
          <BudgetEditDrawer
            open={budgetEditOpen}
            suppressScrim
            value={weeklyBudget}
            min={V03_CHALLENGE_BUDGET.min}
            max={V03_CHALLENGE_BUDGET.max}
            step={V03_CHALLENGE_BUDGET.step}
            onClose={() => {
              setBudgetEditOpen(false);
              uncoverCalcSheet();
            }}
            onConfirm={(next) => {
              setCalcOpenBaseline(snapshot());
              setWeeklyBudget(next);
              setBudgetEditOpen(false);
              uncoverCalcSheet();
            }}
          />
          <HourlyRateEditDrawer
            open={rateEditOpen}
            suppressScrim
            value={hourlyRate}
            min={V03_CHALLENGE_HOURLY_RATE.min}
            max={V03_CHALLENGE_HOURLY_RATE.max}
            step={V03_CHALLENGE_HOURLY_RATE.step}
            decimals={1}
            onClose={() => {
              setRateEditOpen(false);
              uncoverCalcSheet();
            }}
            onConfirm={(next) => {
              setCalcOpenBaseline(snapshot());
              setHourlyRate(next);
              setRateEditOpen(false);
              uncoverCalcSheet();
            }}
          />
        </FunnelViewportProvider>
      ) : null}
    </div>
  );
}

/** Shown after a confirmed terms change. The live week stays as it is until Sunday. */
export function DealTermsSundayNotice({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="absolute inset-0 z-[80] flex items-end justify-center bg-black/55 px-6 pb-8"
      dir="rtl"
      role="dialog"
      aria-labelledby="deal-terms-sunday-title"
      onClick={onClose}
    >
      <div
        className="flex w-full max-w-[327px] flex-col items-center gap-3 rounded-[28px] bg-[#0B2428] px-6 py-7 text-center"
        onClick={(event) => event.stopPropagation()}
      >
        <Image
          src={DEAL_SETUP_ASSETS.waDori}
          alt=""
          width={140}
          height={140}
          className="h-[140px] w-auto object-contain"
        />
        <p
          id="deal-terms-sunday-title"
          className="font-simpler text-[22px] font-bold leading-[1.2] text-white"
        >
          קיבלנו! בראשון הקרוב ישתנו התנאים
        </p>
        <p className="font-simpler text-[16px] font-normal leading-[1.28] text-[#97ABB1]">
          {'נדבר על זה במפגש הדיל במוצ"ש'}
        </p>
        <button
          type="button"
          onClick={onClose}
          className="mt-2 flex h-12 w-full items-center justify-center rounded-[18px] bg-white font-simpler text-[16px] font-bold text-[#092125]"
        >
          סגור
        </button>
      </div>
    </div>
  );
}
