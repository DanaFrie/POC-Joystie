'use client';

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type Ref,
} from 'react';
import { useRouter } from 'next/navigation';
import { BudgetStepper } from '@/components/dashboard/challenge/BudgetStepper';
import { HoursHebrewStepper } from '@/components/temp/HoursHebrewStepper';
import { TempDealBadgeCard } from '@/components/temp/TempDealBadgeCard';
import { TempDealDrawerScreen } from '@/components/temp/TempDealDrawerScreen';
import {
  TempBudgetEditDrawer,
  TempHourlyRateEditDrawer,
  TempHoursEditDrawer,
} from '@/components/temp/TempDealValueEditDrawers';
import {
  TempJoystieCalculatorDrawer,
  joystieCalculatorWeek,
  type CalculatorSnapshot,
} from '@/components/temp/TempJoystieCalculatorDrawer';
import { TempWhatsAppSkipDrawer } from '@/components/temp/TempWhatsAppSkipDrawer';
import { FunnelRouteLoading } from '@/components/onboarding/FunnelRouteLoading';
import { OnboardingLazyImage } from '@/components/onboarding/OnboardingLazyImage';
import {
  BALL_GAME_SLIDER_CTA_CLASS,
  BallGameSliderCard,
} from '@/components/onboarding/game/BallGameSliderCard';
import { CHILD_ONBOARDING_ASSETS } from '@/constants/child-onboarding-assets';
import { FunnelStepRoot } from '@/components/ui/funnel-layout';
import {
  TEMP_DEAL_CHILD_NAME,
  TEMP_DEAL_SETUP_ASSETS,
  TEMP_DEAL_SETUP_STEPS,
  TEMP_DEAL_WEEK_LABEL,
} from '@/constants/temp-deal-setup-review';
import {
  FUNNEL_CTA_HEIGHT_PX,
  V03_CTA_LABEL_CLASS,
} from '@/constants/funnel-vertical-layout';
import {
  V03_CHALLENGE_BUDGET,
  V03_CHALLENGE_HOURLY_RATE,
} from '@/constants/v03-challenge';
import { roundMoney, V03_CHALLENGE_DAYS } from '@/lib/challenge/v03ChallengeMath';
import {
  DORI_WHATSAPP_CONSULT_MESSAGE,
  DORI_WHATSAPP_PHONE,
} from '@/constants/whatsapp';
import { openWhatsAppWithMessage } from '@/lib/share/whatsapp';
import { formatHebrewHoursLabel, formatNumber } from '@/utils/formatting';

const TOTAL = TEMP_DEAL_SETUP_STEPS.length;

/** Celebrate hold before auto-advance to budget. */
const DEAL_SETUP_CELEBRATE_HOLD_MS = 3000;
/** Waiting screens around deal preview (Figma 50614 / 50619). */
const DEAL_SETUP_WAIT_HOLD_MS = 2200;

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Same layout as onboarding `FunnelStepFooter` CTAs (height 55, rounded-v03-button, V03 label). */
const CTA_PRESS = 'transition duration-200 ease-out active:scale-[0.98]';
const CTA_PRIMARY =
  `${V03_CTA_LABEL_CLASS} inline-flex flex-1 items-center justify-center gap-2 overflow-hidden rounded-v03-button bg-white px-[15px] py-2 text-v03-turquoise-950 shadow-v03-button ${CTA_PRESS} hover:brightness-95`;
const CTA_PRIMARY_FULL =
  `${V03_CTA_LABEL_CLASS} inline-flex w-full max-w-v03-content items-center justify-center gap-2 overflow-hidden rounded-v03-button bg-white px-[15px] py-2 text-v03-turquoise-950 shadow-v03-button ${CTA_PRESS} hover:brightness-95`;
const CTA_MINT =
  `${V03_CTA_LABEL_CLASS} inline-flex w-full max-w-v03-content items-center justify-center gap-2 overflow-hidden rounded-v03-button bg-v03-accent px-[15px] py-2 text-v03-green-900 shadow-v03-button ${CTA_PRESS} hover:brightness-105`;
const CTA_GHOST =
  `${V03_CTA_LABEL_CLASS} inline-flex w-[100px] shrink-0 items-center justify-center gap-2 overflow-hidden rounded-v03-button border border-white bg-transparent px-[15px] py-2 text-white shadow-v03-button ${CTA_PRESS} hover:bg-white/10`;

/** Step shell — short phones: clamp chrome so middle content fits without scroll. */
const STEP_SHELL =
  'relative flex h-full min-h-0 flex-1 flex-col overflow-hidden px-6 pb-[clamp(16px,3dvh,32px)] pt-[clamp(32px,7dvh,56px)]';
const STEP_SHELL_TIGHT =
  'relative flex h-full min-h-0 flex-1 flex-col overflow-hidden px-5 pb-[clamp(16px,3dvh,32px)] pt-[clamp(32px,7dvh,56px)]';
const STEP_COLUMN =
  'm-stagger relative z-[1] flex min-h-0 flex-1 flex-col gap-[clamp(6px,1.8dvh,24px)]';
const STEP_COLUMN_WIDE =
  'm-stagger relative z-[1] flex min-h-0 flex-1 flex-col gap-[clamp(6px,2dvh,32px)]';
const STEP_MIDDLE =
  'deal-setup-middle-scroll flex min-h-0 flex-1 flex-col items-center gap-[clamp(8px,1.8dvh,12px)]';
const STEP_MIDDLE_CENTER =
  'deal-setup-middle-scroll flex min-h-0 flex-1 flex-col items-center justify-center gap-[clamp(8px,1.8dvh,12px)]';
const STEP_HERO_WRAP =
  'flex min-h-[48px] max-h-[120px] w-full flex-1 items-center justify-center';
const STEP_HERO_IMG = 'h-full w-auto max-h-[120px] object-contain';
const STEP_H2 =
  'font-rubik text-[clamp(28px,5dvh,32px)] font-bold leading-[1.1] tracking-[-1.08px]';
const STEP_SUB =
  'font-rubik text-[clamp(14px,2.6dvh,16px)] leading-[1.25] text-[#DCE4E6]';
const STEP_STEPPER_CIRCLE =
  'h-[clamp(44px,8dvh,52px)] w-[clamp(44px,8dvh,52px)] shrink-0';

type DealPreviewCardProps = {
  ref: Ref<HTMLDivElement>;
  style: CSSProperties;
};

/** Scale the white deal preview card to fit remaining height (zoom, not transform). */
function DealPreviewScale({
  children,
}: {
  children: (cardProps: DealPreviewCardProps) => ReactNode;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const card = cardRef.current;
    if (!wrap || !card) return undefined;

    const sync = () => {
      // Reset zoom so we measure natural content height (not a prior scaled box).
      card.style.setProperty('--s', '1');
      card.style.setProperty('zoom', '1');
      void card.offsetHeight;
      // scrollHeight survives flex stretch; getBoundingClientRect can equal wrap height
      // when the row flex item was align-items:stretch.
      const natural = Math.max(card.scrollHeight, card.offsetHeight);
      const available = wrap.clientHeight;
      const next = natural > 0 ? Math.min(1, available / natural) : 1;
      card.style.setProperty('--s', String(next));
      card.style.setProperty('zoom', 'var(--s)');
    };

    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={wrapRef}
      className="flex min-h-0 w-full flex-1 items-start justify-center"
    >
      {children({
        ref: cardRef,
        style: { zoom: 'var(--s, 1)' } as CSSProperties,
      })}
    </div>
  );
}

/** Figma Ellipse 386 (top) + 385 (bottom-left) — turquoise #00FFB3 @ 0.9, layer blur 300. */
/** Figma 15121:50605 — «מה זה שעת מסך חורגת?» bottom sheet. */
function OvertimeHourSheet({
  open,
  onClose,
  childName,
}: {
  open: boolean;
  onClose: () => void;
  childName: string;
}) {
  return (
    <TempDealDrawerScreen
      open={open}
      labelledBy="overtime-hour-title"
      onClose={onClose}
    >
      <div className="v03-oauth-terms-sheet relative flex h-auto max-h-full min-h-0 w-full flex-col items-end overflow-hidden rounded-t-[32px] border-t border-white bg-[#092125] px-6 pt-[30px] pb-[max(32px,env(safe-area-inset-bottom))] backdrop-blur-[25px]">
        <div
          className="pointer-events-none absolute bottom-[-40px] left-[-63px] size-[176px] rounded-full"
          style={{
            background: 'rgba(0, 231, 162, 0.55)',
            filter: 'blur(100px)',
          }}
          aria-hidden
        />
        <div className="flex w-full items-center justify-start px-[15px]">
          <div className="flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-full bg-[#14353c]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={TEMP_DEAL_SETUP_ASSETS.circleQuestion}
              alt=""
              width={38}
              height={38}
            />
          </div>
        </div>
        <div className="flex min-h-0 w-full flex-col gap-6 overflow-y-auto v03-scroll-hidden">
          <div className="flex w-full flex-col items-end gap-3">
            <h2
              id="overtime-hour-title"
              className="w-full px-[15px] text-center font-rubik text-[30px] font-bold leading-[1.15] tracking-[-0.9px] text-white"
            >
              מה זה שעת מסך חורגת?
            </h2>
            <div className="flex w-full flex-col gap-5 px-[15px] text-right font-rubik text-[16px] font-normal leading-[1.28] tracking-[-0.32px] text-[#e3edea]">
              <p>
                שעה חורגת היא כל שעת מסך מעבר לזמן היומי שסיכמתם. למשל, אם קבעתם יעד של שעה וחצי ביום, רק הזמן שמעבר לשעה וחצי יתחיל לשחוק את דמי הכיס.
              </p>
              <p>
                הרעיון מבוסס על עיקרון <span className="font-bold">״המנה היומית״</span>: בדיוק כמו עם ממתקים, אפשר ליהנות גם ממסכים, אבל כדאי להגדיר מראש מהי המנה המתאימה.
              </p>
              <p>
                {`כן, הזמן שסיכמתם עליו הוא המנה היומית שבחרת עבור ${childName} - הוא יכול ליהנות ממנה ועדיין לשמור על התגמול. רק אם הוא בוחר לחרוג מעבר - מתחילה השחיקה.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-12 w-full shrink-0 items-center justify-center rounded-[18px] bg-white px-[15px] font-rubik text-[16px] font-bold leading-[1.28] tracking-[-0.32px] text-[#092125] shadow-[2px_2px_20px_rgba(109,109,109,0.15)]"
          >
            הבנתי
          </button>
        </div>
      </div>
    </TempDealDrawerScreen>
  );
}

function SoftGlow() {
  const discStyle = {
    width: 272,
    height: 272,
    borderRadius: 272,
    background: 'rgba(0, 255, 179, 0.9)',
    filter: 'blur(150px)',
  } as const;
  return (
    <>
      <div
        className="pointer-events-none absolute z-0"
        style={{ ...discStyle, left: 54, top: -156 }}
        aria-hidden
      />
      <div
        className="pointer-events-none absolute z-0"
        style={{ ...discStyle, left: -98, top: 757 }}
        aria-hidden
      />
    </>
  );
}

function CloseChip({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="סגירה"
      className="relative flex size-6 items-center justify-center rounded-full bg-white/30 p-1 backdrop-blur-[6.5px] before:absolute before:-inset-[10px] before:content-['']"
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
  );
}

function ProgressSegments({ filledFromEnd }: { filledFromEnd: number }) {
  const n = 5;
  const filled = Math.max(0, Math.min(n, filledFromEnd));
  return (
    <div className="flex w-full gap-2" dir="ltr" aria-hidden>
      {Array.from({ length: n }, (_, i) => {
        const fromEnd = n - i;
        const active = fromEnd <= filled;
        return (
          <div
            key={i}
            className={`h-1.5 flex-1 rounded-[300px] ${
              active ? 'bg-white' : 'bg-white/20'
            }`}
          />
        );
      })}
    </div>
  );
}

function SetupHeader({
  meta,
  filledFromEnd,
  onClose,
}: {
  meta: string;
  filledFromEnd: number;
  onClose: () => void;
}) {
  return (
    <div className="flex w-full shrink-0 flex-col gap-[18px]">
      {/* Close stays physical left; title stays physical right (Figma). */}
      <div className="flex items-start justify-between gap-3" dir="ltr">
        <CloseChip onClick={onClose} />
        <div className="flex min-w-0 flex-1 flex-col items-end gap-1 text-right" dir="rtl">
          <p className="w-full font-rubik text-[20px] font-bold leading-[1.2] tracking-[-0.4px] text-white">
            הגדרת דיל שבועי
          </p>
          <p className="w-full text-right font-rubik text-[14px] font-normal leading-[1.28] tracking-[-0.28px] text-white">
            {meta}
          </p>
        </div>
      </div>
      <ProgressSegments filledFromEnd={filledFromEnd} />
    </div>
  );
}

function FooterPair({
  primaryLabel,
  onPrimary,
  onBack,
}: {
  primaryLabel: string;
  onPrimary: () => void;
  onBack: () => void;
}) {
  /* Figma LTR flex: primary (wide) on the left, אחורה on the right. */
  return (
    <div className="mt-auto flex w-full shrink-0 gap-2" dir="ltr">
      <button
        type="button"
        className={CTA_PRIMARY}
        style={{ minHeight: FUNNEL_CTA_HEIGHT_PX }}
        onClick={onPrimary}
      >
        {primaryLabel}
      </button>
      <button
        type="button"
        className={CTA_GHOST}
        style={{ minHeight: FUNNEL_CTA_HEIGHT_PX }}
        onClick={onBack}
      >
        אחורה
      </button>
    </div>
  );
}

const INTRO_STEPS = [
  {
    badge: 'מוצאי שבת/יום ראשון',
    title: 'מגדירים את הדיל',
    body: 'קובעים דמי כיס ושווי שעת מסך, מחברים את דורי הדרקון לוואטסאפ ויוצאים לדרך!',
  },
  {
    badge: 'אמצע שבוע',
    title: 'היכרות מסכים',
    body: 'יחד עם דורי נכיר את הרגלי המסך שלכם קצת יותר לעומק',
  },
  {
    badge: 'יום שבת',
    title: 'סוגרים את הדיל',
    body: 'משחקים משחק משותף במסך, מצלמים את זמן המסך ומחשבים את דמי הכיס!',
  },
] as const;

/** DSM phone-check — savings card (physical right). */
function PhoneCheckIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="36"
      height="36"
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden
      className="shrink-0"
    >
      <path
        d="M25.5 10.5C25.5 6.96447 25.5 5.1967 24.4017 4.09834C23.3032 3 21.5355 3 18 3H13.5C9.96447 3 8.19671 3 7.09835 4.09834C6 5.1967 6 6.96447 6 10.5V25.5C6 29.0355 6 30.8032 7.09835 31.9017C8.19671 33 9.96447 33 13.5 33H18C21.5355 33 23.3032 33 24.4017 31.9017C25.5 30.8032 25.5 29.0355 25.5 25.5V24"
        stroke="#00FFB3"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M18.75 3H12.75L13.5 4.5H18L18.75 3Z"
        stroke="#00FFB3"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M18 18.75C18 18.75 20.0228 19.5101 21 22.5C21 22.5 25.7648 15 30 13.5"
        stroke="#00FFB3"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** DSM thumbs-up — recommendation note (physical right). */
function ThumbsUpIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden
      className="shrink-0"
    >
      <path
        d="M1.33325 8.33268V12.3327C1.33325 12.6425 1.33325 12.7973 1.35887 12.9261C1.46408 13.4551 1.87755 13.8685 2.40647 13.9737C2.53527 13.9993 2.69015 13.9993 2.99992 13.9993C3.30969 13.9993 3.46457 13.9993 3.59337 13.9737C4.12229 13.8685 4.53576 13.4551 4.64097 12.9261C4.66659 12.7973 4.66659 12.6425 4.66659 12.3327V8.33268C4.66659 8.02288 4.66659 7.86802 4.64097 7.73922C4.53576 7.21028 4.12229 6.79682 3.59337 6.69162C3.46457 6.66602 3.30969 6.66602 2.99992 6.66602C2.69015 6.66602 2.53527 6.66602 2.40647 6.69162C1.87755 6.79682 1.46408 7.21028 1.35887 7.73922C1.33325 7.86802 1.33325 8.02288 1.33325 8.33268Z"
        stroke="#ABBEC3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9.33341 6.66667H13.0072C13.9237 6.66667 14.6667 7.40967 14.6667 8.3262C14.6667 8.99433 14.5736 9.65927 14.3901 10.3017L13.9551 11.8241C13.5871 13.1121 12.4099 14 11.0705 14H9.00008C7.13341 14 5.2223 13.2222 4.66675 12.6667V8C4.66675 7.33333 5.48823 6.17851 6.66675 5C7.59001 4.07673 7.82068 3.26001 7.91215 2.66053C7.97061 2.27732 8.27908 2 8.66675 2C9.33341 2 10.3334 2.66667 10.3334 4C10.3334 5.33333 9.66675 6 9.33341 6.66667Z"
        stroke="#ABBEC3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const HOURS_STEP = 0.5;

function reductionPct(target: number, baseline: number): number {
  if (baseline <= 0) return 0;
  return ((baseline - target) / baseline) * 100;
}

/** Stepper value whose reduction % is closest to `goalPct`. */
function closestTargetToReduction(
  baseline: number,
  min: number,
  max: number,
  goalPct: number
): number {
  let best = min;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let t = min; t <= max + 1e-9; t = roundMoney(t + HOURS_STEP, 1)) {
    const dist = Math.abs(reductionPct(t, baseline) - goalPct);
    if (dist < bestDist - 1e-9) {
      bestDist = dist;
      best = t;
    }
  }
  return best;
}

type TargetRecNote = 'near50' | 'near75' | null;

function targetRecommendationNote(
  target: number,
  baseline: number,
  min: number,
  max: number
): TargetRecNote {
  if (baseline <= 0) return null;
  const near50 = closestTargetToReduction(baseline, min, max, 50);
  const near75 = closestTargetToReduction(baseline, min, max, 75);
  if (roundMoney(target, 1) === roundMoney(near50, 1)) return 'near50';
  if (roundMoney(target, 1) === roundMoney(near75, 1)) return 'near75';
  return null;
}

/**
 * Temp deal-setup funnel for UX review.
 * Parent deal setup, opened from the dashboard. Figma 15121:50593 → 15121:50622.
 */
export function TempDealSetupReviewFunnel({
  childName = TEMP_DEAL_CHILD_NAME,
  initialBaselineHours,
  onCreateDeal,
  onDismiss,
}: {
  childName?: string;
  initialBaselineHours?: number;
  onCreateDeal?: (draft: {
    baselineHours: number;
    targetHours: number;
    weeklyBudget: number;
    hourlyRate: number;
  }) => Promise<void> | void;
  onDismiss?: () => void;
}) {
  const router = useRouter();
  const CHILD = childName;
  const [step, setStep] = useState(0);
  const [exitStep, setExitStep] = useState<number | null>(null);
  const [navKind, setNavKind] = useState<'enter' | 'dissolve' | 'back'>('enter');
  const [baselineHours, setBaselineHours] = useState(initialBaselineHours ?? 3);
  const [editingBaseline, setEditingBaseline] = useState(false);
  const [targetHours, setTargetHours] = useState(1.5);
  const [weeklyBudget, setWeeklyBudget] = useState<number>(V03_CHALLENGE_BUDGET.default);
  const [hourlyRate, setHourlyRate] = useState(4);
  const [exampleHours, setExampleHours] = useState(2.5);
  const [celebrateIn, setCelebrateIn] = useState(false);
  const [dealCreatedIn, setDealCreatedIn] = useState(false);
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  /** Pre-edit snapshot so מגרה changes keep יישום שינויים enabled. */
  const [calcOpenBaseline, setCalcOpenBaseline] = useState<CalculatorSnapshot | null>(null);
  const [overtimeInfoOpen, setOvertimeInfoOpen] = useState(false);
  const [previewFullOpen, setPreviewFullOpen] = useState(false);
  const [previewPresent, setPreviewPresent] = useState(false);
  const [previewPhase, setPreviewPhase] = useState<'enter' | 'exit'>('enter');
  /** Calculator sheet tucked away while a nested editor covers it. */
  const [calcSheetCovered, setCalcSheetCovered] = useState(false);
  const [leavingForLoad, setLeavingForLoad] = useState(false);
  const [whatsappSkipOpen, setWhatsappSkipOpen] = useState(false);
  const [createFailed, setCreateFailed] = useState(false);
  const createState = useRef<'idle' | 'pending' | 'ok' | 'fail'>('idle');
  /** Figma 15121:50607 — hours edit from every arrow chip. */
  const [hoursEditOpen, setHoursEditOpen] = useState(false);
  const [hoursEditMode, setHoursEditMode] = useState<'average' | 'target'>('average');
  /** דמי כיס edit from calculator summary. */
  const [budgetEditOpen, setBudgetEditOpen] = useState(false);
  /** Figma 15121:50608 — ILS hourly rate edit from every rate arrow. */
  const [rateEditOpen, setRateEditOpen] = useState(false);

  const currentCalcSnapshot = (): CalculatorSnapshot => ({
    targetHours,
    weeklyBudget,
    hourlyRate,
    averageHours: exampleHours,
  });

  /** Open calculator; pass `baseline` when values already changed so dirty stays true. */
  const openCalculator = (baseline?: CalculatorSnapshot) => {
    setCalcOpenBaseline(baseline ?? currentCalcSnapshot());
    setCalculatorOpen(true);
  };

  /** Celebrate (step 3): pop from center, then auto-advance to budget. */
  useEffect(() => {
    if (step !== 3) {
      setCelebrateIn(false);
      return;
    }
    let cancelled = false;
    const raf = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        if (!cancelled) setCelebrateIn(true);
      });
    });
    const hold = prefersReducedMotion() ? 900 : DEAL_SETUP_CELEBRATE_HOLD_MS;
    const t = window.setTimeout(() => {
      setNavKind('enter');
      setExitStep(3);
      setStep(4);
    }, hold);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t);
    };
  }, [step]);

  /** Wait preview (step 6): מכינים תצוגה → deal preview. */
  useEffect(() => {
    if (step !== 6) return;
    const hold = prefersReducedMotion() ? 600 : DEAL_SETUP_WAIT_HOLD_MS;
    const t = window.setTimeout(() => {
      setNavKind('enter');
      setExitStep(6);
      setStep(7);
    }, hold);
    return () => window.clearTimeout(t);
  }, [step]);

  /** Wait create (step 8): upload the badge, then save the deal, then success. */
  useEffect(() => {
    if (step !== 8) return;
    if (!onCreateDeal) {
      const hold = prefersReducedMotion() ? 600 : DEAL_SETUP_WAIT_HOLD_MS;
      const t = window.setTimeout(() => {
        setNavKind('enter');
        setExitStep(8);
        setStep(9);
      }, hold);
      return () => window.clearTimeout(t);
    }
    if (createState.current === 'ok') {
      setNavKind('enter');
      setExitStep(8);
      setStep(9);
      return;
    }
    if (createState.current === 'fail') {
      setCreateFailed(true);
      return;
    }
    if (createState.current === 'pending') return;
    createState.current = 'pending';
    setCreateFailed(false);
    const draft = { baselineHours, targetHours, weeklyBudget, hourlyRate };
    void Promise.resolve(onCreateDeal(draft))
      .then(() => {
        createState.current = 'ok';
        setNavKind('enter');
        setExitStep(8);
        setStep(9);
      })
      .catch(() => {
        createState.current = 'fail';
        setCreateFailed(true);
      });
  }, [step, onCreateDeal, baselineHours, targetHours, weeklyBudget, hourlyRate]);

  /** Deal created (step 9): pop, then auto-advance to WhatsApp. */
  useEffect(() => {
    if (step !== 9) {
      setDealCreatedIn(false);
      return;
    }
    let cancelled = false;
    const raf = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        if (!cancelled) setDealCreatedIn(true);
      });
    });
    const hold = prefersReducedMotion() ? 900 : DEAL_SETUP_CELEBRATE_HOLD_MS;
    const t = window.setTimeout(() => {
      setNavKind('enter');
      setExitStep(9);
      setStep(10);
    }, hold);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t);
    };
  }, [step]);

  const motionMs = (full: number, reduced = 150) =>
    prefersReducedMotion() ? reduced : full;

  const go = (delta: number) => {
    setEditingBaseline(false);
    setWhatsappSkipOpen(false);
    setLeavingForLoad(false);
    const next = Math.max(0, Math.min(TOTAL - 1, step + delta));
    setNavKind(delta < 0 ? 'back' : 'enter');
    if (prefersReducedMotion() || next === step) {
      setExitStep(null);
      setStep(next);
      return;
    }
    setExitStep(step);
    setStep(next);
  };

  useEffect(() => {
    if (exitStep === null) return undefined;
    const t = window.setTimeout(
      () => setExitStep(null),
      prefersReducedMotion() ? 150 : 180,
    );
    return () => window.clearTimeout(t);
  }, [exitStep, step]);

  /** Fade current step out, then advance into a loading wait screen. */
  const goToLoading = (nextStep: 6 | 8) => {
    setEditingBaseline(false);
    setLeavingForLoad(false);
    setNavKind('enter');
    if (prefersReducedMotion() || nextStep === step) {
      setExitStep(null);
      setStep(nextStep);
      return;
    }
    setExitStep(step);
    setStep(nextStep);
  };

  const uncoverCalcSheet = () => {
    window.setTimeout(() => setCalcSheetCovered(false), motionMs(200));
  };

  const openNestedEditor = (open: () => void) => {
    setCalcSheetCovered(true);
    window.setTimeout(() => open(), motionMs(180));
  };

  const closeFunnel = () => {
    if (onDismiss) onDismiss();
    else reset();
  };

  const leaveToDashboard = () => {
    setWhatsappSkipOpen(false);
    if (onDismiss) {
      onDismiss();
      return;
    }
    router.push('/dashboard');
  };

  const reset = () => {
    createState.current = 'idle';
    setCreateFailed(false);
    setNavKind('enter');
    setExitStep(null);
    setEditingBaseline(false);
    setCelebrateIn(false);
    setDealCreatedIn(false);
    setWhatsappSkipOpen(false);
    setCalculatorOpen(false);
    setCalcSheetCovered(false);
    setOvertimeInfoOpen(false);
    setPreviewFullOpen(false);
    setLeavingForLoad(false);
    setStep(0);
  };
  const motionClass =
    navKind === 'back' ? 'deal-setup-step-in-back' : 'deal-setup-step-in-forward';
  const exitMotionClass = 'deal-setup-step-out';
  const stepExitClass = leavingForLoad ? ' deal-setup-to-loading-exit' : '';

  useEffect(() => {
    if (previewFullOpen) {
      setPreviewPresent(true);
      setPreviewPhase('enter');
      return;
    }
    if (previewPresent) setPreviewPhase('exit');
  }, [previewFullOpen, previewPresent]);

  useLayoutEffect(() => {
    const root = document.querySelector('.temp-deal-setup-review');
    if (!root) return undefined;
    const els = Array.from(
      root.querySelectorAll<HTMLElement>('.deal-setup-middle-scroll')
    );
    const observers: ResizeObserver[] = [];
    for (const el of els) {
      const sync = () => {
        el.classList.toggle(
          'is-overflowing',
          el.scrollHeight > el.clientHeight + 1
        );
      };
      sync();
      const ro = new ResizeObserver(sync);
      ro.observe(el);
      observers.push(ro);
    }
    return () => {
      for (const ro of observers) ro.disconnect();
    };
  }, [step]);

  const savedDaily = Math.max(0, roundMoney(baselineHours - targetHours, 1));
  const savedWeekly = roundMoney(savedDaily * V03_CHALLENGE_DAYS, 1);
  const exampleRemaining = joystieCalculatorWeek({
    targetHours,
    weeklyBudget,
    hourlyRate,
    averageHours: exampleHours,
  }).finalRemaining;

  const weekMeta = TEMP_DEAL_WEEK_LABEL;
  const targetLabel = formatHebrewHoursLabel(targetHours);
  const targetHoursMin = 0.5;
  const targetHoursMax = Math.max(baselineHours, 4);
  const targetRecNote = targetRecommendationNote(
    targetHours,
    baselineHours,
    targetHoursMin,
    targetHoursMax
  );

  const renderStep = (s: number) => (
          <>
      {s === 0 && (
        <section
          className={`relative flex h-full min-h-0 flex-1 flex-col overflow-hidden`}
        >
          {/* Hills/path only — full-bleed cover; no home-indicator / footer chrome. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={TEMP_DEAL_SETUP_ASSETS.introBg}
            alt=""
            className="pointer-events-none absolute inset-0 z-0 h-full w-full object-cover"
            draggable={false}
          />

          {/* Figma 15121:50616 — CSS hierarchy (not absolute rail overlay). */}
          <button
            type="button"
            aria-label="חזרה"
            onClick={() => {
              if (step === 0) {
                if (onDismiss) onDismiss();
                else reset();
                return;
              }
              reset();
            }}
            className="absolute right-6 top-[clamp(40px,7dvh,58.5px)] z-[2] flex size-6 items-center justify-center text-white before:absolute before:-inset-[10px] before:content-['']"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path
                d="M9 6l6 6-6 6"
                stroke="white"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>

          <div className="m-item relative z-[1] mx-auto mt-[clamp(40px,8dvh,91px)] flex w-[263px] shrink-0 flex-col items-center">
            <h1 className="w-[255px] text-center font-rubik text-[clamp(32px,5.5dvh,40px)] font-bold leading-[1.1] tracking-[-1.2px] text-white">
              מתחילים את הדיל הראשון!
            </h1>
          </div>

          {/* Timeline — clamp gaps/lines so short phones fit without scroll. */}
          <div
            className="deal-setup-middle-scroll relative z-[1] mx-auto flex min-h-0 w-[min(338px,100%)] flex-1 flex-col items-end gap-[clamp(6px,2dvh,30px)] px-6 pb-2 pt-[clamp(4px,1.5dvh,32px)]"
            dir="ltr"
          >
            {INTRO_STEPS.map((item, i) => {
              const isLast = i === INTRO_STEPS.length - 1;
              return (
                <div
                  key={item.title}
                  className="deal-setup-timeline-item relative flex min-h-0 w-full shrink-0 items-start justify-end gap-2"
                  style={{ animationDelay: `${160 + i * 70}ms` }}
                >
                  <div className="flex min-w-0 flex-1 flex-col items-end">
                    <div className="flex w-full flex-col items-end gap-1">
                      <span className="inline-flex items-center justify-center rounded-full bg-white/20 px-2 py-1.5 font-rubik text-[12px] font-bold leading-[1.1] tracking-[-0.36px] text-white">
                        {item.badge}
                      </span>
                      <div className="flex w-full flex-col items-start justify-center gap-1">
                        <h2 className="w-full text-right font-rubik text-[clamp(20px,3.3dvh,24px)] font-bold leading-[1.1] tracking-[-0.72px] text-white">
                          {item.title}
                        </h2>
                        <p className="w-full text-right font-rubik text-[clamp(14px,2.4dvh,18px)] font-normal leading-[1.25] tracking-[-0.36px] text-[#DCE4E6]">
                          {item.body}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="relative flex w-[27px] shrink-0 flex-col items-center justify-center">
                    <div
                      className={`flex items-center py-[5px] ${isLast ? '' : 'mb-[-7px]'}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={TEMP_DEAL_SETUP_ASSETS.timelineDot}
                        alt=""
                        width={15}
                        height={15}
                        className="size-[15px] shrink-0"
                        draggable={false}
                      />
                    </div>
                    {!isLast ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={TEMP_DEAL_SETUP_ASSETS.timelineLine}
                        alt=""
                        width={3}
                        height={142}
                        className="h-[clamp(40px,calc(19dvh-40px),140px)] w-[3px] shrink-0"
                        draggable={false}
                      />
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>

          <div
            className="pointer-events-none relative z-[1] h-[clamp(24px,6dvh,110px)] w-full shrink-0"
            aria-hidden
          />

          <div className="m-item deal-setup-rise-late relative z-[1] mx-auto flex w-full max-w-[375px] shrink-0 flex-col items-center px-6 pb-[clamp(12px,3dvh,32px)] pt-1">
            <button
              type="button"
              className={`${CTA_MINT} w-full max-w-[327px]`}
              style={{ minHeight: FUNNEL_CTA_HEIGHT_PX }}
              onClick={() => go(1)}
            >
              קדימה, מתחילים!
            </button>
          </div>
        </section>
      )}

      {s === 1 && (
        <section className={`${STEP_SHELL}${stepExitClass}`}>
          <SoftGlow />
          <div className={STEP_COLUMN_WIDE}>
            <SetupHeader
              meta={weekMeta}
              filledFromEnd={1}
              onClose={closeFunnel}
            />
            <div className={STEP_MIDDLE_CENTER}>
              <div className={STEP_HERO_WRAP}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={TEMP_DEAL_SETUP_ASSETS.clock}
                  alt=""
                  width={120}
                  height={120}
                  className={STEP_HERO_IMG}
                  draggable={false}
                />
              </div>
              <h2 className="w-full text-center font-rubik text-[36px] font-bold leading-[1.1] tracking-[-1.08px]">
                {`מהו זמן המסך היומי של ${CHILD} כרגע?`}
              </h2>
              <div className="flex w-full flex-col items-center gap-1.5">
                <p
                  className={`font-rubik text-[14px] text-[#97ABB1] ${
                    editingBaseline ? 'invisible' : ''
                  }`}
                  aria-hidden={editingBaseline}
                >
                  זה הנתון שקיבלנו מכם בשלב ההצטרפות
                </p>
                <HoursHebrewStepper
                  value={baselineHours}
                  min={0.5}
                  max={8}
                  onChange={setBaselineHours}
                  boxed
                  softValue
                  controlsVisible={editingBaseline}
                  animateControls
                  boxedActive={editingBaseline}
                />
                <button
                  type="button"
                  className={`deal-edit-link relative font-rubik text-[14px] text-[#97ABB1] underline before:absolute before:-inset-x-[6px] before:-inset-y-[12px] before:content-[''] ${
                    editingBaseline ? 'is-leaving' : ''
                  }`}
                  aria-hidden={editingBaseline}
                  tabIndex={editingBaseline ? -1 : 0}
                  onClick={() => setEditingBaseline(true)}
                >
                  עריכה
                </button>
              </div>
            </div>
            <button
              type="button"
              className={`${CTA_PRIMARY_FULL} mt-auto shrink-0`}
              style={{ minHeight: FUNNEL_CTA_HEIGHT_PX }}
              onClick={() => {
                setTargetHours((t) => Math.min(t, baselineHours));
                go(1);
              }}
            >
              המשך
            </button>
          </div>
        </section>
      )}

      {s === 2 && (
        <section className={`${STEP_SHELL}${stepExitClass}`}>
          <SoftGlow />
          <div className={STEP_COLUMN}>
            <SetupHeader meta={weekMeta} filledFromEnd={2} onClose={closeFunnel} />
            <div className={STEP_MIDDLE_CENTER}>
              <div className={STEP_HERO_WRAP}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={TEMP_DEAL_SETUP_ASSETS.chart}
                  alt=""
                  width={120}
                  height={120}
                  className={STEP_HERO_IMG}
                  draggable={false}
                />
              </div>
              <h2 className="w-full text-center font-rubik text-[36px] font-bold leading-[1.1] tracking-[-1.08px]">
                מה מבחינתך יהיה זמן המסך היומי הרצוי?
              </h2>
              <HoursHebrewStepper
                value={targetHours}
                min={targetHoursMin}
                max={targetHoursMax}
                onChange={setTargetHours}
                softValue
              />
              <div className="flex w-full max-w-v03-content flex-col gap-1.5">
                {/* dir=ltr keeps phone-check on physical right (DSM). */}
                <div
                  className="flex w-full max-w-[298px] items-center gap-4 self-center rounded-[18px] bg-white/5 py-2.5 pl-3.5 pr-2"
                  dir="ltr"
                >
                  <p className="min-w-0 flex-1 text-right font-rubik text-[18px] leading-[1.25] text-[#97ABB1]">
                    {`זה אומר ש${CHILD} יחסוך זמן של `}
                    <span className="font-bold text-[#97ABB1]">
                      {formatHebrewHoursLabel(savedDaily)}
                    </span>
                    {' '}
                    ביום
                  </p>
                  <PhoneCheckIcon />
                </div>
                <div
                  className={`deal-target-rec flex min-h-[21px] w-full items-center justify-center gap-1.5 ${
                    targetRecNote ? '' : 'is-hidden'
                  }`}
                  dir="ltr"
                  aria-hidden={!targetRecNote}
                >
                  <p className="whitespace-nowrap text-right font-rubik text-[14px] text-[#97ABB1]">
                    {targetRecNote === 'near75'
                      ? 'הפחתה של 75% עלולה להיות קיצונית מדי לשלב זה'
                      : 'הפחתה של כ-50% עומדת בהמלצה של ג׳ויסטי'}
                  </p>
                  <ThumbsUpIcon />
                </div>
              </div>
            </div>
            <FooterPair
              primaryLabel="המשך"
              onPrimary={() => go(1)}
              onBack={() => go(-1)}
            />
          </div>
        </section>
      )}

      {s === 3 && (
        <section
          className={`relative flex h-full flex-1 flex-col items-center justify-center overflow-hidden px-8`}
        >
          <SoftGlow />
          <div className="relative z-[1] flex h-[263px] w-[295px] flex-col items-center justify-center text-center">
            <div className={`deal-setup-celebrate-check size-[100px] ${celebrateIn ? 'is-in' : ''}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={TEMP_DEAL_SETUP_ASSETS.check}
                alt=""
                width={100}
                height={100}
                className="size-[100px]"
                draggable={false}
              />
            </div>
            <div
              className={`deal-setup-celebrate-copy mt-8 flex w-full flex-col items-center gap-[15px] ${
                celebrateIn ? 'is-in' : ''
              }`}
            >
              <h2 className="font-rubik text-[36px] font-bold leading-[1.1] tracking-[-1.08px]">
                יעד מעולה!
              </h2>
              <p className="font-rubik text-[24px] font-normal leading-[1.2] tracking-[-0.72px]">
                {`אם ${CHILD} יהיה רק ${targetLabel} במסך ביום - הוא יחסוך ${formatNumber(savedWeekly, 1)} שעות של מסך, רק השבוע!`}
              </p>
            </div>
          </div>
        </section>
      )}

      {s === 4 && (
        <section className={`${STEP_SHELL}`}>
          <SoftGlow />
          <div className={STEP_COLUMN}>
            <SetupHeader
              meta={`${weekMeta}  ·  ${targetLabel} ביום`}
              filledFromEnd={3}
              onClose={closeFunnel}
            />
            <div className={`${STEP_MIDDLE} pt-2`}>
              <div className={STEP_HERO_WRAP}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={TEMP_DEAL_SETUP_ASSETS.coins}
                  alt=""
                  width={120}
                  height={120}
                  className={STEP_HERO_IMG}
                  draggable={false}
                />
              </div>
              <div className="flex shrink-0 flex-col gap-1.5 text-center">
                <h2 className={STEP_H2}>
                  כמה דמי כיס השבוע?
                </h2>
                <p className={STEP_SUB}>
                  {`זה הסכום שיחכה ל${CHILD} בסוף השבוע, במידה ויעמוד ביעד`}
                </p>
              </div>
              <BudgetStepper
                value={weeklyBudget}
                min={V03_CHALLENGE_BUDGET.min}
                max={V03_CHALLENGE_BUDGET.max}
                step={V03_CHALLENGE_BUDGET.step}
                onChange={setWeeklyBudget}
                softValue
                circleClassName={STEP_STEPPER_CIRCLE}
              />
              <div className="w-full shrink-0 rounded-[18px] bg-white/5 p-[clamp(12px,2.4dvh,16px)]">
                <div className="mb-2 flex items-center gap-1.5" dir="rtl">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    className="size-6 shrink-0 aspect-square"
                    aria-hidden
                  >
                    <path
                      d="M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z"
                      stroke="#00FFB3"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M12 16V12"
                      stroke="#00FFB3"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M11.875 8.25H12M11.75 8.25C11.75 8.11193 11.8619 8 12 8C12.1381 8 12.25 8.11193 12.25 8.25C12.25 8.38807 12.1381 8.5 12 8.5C11.8619 8.5 11.75 8.38807 11.75 8.25Z"
                      stroke="#00FFB3"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <p className="font-rubik text-[clamp(13px,2.4dvh,16px)] text-[#97ABB1]">איך זה עובד?</p>
                </div>
                <p className="text-right font-rubik text-[clamp(13px,2.4dvh,14px)] leading-[1.28] text-white">
                  {`אם ${CHILD} יהיה במסך עד ${targetLabel} ביום - הוא ירוויח את כל הסכום. עם זאת, אם ${CHILD} יבחר לבלות יותר זמן במסך, הוא ישחוק בהדרגה את הסכום.`}
                </p>
              </div>
            </div>
            <FooterPair
              primaryLabel="המשך"
              onPrimary={() => go(1)}
              onBack={() => {
                setNavKind('back');
                setEditingBaseline(false);
                setCelebrateIn(false);
                setStep(0);
              }}
            />
          </div>
        </section>
      )}

      {s === 5 && (
        <section className={`${STEP_SHELL_TIGHT}${stepExitClass}`}>
          <SoftGlow />
          <div className={STEP_COLUMN}>
            <SetupHeader
              meta={`₪${formatNumber(weeklyBudget, 0)} דמי כיס  ·  ${targetLabel} ביום  ·  ${weekMeta}`}
              filledFromEnd={4}
              onClose={closeFunnel}
            />
            <div className={`${STEP_MIDDLE} pt-1`}>
              <div className={STEP_HERO_WRAP}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={TEMP_DEAL_SETUP_ASSETS.phone}
                  alt=""
                  width={120}
                  height={120}
                  className={STEP_HERO_IMG}
                  draggable={false}
                />
              </div>
              <div className="flex shrink-0 flex-col gap-1.5 text-center">
                <h2 className={STEP_H2}>
                  כמה שווה שעת מסך{' '}
                  <span className="whitespace-nowrap">
                    חורגת?
                    <button
                      type="button"
                      onClick={() => setOvertimeInfoOpen(true)}
                      aria-label="מה זה שעת מסך חורגת?"
                      className="relative -my-2 -ms-1 -me-2 inline-flex h-11 w-11 shrink-0 items-center justify-center align-middle"
                    >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="28"
                      height="28"
                      viewBox="0 0 28 28"
                      fill="none"
                      className="size-7 aspect-square"
                      aria-hidden
                    >
                      <path
                        d="M25.6666 13.9997C25.6666 20.443 20.4432 25.6663 13.9999 25.6663C7.5566 25.6663 2.33325 20.443 2.33325 13.9997C2.33325 7.55635 7.5566 2.33301 13.9999 2.33301C20.4432 2.33301 25.6666 7.55635 25.6666 13.9997Z"
                        stroke="#ABBEC3"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M11.0833 11.0837C11.0833 9.47283 12.3891 8.16699 13.9999 8.16699C15.6107 8.16699 16.9166 9.47283 16.9166 11.0837C16.9166 12.0834 16.4136 12.9656 15.6469 13.4912C14.8496 14.0375 13.9999 14.7839 13.9999 15.7503"
                        stroke="#ABBEC3"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M14.1458 19.5417H13.9999M14.2916 19.5417C14.2916 19.7028 14.161 19.8333 13.9999 19.8333C13.8388 19.8333 13.7083 19.7028 13.7083 19.5417C13.7083 19.3805 13.8388 19.25 13.9999 19.25C14.161 19.25 14.2916 19.3805 14.2916 19.5417Z"
                        stroke="#ABBEC3"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    </button>
                  </span>
                </h2>
                <p className={STEP_SUB}>
                  {`כל שעת מסך מעבר ליעד (${targetLabel}) תוגדר כשעה חורגת ותשחוק את דמי הכיס`}
                </p>
              </div>
              <BudgetStepper
                value={hourlyRate}
                min={V03_CHALLENGE_HOURLY_RATE.min}
                max={V03_CHALLENGE_HOURLY_RATE.max}
                step={V03_CHALLENGE_HOURLY_RATE.step}
                decimals={1}
                onChange={setHourlyRate}
                softValue
                circleClassName={STEP_STEPPER_CIRCLE}
              />
              <div className="flex w-full shrink-0 flex-col gap-1.5">
                <div
                  className="flex items-center gap-2 rounded-[18px] bg-white/5 p-[clamp(12px,2.4dvh,16px)]"
                  dir="rtl"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="40"
                    height="40"
                    viewBox="0 0 40 40"
                    fill="none"
                    className="size-10 shrink-0 aspect-square"
                    aria-hidden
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
                  <div className="flex min-w-0 flex-1 flex-col gap-2 text-right">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-rubik text-[clamp(13px,2.4dvh,14px)] text-[#DCE4E6]">
                        {`אם ${CHILD} יבלה במסך כל יום`}
                      </p>
                      <button
                        type="button"
                        className="relative -my-[9.5px] inline-flex min-h-[44px] items-center py-[9.5px]"
                        onClick={() => {
                          setHoursEditMode('average');
                          setHoursEditOpen(true);
                        }}
                      >
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-[#254851] px-1.5 py-0.5 font-rubik text-[14px] text-[#DCE4E6]">
                          <span key={exampleHours} className="deal-setup-tick inline-block">
                            {formatHebrewHoursLabel(exampleHours)}
                          </span>
                          <span aria-hidden>▾</span>
                        </span>
                      </button>
                    </div>
                    <div className="h-px w-full border-t border-dashed border-white/20" />
                    <p className="w-full font-rubik text-[clamp(13px,2.4dvh,14px)] text-[#DCE4E6]">
                      יישארו לו בסוף השבוע{' '}
                      <span key={exampleRemaining} className="deal-setup-tick inline-block font-bold">₪{formatNumber(exampleRemaining, 0)}</span>
                    </p>
                  </div>
                </div>
                <p className="shrink-0 text-center font-rubik text-[clamp(13px,2.4dvh,14px)] text-[#BCC8CB]">
                  רוצה לשחק עם המספרים?{' '}
                  <button
                    type="button"
                    className="relative text-[#00FFB3] no-underline before:absolute before:-inset-x-[6px] before:-inset-y-[12px] before:content-['']"
                    onClick={() => openCalculator()}
                  >
                    למחשבון ג׳ויסטי &gt;&gt;
                  </button>
                </p>
              </div>
            </div>
            <FooterPair
              primaryLabel="שלב אחרון"
              onPrimary={() => goToLoading(6)}
              onBack={() => go(-1)}
            />
          </div>
        </section>
      )}

      {s === 6 && (
        <div className="deal-setup-loading-enter flex h-full min-h-0 flex-1 flex-col">
          <FunnelRouteLoading
            headline="מכינים תצוגה מקדימה של הדיל"
            surface="dark"
            cover="funnel"
          />
        </div>
      )}

      {s === 7 && (
        <section className={`${STEP_SHELL}${stepExitClass}`}>
          <SoftGlow />
          <div className={STEP_COLUMN}>
            <SetupHeader
              meta={`₪${formatNumber(weeklyBudget, 0)} דמי כיס  ·  ${targetLabel} ביום  ·  ${weekMeta}`}
              filledFromEnd={5}
              onClose={closeFunnel}
            />
            <div className={`${STEP_MIDDLE} gap-2.5 pt-2`}>
              <p className="shrink-0 font-rubik text-[18px] text-[#DCE4E6]">
                {`הנה הדיל שישלח ל${CHILD}:`}
              </p>
              <DealPreviewScale>
                {({ ref, style }) => (
                  <div
                    ref={ref}
                    style={style}
                    className="flex flex-col items-center gap-3.5 rounded-[35px] bg-white px-5 py-4"
                  >
                    <button
                      type="button"
                      onClick={() => setPreviewFullOpen(true)}
                      className="font-rubik text-[20px] font-bold tracking-[-0.4px] text-[#05161A] underline underline-offset-2"
                    >
                      לצפייה במסך מלא
                    </button>
                    <TempDealBadgeCard
                      childName={CHILD}
                      weeklyBudget={weeklyBudget}
                      targetHours={targetHours}
                      hourlyRate={hourlyRate}
                      jarSrc={TEMP_DEAL_SETUP_ASSETS.dealJar}
                      doriSrc={TEMP_DEAL_SETUP_ASSETS.dealDori}
                      timerSrc={TEMP_DEAL_SETUP_ASSETS.dealTimer}
                    />
                  </div>
                )}
              </DealPreviewScale>
            </div>
            <div className="flex w-full gap-2" dir="ltr">
              <button
                type="button"
                className={CTA_MINT.replace('w-full max-w-v03-content', 'flex-1')}
                style={{ minHeight: FUNNEL_CTA_HEIGHT_PX }}
                onClick={() => goToLoading(8)}
              >
                יצירת דיל
              </button>
              <button
                type="button"
                className={CTA_GHOST}
                style={{ minHeight: FUNNEL_CTA_HEIGHT_PX }}
                onClick={() => {
                  setNavKind('back');
                  setStep(5);
                }}
              >
                אחורה
              </button>
            </div>
          </div>
        </section>
      )}

      {s === 8 && (
        <div className="deal-setup-loading-enter flex h-full min-h-0 flex-1 flex-col">
          {createFailed ? (
            <section className="relative flex h-full flex-1 items-center justify-center bg-[#05161A] px-6">
              <BallGameSliderCard
                compact
                footer={
                  <button
                    type="button"
                    className={BALL_GAME_SLIDER_CTA_CLASS}
                    onClick={reset}
                  >
                    חזרה להתחלה
                  </button>
                }
              >
                <div className="aspect-square h-[291px] w-[291px] shrink-0">
                  <OnboardingLazyImage
                    src={CHILD_ONBOARDING_ASSETS.doriDisappointed}
                    alt=""
                    className="size-full object-contain"
                    priority
                  />
                </div>
                <p className="w-full shrink-0 text-center font-simpler text-[30px] font-black leading-[33px] tracking-[-0.6px] text-white">
                  נראה שלא הצלחנו להמשיך
                </p>
              </BallGameSliderCard>
            </section>
          ) : (
            <FunnelRouteLoading
              headline="יוצרים את הדיל"
              surface="dark"
              cover="funnel"
            />
          )}
        </div>
      )}

      {s === 9 && (
        <section
          className={`relative flex h-full flex-1 flex-col items-center justify-center overflow-hidden bg-[#092125] px-[22px]`}
        >
          <SoftGlow />
          <div className="relative z-[1] flex w-full max-w-[327px] flex-col items-center gap-6 text-center">
            <div className={`deal-setup-celebrate-check size-[49px] ${dealCreatedIn ? 'is-in' : ''}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={TEMP_DEAL_SETUP_ASSETS.dealCreatedCheck}
                alt=""
                width={49}
                height={49}
                className="size-[49px]"
                draggable={false}
              />
            </div>
            <h2
              className={`deal-setup-celebrate-copy w-full font-rubik text-[30px] font-extrabold leading-[1.1] tracking-[-0.9px] text-white ${
                dealCreatedIn ? 'is-in' : ''
              }`}
            >
              הדיל נוצר בהצלחה!
            </h2>
          </div>
        </section>
      )}

      {s === 10 && (
        <section
          className={`relative h-full flex-1 overflow-hidden bg-[#05161A]`}
        >
          <SoftGlow />
          {/* Figma 15121:50621 — absolute artboard positions (375×812). */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={TEMP_DEAL_SETUP_ASSETS.waDori}
            alt=""
            width={100}
            height={100}
            className="pointer-events-none absolute left-1/2 top-[75px] z-[1] size-[100px] -translate-x-1/2 object-contain"
            draggable={false}
          />
          <div className="absolute left-[25px] top-[187px] z-[1] flex w-[325px] flex-col gap-[9px] text-center">
            <h2 className="w-full font-rubik text-[36px] font-bold leading-[1.1] tracking-[-1.08px] text-white">
              עוברים לקבוצת הוואטסאפ עם דורי!
            </h2>
            <p className="w-full font-rubik text-[18px] font-normal leading-[1.25] tracking-[-0.36px] text-[#97ABB1]">
              תזכורות, דיווחי זמן מסך והצעות יעברו דרך שם
            </p>
          </div>
          <button
            type="button"
            className={`${CTA_MINT} absolute left-1/2 top-[335px] z-[1] w-[327px] max-w-none -translate-x-1/2`}
            style={{ minHeight: FUNNEL_CTA_HEIGHT_PX }}
            onClick={() => {
              openWhatsAppWithMessage(DORI_WHATSAPP_CONSULT_MESSAGE, DORI_WHATSAPP_PHONE);
              leaveToDashboard();
            }}
          >
            חיבור לוואטסאפ
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={TEMP_DEAL_SETUP_ASSETS.whatsappIcon}
              alt=""
              width={18}
              height={18}
              className="size-[18px] object-contain"
              draggable={false}
            />
          </button>
          <button
            type="button"
            className="absolute left-1/2 top-[402px] z-[1] w-[327px] -translate-x-1/2 text-center font-rubik text-[20px] font-normal leading-[1.2] tracking-[-0.4px] text-[#E3EDEA] underline underline-offset-2"
            onClick={() => setWhatsappSkipOpen(true)}
          >
            דילוג
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={TEMP_DEAL_SETUP_ASSETS.waPhone}
            alt=""
            width={265}
            height={541}
            className="pointer-events-none absolute left-1/2 top-[462px] z-[1] h-[541px] w-[265px] max-w-none -translate-x-1/2 object-cover object-top"
            draggable={false}
          />
        </section>
      )}

      <OvertimeHourSheet
        open={overtimeInfoOpen}
        onClose={() => setOvertimeInfoOpen(false)}
        childName={CHILD}
      />
      {previewPresent ? (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="תצוגת דיל מלאה"
        >
          <button
            type="button"
            aria-label="סגירה"
            className={`deal-preview-backdrop absolute inset-0 cursor-default bg-black/70 ${
              previewPhase === 'exit' ? 'is-exit' : 'is-enter'
            }`}
            onClick={() => setPreviewFullOpen(false)}
            onAnimationEnd={(event) => {
              if (event.target !== event.currentTarget) return;
              if (previewPhase === 'exit' && !previewFullOpen) {
                setPreviewPresent(false);
              }
            }}
          />
          <div
            className={`deal-preview-card relative z-[1] max-h-full overflow-y-auto rounded-[35px] bg-white p-4 ${
              previewPhase === 'exit' ? 'is-exit' : 'is-enter'
            }`}
          >
            <TempDealBadgeCard
              childName={CHILD}
              weeklyBudget={weeklyBudget}
              targetHours={targetHours}
              hourlyRate={hourlyRate}
              jarSrc={TEMP_DEAL_SETUP_ASSETS.dealJar}
              doriSrc={TEMP_DEAL_SETUP_ASSETS.dealDori}
              timerSrc={TEMP_DEAL_SETUP_ASSETS.dealTimer}
            />
          </div>
        </div>
      ) : null}
          </>
  );
  return (
    <FunnelStepRoot
      fillViewport
      className="h-full bg-[#05161A]"
      aria-label="הגדרת דיל שבועי"
    >
    <div
      className="temp-deal-setup-review relative flex h-full min-h-0 w-full flex-col bg-[#05161A] text-white"
      dir="rtl"
      lang="he"
    >

        <div className="relative grid h-full min-h-0 w-full flex-1 grid-cols-1 grid-rows-1 overflow-hidden">
          {exitStep !== null ? (
            <div
              key={`out-${exitStep}`}
              className={`col-start-1 row-start-1 flex h-full min-h-0 flex-col overflow-hidden ${exitMotionClass}`}
              aria-hidden
              style={{ pointerEvents: 'none' }}
            >
              {renderStep(exitStep)}
            </div>
          ) : null}
          <div
            key={step}
            className={`col-start-1 row-start-1 flex h-full min-h-0 flex-col overflow-hidden ${motionClass}`}
          >
            {renderStep(step)}
          </div>
        </div>
      <TempJoystieCalculatorDrawer
        open={calculatorOpen}
        sheetOpen={calculatorOpen && !calcSheetCovered}
        scrimClosable={!calcSheetCovered}
        onClose={() => {
          setCalculatorOpen(false);
          setCalcSheetCovered(false);
          setCalcOpenBaseline(null);
        }}
        targetHours={targetHours}
        weeklyBudget={weeklyBudget}
        hourlyRate={hourlyRate}
        averageHours={exampleHours}
        openBaseline={calcOpenBaseline}
        onEditAverageHours={() => {
          openNestedEditor(() => {
            setHoursEditMode('average');
            setHoursEditOpen(true);
          });
        }}
        onEditTargetHours={() => {
          openNestedEditor(() => {
            setHoursEditMode('target');
            setHoursEditOpen(true);
          });
        }}
        onEditWeeklyBudget={() => {
          openNestedEditor(() => setBudgetEditOpen(true));
        }}
        onEditHourlyRate={() => {
          openNestedEditor(() => setRateEditOpen(true));
        }}
        onReset={(snapshot) => {
          setTargetHours(snapshot.targetHours);
          setWeeklyBudget(snapshot.weeklyBudget);
          setHourlyRate(snapshot.hourlyRate);
          setExampleHours(snapshot.averageHours);
        }}
      />
      <TempHoursEditDrawer
        open={hoursEditOpen}
        suppressScrim={calculatorOpen}
        title={
          hoursEditMode === 'target'
            ? 'יעד זמן מסך'
            : 'ממוצע זמן מסך יומי בפועל'
        }
        value={hoursEditMode === 'target' ? targetHours : exampleHours}
        min={hoursEditMode === 'target' ? targetHoursMin : 0.5}
        max={hoursEditMode === 'target' ? targetHoursMax : 8}
        onClose={() => {
          setHoursEditOpen(false);
          if (calculatorOpen) uncoverCalcSheet();
        }}
        onConfirm={(next) => {
          const wasOpen = calculatorOpen;
          const baseline = currentCalcSnapshot();
          if (hoursEditMode === 'target') setTargetHours(next);
          else setExampleHours(next);
          setHoursEditOpen(false);
          if (wasOpen) {
            uncoverCalcSheet();
            return;
          }
          openCalculator(baseline);
        }}
      />
      <TempBudgetEditDrawer
        open={budgetEditOpen}
        suppressScrim={calculatorOpen}
        value={weeklyBudget}
        min={V03_CHALLENGE_BUDGET.min}
        max={V03_CHALLENGE_BUDGET.max}
        step={V03_CHALLENGE_BUDGET.step}
        onClose={() => {
          setBudgetEditOpen(false);
          if (calculatorOpen) uncoverCalcSheet();
        }}
        onConfirm={(next) => {
          const wasOpen = calculatorOpen;
          const baseline = currentCalcSnapshot();
          setWeeklyBudget(next);
          setBudgetEditOpen(false);
          if (wasOpen) {
            uncoverCalcSheet();
            return;
          }
          openCalculator(baseline);
        }}
      />
      <TempHourlyRateEditDrawer
        open={rateEditOpen}
        suppressScrim={calculatorOpen}
        value={hourlyRate}
        min={V03_CHALLENGE_HOURLY_RATE.min}
        max={V03_CHALLENGE_HOURLY_RATE.max}
        step={V03_CHALLENGE_HOURLY_RATE.step}
        decimals={1}
        onClose={() => {
          setRateEditOpen(false);
          if (calculatorOpen) uncoverCalcSheet();
        }}
        onConfirm={(next) => {
          const wasOpen = calculatorOpen;
          const baseline = currentCalcSnapshot();
          setHourlyRate(next);
          setRateEditOpen(false);
          if (wasOpen) {
            uncoverCalcSheet();
            return;
          }
          openCalculator(baseline);
        }}
      />
      <TempWhatsAppSkipDrawer
        open={whatsappSkipOpen}
        doriSrc={TEMP_DEAL_SETUP_ASSETS.waSkipDori}
        onBack={() => setWhatsappSkipOpen(false)}
        onConfirmSkip={leaveToDashboard}
      />
    </div>
    </FunnelStepRoot>
  );
}
