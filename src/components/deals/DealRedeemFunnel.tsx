'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useRedeemSnakeSession } from '@/hooks/useRedeemSnakeSession';
import {
  CHILD_DEAL_REDEEM_AMOUNT,
  CHILD_DEAL_REDEEM_ASSETS,
  CHILD_DEAL_REDEEM_SAVED_HOURS,
} from '@/constants/child-deal-redeem';
import { formatGoalAmount } from '@/lib/challenge/v03ChallengeFirestore';
import { formatNumber } from '@/utils/formatting';
import { markParentCashApproved, resetRedeemLobby } from '@/lib/game/snake/room';
import { OnboardingMintGlow } from '@/components/onboarding/OnboardingMintGlow';
import { OnboardingWaitingScreenShell } from '@/components/onboarding/OnboardingWaitingScreenShell';
import { OnboardingWaitingCenterContent } from '@/components/onboarding/signup/OnboardingWaitingCenterContent';
import { BallGameCountdownOverlay } from '@/components/onboarding/game/BallGameCountdownOverlay';
import { BallGameFailureOverlay } from '@/components/onboarding/game/BallGameFailureOverlay';
import {
  BALL_GAME_SLIDER_CTA_CLASS,
  BallGameSliderCard,
} from '@/components/onboarding/game/BallGameSliderCard';
import { DealBadgeCard } from '@/components/deals/DealBadgeCard';
import { DealBadgeFullscreen } from '@/components/deals/DealBadgeFullscreen';
import {
  SnakeGameCourt,
  SnakeGameDPad,
} from '@/components/game/snake/SnakeGameCourt';
import {
  BudgetEditDrawer,
  HourlyRateEditDrawer,
  HoursEditDrawer,
} from '@/components/deals/DealValueEditDrawers';
import { JoystieCalculatorDrawer } from '@/components/deals/JoystieCalculatorDrawer';
import { type CalculatorSnapshot } from '@/lib/challenge/joystieCalculator';
import {
  FunnelStepBackground,
  FunnelStepFooter,
  FunnelStepForeground,
  FunnelStepMain,
  FunnelStepRoot,
  FunnelStepSection,
} from '@/components/ui/funnel-layout';
import { DEAL_REDEEM_ASSETS, DEAL_REDEEM_STEPS, type DealRedeemStepId } from '@/constants/deal-redeem';
import { getFunnelStackedFooterShellHeightPx } from '@/constants/funnel-vertical-layout';
import {
  V03_CHALLENGE_BUDGET,
  V03_CHALLENGE_HOURLY_RATE,
} from '@/constants/v03-challenge';
const WAIT_HOLD_MS = 3200;
const CELEBRATE_HOLD_MS = 2800;
/** Invite backdrop score. The live match starts at 0. */
const GAME_SCORE_START = 0;
const PROGRESS_RING_PX = 297.778;
const DEAL_MOCKUP_PX = 412;
const CTA_ARM_MS = 350;

function stepIndex(id: DealRedeemStepId) {
  return DEAL_REDEEM_STEPS.findIndex((s) => s.id === id);
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function motionMs(full: number, reduced = 150) {
  return prefersReducedMotion() ? reduced : full;
}

/** Figma Ellipse 386 (top) + 385 (bottom-left) — same SoftGlow as child redeem. */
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

function RedeemWaiting({
  headline,
  onContinue,
  locked,
  note,
}: {
  headline: string;
  onContinue?: () => void;
  /** Real partner wait — the screen does not skip on tap. */
  locked?: boolean;
  note?: ReactNode;
}) {
  return (
    <div className="relative h-full min-h-0 flex-1">
      <OnboardingWaitingScreenShell
        staticLayout
        fillClassName="bg-[#092125]"
        cover="funnel"
      >
        {locked ? null : (
          <button
            type="button"
            className="absolute inset-0 z-[11]"
            aria-label={headline}
            onClick={onContinue}
          />
        )}
        <OnboardingWaitingCenterContent headline={headline} ariaLabel={headline} />
        {note ? (
          <div className="absolute inset-x-6 bottom-8 z-[12] flex justify-center">{note}</div>
        ) : null}
      </OnboardingWaitingScreenShell>
    </div>
  );
}

function SavingsRing({
  childName,
  goalAmount,
  savedShekels,
}: {
  childName: string;
  goalAmount: number | null;
  savedShekels: number;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [s, setS] = useState(1);

  useLayoutEffect(() => {
    const el = hostRef.current;
    if (!el) return undefined;
    const measure = () => {
      const available = el.clientHeight;
      setS(available > 0 ? Math.min(1, available / PROGRESS_RING_PX) : 1);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={hostRef}
      className="flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden"
    >
      <div
        className="relative shrink-0"
        style={
          {
            width: PROGRESS_RING_PX,
            height: PROGRESS_RING_PX,
            ['--s' as string]: s,
            zoom: 'var(--s)',
          } as CSSProperties
        }
      >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={DEAL_REDEEM_ASSETS.progressRing}
        alt=""
        width={PROGRESS_RING_PX}
        height={PROGRESS_RING_PX}
        className="h-full w-full object-contain"
        draggable={false}
      />
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-[clamp(8px,1.5dvh,14px)] text-center">
        <p className="font-simpler text-[clamp(14px,2.6dvh,20px)] font-normal leading-[1.2] tracking-[-0.4px] text-[#00FFB3]">
          {`${childName} חסך עד עכשיו`}
        </p>
        <div className="flex flex-col items-center">
          <p className="font-simpler font-extrabold leading-[1.1] tracking-[-1px] text-white">
            <span className="text-[clamp(16px,3dvh,24px)] font-normal leading-[1.2] tracking-[-0.72px]">₪</span>
            <span className="text-[clamp(32px,7dvh,50px)]">{formatNumber(savedShekels, 1)}</span>
          </p>
          <p className="font-simpler text-[clamp(14px,2.6dvh,20px)] font-normal leading-[1.28] tracking-[-0.4px] text-[#97ABB1]">
            {`מתוך ₪${formatGoalAmount(goalAmount ?? 200)}`}
          </p>
        </div>
      </div>
      </div>
    </div>
  );
}

/** Mini snake preview for invite card (Figma 76703). */
function SnakePreview() {
  return (
    <div className="relative h-[165px] w-[165px] shrink-0 overflow-hidden rounded-[15px] bg-[#0C2B30]" dir="ltr">
      <div className="absolute left-8 top-[35.5px] h-[95px] w-[111px]">
        {(
          [
            [4, 10],
            [18, 10],
            [32, 10],
            [45, 10],
            [59, 10],
            [72, 10],
            [4, 24],
            [4, 38],
            [18, 38],
            [32, 38],
            [45, 38],
            [44, 52],
            [44, 66],
            [30, 66],
            [16, 66],
          ] as const
        ).map(([l, t]) => (
          <div
            key={`${l}-${t}`}
            className="absolute rounded-[3.2px] bg-[#00FFB3]"
            style={{ left: l, top: t, width: 11.17, height: 11.17 }}
          />
        ))}
        <div
          className="absolute rounded-[3.2px] bg-[#9F29FF]"
          style={{ left: 104, top: 10, width: 11.17, height: 11.17 }}
        />
      </div>
    </div>
  );
}

/**
 * Temp deal-redeem funnel for UX review.
 * Parent close-deal. Route: `/deal-redeem`. Figma 76702→76730, then 76729→76694→76693→76695→76696→76697.
 * `?cash=1` skips the PlayStation savings screen. «לעריכת הדיל» opens מחשבון ג׳ויסטי.
 */
export function DealRedeemFunnel({
  startAtGame = false,
  startAtInvite = false,
  skipGame = false,
  preview = false,
  cashPath = false,
  onApprove,
  onDismiss,
  parentId = null,
  childName = '',
  savingsGoal = '',
  savingsGoalAmount = null,
  weekPocket = 0,
  weekHours = 0,
}: {
  startAtGame?: boolean;
  /** Preview close: invite, then wait, then the snake. */
  startAtInvite?: boolean;
  /** `skipGame=1`: יאללה, אני מוכן opens the screens after the game. */
  skipGame?: boolean;
  /** Admin review. No Firestore settlement and no game-room writes. */
  preview?: boolean;
  /** Preview only: `?cash=1` opens the cash tail instead of savings. */
  cashPath?: boolean;
  onApprove?: () => void | Promise<void>;
  /** Leave the running-deal screen back to the dashboard that opened it. */
  onDismiss?: () => void;
  /** Signed-in parent. The snake room is this uid in Realtime Database. */
  parentId?: string | null;
  /** The child on this deal. The game must not invent a different name. */
  childName?: string;
  /** First savings goal saved in /ops. Empty means no goal yet. */
  savingsGoal?: string;
  /** Evaluated cost of the first goal saved in /ops. */
  savingsGoalAmount?: number | null;
  /** Pocket ops saved for this week. Preview ignores this and uses the mock. */
  weekPocket?: number;
  /** Screen hours ops entered for this week. Preview ignores this and uses the mock. */
  weekHours?: number;
}) {
  const CHILD = childName.trim() || 'הילד';
  const weekSavedShekels = preview ? CHILD_DEAL_REDEEM_AMOUNT : weekPocket;
  const weekSavedHours = preview ? CHILD_DEAL_REDEEM_SAVED_HOURS : weekHours;
  const storedGoal = savingsGoal.trim();
  const savingsHeadline = storedGoal
    ? `${CHILD} בחר לחסוך את דמי הכיס לטובת ${storedGoal}!`
    : `${CHILD} בחר לחסוך את דמי הכיס!`;
  const [step, setStep] = useState(() =>
    startAtGame ? stepIndex('game') : startAtInvite ? stepIndex('snake-invite') : 0
  );
  const [exitStep, setExitStep] = useState<number | null>(null);
  const [navKind, setNavKind] = useState<'enter' | 'dissolve' | 'back'>('enter');
  const [ctaLive, setCtaLive] = useState(false);
  const stepRef = useRef(0);
  const editRef = useRef<HTMLButtonElement>(null);
  const [dealScale, setDealScale] = useState(1);
  const [isCashPath, setIsCashPath] = useState(cashPath);
  const [targetHours, setTargetHours] = useState(1.5);
  const [weeklyBudget, setWeeklyBudget] = useState<number>(40);
  const [hourlyRate, setHourlyRate] = useState(3);
  const [exampleHours, setExampleHours] = useState(2.5);
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [badgeFullOpen, setBadgeFullOpen] = useState(false);
  const [calcSheetCovered, setCalcSheetCovered] = useState(false);
  const [calcOpenBaseline, setCalcOpenBaseline] = useState<CalculatorSnapshot | null>(null);
  const [hoursEditOpen, setHoursEditOpen] = useState(false);
  const [hoursEditMode, setHoursEditMode] = useState<'average' | 'target'>('average');
  const [budgetEditOpen, setBudgetEditOpen] = useState(false);
  const [rateEditOpen, setRateEditOpen] = useState(false);
  const [approveBusy, setApproveBusy] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);

  const id = DEAL_REDEEM_STEPS[step]?.id;
  stepRef.current = step;
  const roomId = preview ? null : parentId;
  const snake = useRedeemSnakeSession('parent', id === 'wait-ready' || id === 'game', roomId);

  const lobbyResetFor = useRef<string | null>(null);
  useEffect(() => {
    if (!roomId || lobbyResetFor.current === roomId) return;
    lobbyResetFor.current = roomId;
    void resetRedeemLobby(roomId).catch(() => {});
  }, [roomId]);
  const liveMatch = snake.room?.match ?? null;
  const liveTurn = liveMatch?.turn ?? 'child';
  const countingDown = snake.room?.status === 'countdown';
  /** Arrows and the "your turn" line share this. It is null while the pad is dark. */
  const controlTurn =
    !countingDown && liveMatch?.phase === 'playing' ? liveTurn : null;
  const waitingTurn: 'parent' | 'child' =
    liveMatch?.phase === 'crashed' ? (liveTurn === 'parent' ? 'child' : 'parent') : liveTurn;
  const turnLine =
    controlTurn === 'parent'
      ? (snake.error ?? 'אבא, תורך!')
      : controlTurn === 'child'
        ? `תורו של ${CHILD}…`
        : `תורו של ${waitingTurn === 'parent' ? 'אבא' : CHILD}…`;

  useEffect(() => {
    try {
      setIsCashPath(new URLSearchParams(window.location.search).get('cash') === '1');
    } catch {
      setIsCashPath(false);
    }
  }, []);

  const currentCalcSnapshot = (): CalculatorSnapshot => ({
    targetHours,
    weeklyBudget,
    hourlyRate,
    averageHours: exampleHours,
  });

  const openCalculator = (baseline?: CalculatorSnapshot) => {
    setCalcOpenBaseline(baseline ?? currentCalcSnapshot());
    setCalcSheetCovered(false);
    setCalculatorOpen(true);
  };

  const coverCalcForNested = () => {
    setCalcSheetCovered(true);
  };

  const uncoverCalcAfterNested = () => {
    window.setTimeout(() => setCalcSheetCovered(false), motionMs(200));
  };

  const goTo = (next: number, kind: 'enter' | 'dissolve' | 'back' = 'enter') => {
    const clamped = Math.max(0, Math.min(DEAL_REDEEM_STEPS.length - 1, next));
    const current = stepRef.current;
    setNavKind(kind);
    setCalculatorOpen(false);
    setCalcSheetCovered(false);
    if (current === clamped) return;
    setExitStep(current);
    setStep(clamped);
  };

  const goId = (stepId: DealRedeemStepId, kind: 'enter' | 'dissolve' | 'back' = 'enter') => {
    const i = stepIndex(stepId);
    if (i >= 0) goTo(i, kind);
  };

  const afterPayoutWait = () => {
    const choice = snake.room?.childPayout;
    if (choice === 'cash') {
      setIsCashPath(true);
      goId('cash-confirm', 'dissolve');
      return;
    }
    if (choice === 'save') {
      setIsCashPath(false);
      goId('savings', 'dissolve');
      return;
    }
    goId(isCashPath ? 'cash-confirm' : 'savings', 'dissolve');
  };

  const approveAndRelease = (releaseChild: boolean) => {
    if (approveBusy) return;
    setApproveBusy(true);
    setApproveError(null);
    void Promise.resolve(onApprove?.())
      .then(() => (releaseChild && roomId ? markParentCashApproved(roomId) : undefined))
      .then(() => {
        goId('deal-running', 'enter');
      })
      .catch(() => {
        setApproveError('לא הצלחנו לסגור את השבוע. נסו שוב.');
      })
      .finally(() => {
        setApproveBusy(false);
      });
  };

  const afterSavings = () => {
    approveAndRelease(false);
  };

  const afterCashConfirm = () => {
    approveAndRelease(true);
  };

  const enterGame = () => {
    goId('game', 'dissolve');
  };

  /** Auto-advance waiting / celebrate holds. The snake wait stays until the child joins. */
  useEffect(() => {
    const autoIds: DealRedeemStepId[] = ['celebrate-goal', 'celebrate-hours'];
    if (!id || !autoIds.includes(id)) return undefined;

    const hold =
      id === 'celebrate-goal'
        ? motionMs(700, 150)
        : id.startsWith('celebrate')
          ? motionMs(CELEBRATE_HOLD_MS, 700)
          : motionMs(WAIT_HOLD_MS, 700);

    const t = window.setTimeout(() => {
      if (id === 'celebrate-goal') {
        goId('celebrate-hours', 'enter');
        return;
      }
      if (id === 'celebrate-hours') {
        goId('deal-running', 'enter');
      }
    }, hold);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, id, isCashPath]);

  useEffect(() => {
    if (id !== 'wait-enter') return;
    if (!snake.room?.childArrived) return;
    goId('snake-invite', 'dissolve');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, snake.room?.childArrived]);

  useEffect(() => {
    if (id !== 'wait-ready') return;
    if (snake.room?.status !== 'playing' && snake.room?.status !== 'countdown') return;
    enterGame();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, snake.room?.status]);

  useEffect(() => {
    if (id !== 'wait-discover') return;
    if (!snake.room?.childJarSeen) return;
    goId('wait-payout', 'dissolve');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, snake.room?.childJarSeen]);

  useEffect(() => {
    if (id !== 'wait-payout') return;
    if (snake.room?.childPayout !== 'cash' && snake.room?.childPayout !== 'save') return;
    afterPayoutWait();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, snake.room?.childPayout]);

  const seenChildPayout = useRef(snake.room?.childPayout ?? null);
  useEffect(() => {
    const next = snake.room?.childPayout ?? null;
    const prev = seenChildPayout.current;
    seenChildPayout.current = next;
    if (prev !== 'save' || next != null) return;
    if (id === 'savings') goId('wait-payout', 'back');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, snake.room?.childPayout]);

  useEffect(() => {
    if (id !== 'game' || snake.room?.status !== 'won') return undefined;
    const t = window.setTimeout(() => goId('wait-discover', 'dissolve'), 350);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, snake.room?.status]);

  useEffect(() => {
    if (exitStep === null) return undefined;
    const t = window.setTimeout(() => setExitStep(null), motionMs(180, 150));
    return () => window.clearTimeout(t);
  }, [exitStep, step]);

  useEffect(() => {
    setCtaLive(false);
    const t = window.setTimeout(() => setCtaLive(true), motionMs(CTA_ARM_MS, 150));
    return () => window.clearTimeout(t);
  }, [step]);

  useLayoutEffect(() => {
    if (id !== 'deal-running') return undefined;
    const edit = editRef.current;
    if (!edit) return undefined;
    const measure = () => {
      const section = edit.closest('section');
      const blur = section?.querySelector<HTMLElement>('[class*="z-[44]"]');
      if (!blur) {
        setDealScale(1);
        return;
      }
      const editRect = edit.getBoundingClientRect();
      const blurRect = blur.getBoundingClientRect();
      const cssScale = editRect.height > 0 ? edit.offsetHeight / editRect.height : 1;
      const card = edit.parentElement;
      const cs = card ? getComputedStyle(card) : null;
      const gap = cs ? parseFloat(cs.rowGap || cs.gap || '0') || 0 : 0;
      const pad = cs ? parseFloat(cs.paddingBottom) || 0 : 0;
      const available = (blurRect.top - editRect.bottom) * cssScale - gap - pad;
      if (!(available > 0)) return;
      setDealScale(Math.min(1, available / DEAL_MOCKUP_PX));
    };
    measure();
    const ro = new ResizeObserver(measure);
    const section = edit.closest('section');
    if (section) ro.observe(section);
    ro.observe(edit);
    return () => ro.disconnect();
  }, [id, step]);

  /** Forward, back, and dissolve share bottom-up enter + fade exit. */
  const motionClass = 'm-screen-enter';
  const exitMotionClass = 'm-screen-exit';
  const footerReservePx = getFunnelStackedFooterShellHeightPx();

  const renderScreen = (screenId: DealRedeemStepId) => (
    <>
        {screenId === 'wait-enter' && (
          <RedeemWaiting
            locked={!preview}
            onContinue={preview ? () => goId('snake-invite', 'enter') : undefined}
            headline={`מחכים ש${CHILD} יכנס`}
          />
        )}

        {/* Snake invite — Figma 15282:76703 */}
        {screenId === 'snake-invite' && (
          <section className={`relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#092125]`}>
            <OnboardingMintGlow />
            <div className="pointer-events-none absolute inset-x-0 top-[clamp(24px,5dvh,42px)] bottom-[220px] z-0 flex justify-center px-4">
              <SnakeGameCourt score={GAME_SCORE_START} gameTurn="parent" dimmed />
            </div>
            <div className="absolute inset-0 z-[2] flex flex-col items-center justify-center bg-black/20 backdrop-blur-[15px]">
              <BallGameSliderCard
                footer={
                  <button
                    type="button"
                    className={BALL_GAME_SLIDER_CTA_CLASS}
                    onClick={() =>
                      goId(skipGame ? 'wait-discover' : 'wait-ready', 'enter')
                    }
                  >
                    יאללה, אני מוכן!
                  </button>
                }
              >
                <SnakePreview />
                <div className="flex w-full flex-col items-center gap-[15px]">
                  <p className="text-center font-rubik text-[16px] font-normal leading-[1.28] tracking-[-0.32px] text-white">
                    משחק לחיזוק שיתוף הפעולה
                  </p>
                  <h2 className="w-full px-[15px] text-center font-rubik text-[30px] font-extrabold leading-[1.1] tracking-[-0.9px] text-white">
                    {`מוכן למשחק סנייק עם ${CHILD}?`}
                  </h2>
                </div>
              </BallGameSliderCard>
            </div>
          </section>
        )}

        {screenId === 'wait-ready' && (
          <RedeemWaiting
            locked={!preview}
            onContinue={preview ? () => goId('game', 'enter') : undefined}
            headline={snake.error ?? `מחכים ש${CHILD} יאשר שהוא מוכן`}
          />
        )}

        {screenId === 'game' && (
          <section
            className={`relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#092125]`}
          >
            <SoftGlow />
            <div className="relative z-[1] flex min-h-0 w-full flex-1 flex-col px-4 pt-[clamp(16px,4dvh,42px)]">
              <SnakeGameCourt
                score={liveMatch?.score ?? 0}
                gameTurn={liveTurn}
                match={liveMatch}
                viewer="parent"
                stepAt={snake.room?.stepAt ?? null}
              />
            </div>
            <div className="relative z-[2] flex shrink-0 flex-col items-center justify-center gap-5 rounded-t-[32px] bg-[#092125]/55 px-6 pb-[clamp(16px,3dvh,30px)] pt-[clamp(16px,3dvh,30px)] backdrop-blur-[25px]">
              <div className="relative w-full">
                <p className="w-full text-center font-rubik text-[clamp(24px,4.2dvh,30px)] font-extrabold leading-[1.1] tracking-[-0.9px] text-white">
                  {turnLine}
                </p>
              </div>
              <SnakeGameDPad dimmed={controlTurn !== 'parent'} onDir={snake.sendDir} />
              {preview ? (
                <button
                  type="button"
                  className="font-simpler text-[16px] text-white/80"
                  onClick={() => goId('wait-discover', 'enter')}
                >
                  המשך
                </button>
              ) : null}
            </div>
            {countingDown && snake.room?.countdownAt ? (
              <BallGameCountdownOverlay countdownAt={snake.room.countdownAt} blur />
            ) : null}
            {snake.room?.status === 'crashed' &&
            (liveMatch?.crash === 'wall' || liveMatch?.crash === 'other' || liveMatch?.crash === 'self') ? (
              <BallGameFailureOverlay
                onRetry={snake.requestRestart}
                blur
                kicker="לא הצלחתם הפעם"
                lines={['לא נורא,', 'ממשיכים', 'לתור הבא :)']}
                actionLabel={`עכשיו תורו של ${(liveMatch?.crashedRole ?? liveTurn) === 'child' ? 'אבא' : CHILD}`}
              />
            ) : null}
          </section>
        )}

        {screenId === 'wait-discover' && (
          <RedeemWaiting
            locked={!preview}
            onContinue={preview ? () => goId('wait-payout', 'enter') : undefined}
            headline={`מחכים ש${CHILD} יגלה כמה דמי כיס חסך`}
          />
        )}

        {screenId === 'wait-payout' && (
          <RedeemWaiting
            locked={!preview}
            onContinue={
              preview
                ? () => goId(cashPath ? 'cash-confirm' : 'savings', 'enter')
                : undefined
            }
            headline={`מחכים ש${CHILD} יבחר איך הוא רוצה לקבל דמי הכיס`}
          />
        )}

        {screenId === 'savings' && (
          <section className={`relative flex h-full min-h-0 flex-1 flex-col overflow-hidden`}>
            <FunnelStepBackground>
              <OnboardingMintGlow />
            </FunnelStepBackground>
            <FunnelStepForeground
              fitViewport
              distribution="between"
              padTopPx={44}
              padBottomPx={0}
            >
              <FunnelStepSection>
                <div className="flex w-full flex-col items-center gap-[clamp(8px,1.5dvh,11px)] text-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={CHILD_DEAL_REDEEM_ASSETS.doriSavings}
                    alt=""
                    width={174}
                    height={174}
                    className="h-[clamp(110px,22dvh,174px)] w-[clamp(110px,22dvh,174px)] object-contain"
                    draggable={false}
                  />
                  <h1 className="w-full font-simpler text-[clamp(22px,4dvh,30px)] font-extrabold leading-[1.1] tracking-[-0.9px] text-white [text-shadow:0_0_20px_rgba(255,255,255,0.5)]">
                    {savingsHeadline}
                  </h1>
                </div>
              </FunnelStepSection>
              <FunnelStepMain className="items-center justify-center overflow-hidden">
                <SavingsRing childName={CHILD} goalAmount={savingsGoalAmount} savedShekels={weekSavedShekels} />
              </FunnelStepMain>
              <FunnelStepFooter
                variant="secondary"
                onClick={afterSavings}
                disabled={approveBusy}
                errorMessage={approveError ?? undefined}
              >
                המשך
              </FunnelStepFooter>
            </FunnelStepForeground>
          </section>
        )}

        {/* Cash confirm — Figma 15282:76693. CTA sits with the copy, not on the bottom edge. */}
        {screenId === 'cash-confirm' && (
          <section
            className={`relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#092125]`}
          >
            <FunnelStepBackground>
              <OnboardingMintGlow />
            </FunnelStepBackground>
            <FunnelStepForeground
              fitViewport
              distribution="start"
              padTopPx={44}
              padBottomPx={0}
            >
              <FunnelStepSection>
                <div className="flex w-full flex-col items-center gap-5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={DEAL_REDEEM_ASSETS.cashWallet}
                    alt=""
                    width={147}
                    height={147}
                    className="h-[147px] w-[147px] object-contain"
                    draggable={false}
                  />
                  <h1 className="w-full text-center font-rubik text-[30px] font-extrabold leading-[1.1] tracking-[-0.9px] text-white [text-shadow:0_0_20px_rgba(255,255,255,0.5)]">
                    {`${CHILD} מבקש לקבל את דמי הכיס במזומן!`}
                  </h1>
                  <div className="flex w-full items-center justify-center gap-5">
                    <div className="h-px min-w-0 flex-1 bg-white/30" />
                    <p className="shrink-0 whitespace-nowrap font-rubik font-extrabold leading-[1.28] text-white">
                      <span className="text-[21px] font-normal tracking-[-1.23px]">₪</span>
                      <span className="text-[40px] tracking-[-2.4px]">
                        {formatNumber(weekSavedShekels, 1)}
                      </span>
                    </p>
                    <div className="h-px min-w-0 flex-1 bg-white/30" />
                  </div>
                  {approveError ? (
                    <p className="w-full text-center font-simpler text-sm text-red-300">{approveError}</p>
                  ) : null}
                  <button
                    type="button"
                    disabled={approveBusy}
                    className="inline-flex h-[55px] w-full items-center justify-center rounded-[22px] bg-white px-[15px] py-2 font-rubik text-[18px] font-bold leading-[1.2] tracking-[-0.36px] text-[#092125] shadow-[2px_2px_20px_rgba(109,109,109,0.15)] disabled:opacity-50"
                    onClick={afterCashConfirm}
                  >
                    אני מאשר
                  </button>
                </div>
              </FunnelStepSection>
            </FunnelStepForeground>
          </section>
        )}

        {/* Glow beat — Figma 15282:76695. "יעד מעולה" is opacity 0 on this frame. */}
        {screenId === 'celebrate-goal' && (
          <section
            className={`relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#092125]`}
          >
            <FunnelStepBackground>
              <OnboardingMintGlow />
            </FunnelStepBackground>
            <button
              type="button"
              className="absolute inset-0 z-[11]"
              aria-label="המשך"
              onClick={() => goId('celebrate-hours', 'enter')}
            />
          </section>
        )}

        {/* Hours saved — Figma 15282:76696 */}
        {screenId === 'celebrate-hours' && (
          <section
            className={`relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#092125]`}
          >
            <FunnelStepBackground>
              <OnboardingMintGlow />
            </FunnelStepBackground>
            <button
              type="button"
              className="absolute inset-0 z-[11]"
              aria-label="המשך"
              onClick={() => goId('deal-running', 'enter')}
            />
            <div className="relative z-[1] flex min-h-0 flex-1 flex-col items-center justify-center px-v03-gutter">
              <div className="flex w-full max-w-[295px] flex-col items-center gap-8 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={DEAL_REDEEM_ASSETS.celebrateCheck}
                  alt=""
                  width={121}
                  height={121}
                  className="h-[121px] w-[121px]"
                  draggable={false}
                />
                <div className="flex w-full flex-col items-center gap-[15px]">
                  <h1 className="w-full font-rubik text-[36px] font-bold leading-[1.1] tracking-[-1.08px] text-white">
                    מדהים!
                  </h1>
                  <p className="w-full font-rubik text-[24px] font-normal leading-[1.2] tracking-[-0.72px] text-white">
                    {`${CHILD} חסך השבוע ${formatNumber(weekSavedHours, 1)} שעות זמן מסך, זה הישג אדיר!`}
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {screenId === 'deal-running' && (
          <section
            className={`relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-gradient-to-b from-white to-[#e1e1e1] text-[#05161A]`}
          >
            <FunnelStepForeground
              fitViewport
              distribution="start"
              padTopPx={20}
              padBottomPx={0}
            >
              <FunnelStepSection>
                <div className="relative flex w-full flex-col items-center gap-[clamp(12px,2.5dvh,20px)]">
                  <button
                    type="button"
                    aria-label="סגירה"
                    onClick={() =>
                      onDismiss
                        ? onDismiss()
                        : goId(isCashPath ? 'cash-confirm' : 'savings', 'back')
                    }
                    className="absolute left-0 top-0 z-10 flex items-center rounded-full bg-[rgba(206,206,206,0.3)] p-1.5 backdrop-blur-[10px] after:absolute after:-inset-[4px] after:content-['']"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={DEAL_REDEEM_ASSETS.close}
                      alt=""
                      width={24}
                      height={24}
                      draggable={false}
                    />
                  </button>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={DEAL_REDEEM_ASSETS.check}
                    alt=""
                    width={49}
                    height={49}
                    className="h-[49px] w-[49px]"
                    draggable={false}
                  />
                  <div className="flex w-full flex-col items-center gap-1 text-center">
                    <p className="w-full font-simpler text-[clamp(16px,2.6dvh,20px)] font-normal leading-[1.2] tracking-[-0.4px] text-[#05161A]">
                      מוכנים להמשך המסע?
                    </p>
                    <h1 className="w-full font-simpler text-[clamp(22px,4dvh,30px)] font-extrabold leading-[1.1] tracking-[-0.9px] text-[#05161A]">
                      הנה הדיל שכבר רץ השבוע!
                    </h1>
                  </div>
                </div>
              </FunnelStepSection>
              <FunnelStepMain
                scroll
                className="items-center"
                footerOverlayReservePx={footerReservePx}
              >
                <div className="flex w-fit max-w-full flex-col items-center gap-[15px] rounded-[35px] bg-white px-5 py-[15px]">
                  <button
                    ref={screenId === 'deal-running' && id === 'deal-running' ? editRef : undefined}
                    type="button"
                    dir="ltr"
                    className="relative inline-flex items-center gap-1.5 after:absolute after:-inset-[10px] after:content-['']"
                    onClick={() => openCalculator()}
                  >
                    <span className="font-simpler text-[20px] font-bold leading-[1.2] tracking-[-0.4px] text-[#05161A] underline underline-offset-2">
                      לעריכת הדיל
                    </span>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={DEAL_REDEEM_ASSETS.edit}
                      alt=""
                      width={20}
                      height={20}
                      draggable={false}
                    />
                  </button>
                  <div
                    className="shrink-0"
                    style={
                      {
                        ['--s' as string]: screenId === id ? dealScale : 1,
                        zoom: 'var(--s)',
                      } as CSSProperties
                    }
                  >
                    <button
                      type="button"
                      onClick={() => setBadgeFullOpen(true)}
                      aria-label="לצפייה בתג הדיל במסך מלא"
                      className="block cursor-zoom-in"
                    >
                      <DealBadgeCard
                        childName={CHILD}
                        weeklyBudget={weeklyBudget}
                        targetHours={targetHours}
                        hourlyRate={hourlyRate}
                        jarSrc={DEAL_REDEEM_ASSETS.dealJar}
                        doriSrc={DEAL_REDEEM_ASSETS.dealDori}
                        timerSrc={DEAL_REDEEM_ASSETS.dealTimer}
                      />
                    </button>
                  </div>
                </div>
              </FunnelStepMain>
              <FunnelStepFooter variant="secondary" overlay blur ctaHref="/dashboard">
                מעבר לדף הבית
              </FunnelStepFooter>
            </FunnelStepForeground>
          </section>
        )}
    </>
  );

  const exitId = exitStep === null ? null : DEAL_REDEEM_STEPS[exitStep]?.id;

  return (
    <FunnelStepRoot fitViewport className="h-full bg-[#092125]" aria-label="סגירת דיל - הורה">
      <div
        className="deal-redeem-review relative flex h-full min-h-0 w-full flex-col bg-[#092125] text-white"
        dir="rtl"
        lang="he"
      >
        <div className="relative grid h-full min-h-0 w-full flex-1 grid-cols-1 grid-rows-1 overflow-hidden">
          {exitId ? (
            <div
              key={`out-${exitStep}`}
              className={`col-start-1 row-start-1 flex h-full min-h-0 flex-col overflow-hidden ${exitMotionClass}`}
              aria-hidden
              style={{ pointerEvents: 'none' }}
            >
              {renderScreen(exitId)}
            </div>
          ) : null}
          <div
            key={step}
            className={`col-start-1 row-start-1 flex h-full min-h-0 flex-col overflow-hidden ${motionClass} ${
              ctaLive ? '' : 'redeem-cta-locked'
            }`}
          >
            {id ? renderScreen(id) : null}
          </div>
        </div>

        <DealBadgeFullscreen open={badgeFullOpen} onClose={() => setBadgeFullOpen(false)}>
          <DealBadgeCard
            childName={CHILD}
            weeklyBudget={weeklyBudget}
            targetHours={targetHours}
            hourlyRate={hourlyRate}
            jarSrc={DEAL_REDEEM_ASSETS.dealJar}
            doriSrc={DEAL_REDEEM_ASSETS.dealDori}
            timerSrc={DEAL_REDEEM_ASSETS.dealTimer}
          />
        </DealBadgeFullscreen>

        <JoystieCalculatorDrawer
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
            coverCalcForNested();
            setHoursEditMode('average');
            setHoursEditOpen(true);
          }}
          onEditTargetHours={() => {
            coverCalcForNested();
            setHoursEditMode('target');
            setHoursEditOpen(true);
          }}
          onEditWeeklyBudget={() => {
            coverCalcForNested();
            setBudgetEditOpen(true);
          }}
          onEditHourlyRate={() => {
            coverCalcForNested();
            setRateEditOpen(true);
          }}
          onReset={(snapshot) => {
            setTargetHours(snapshot.targetHours);
            setWeeklyBudget(snapshot.weeklyBudget);
            setHourlyRate(snapshot.hourlyRate);
            setExampleHours(snapshot.averageHours);
          }}
        />
        <HoursEditDrawer
          open={hoursEditOpen}
          title={hoursEditMode === 'target' ? 'יעד מסך יומי' : 'ממוצע זמן מסך יומי בפועל'}
          value={hoursEditMode === 'target' ? targetHours : exampleHours}
          min={0.5}
          max={hoursEditMode === 'target' ? Math.max(exampleHours, 4) : 8}
          onClose={() => {
            setHoursEditOpen(false);
            if (calculatorOpen) uncoverCalcAfterNested();
          }}
          onConfirm={(next) => {
            const wasOpen = calculatorOpen;
            const baseline = currentCalcSnapshot();
            if (hoursEditMode === 'target') setTargetHours(next);
            else setExampleHours(next);
            setHoursEditOpen(false);
            if (wasOpen) {
              uncoverCalcAfterNested();
              return;
            }
            openCalculator(baseline);
          }}
        />
        <BudgetEditDrawer
          open={budgetEditOpen}
          value={weeklyBudget}
          min={V03_CHALLENGE_BUDGET.min}
          max={V03_CHALLENGE_BUDGET.max}
          step={V03_CHALLENGE_BUDGET.step}
          onClose={() => {
            setBudgetEditOpen(false);
            if (calculatorOpen) uncoverCalcAfterNested();
          }}
          onConfirm={(next) => {
            const wasOpen = calculatorOpen;
            const baseline = currentCalcSnapshot();
            setWeeklyBudget(next);
            setBudgetEditOpen(false);
            if (wasOpen) {
              uncoverCalcAfterNested();
              return;
            }
            openCalculator(baseline);
          }}
        />
        <HourlyRateEditDrawer
          open={rateEditOpen}
          value={hourlyRate}
          min={V03_CHALLENGE_HOURLY_RATE.min}
          max={V03_CHALLENGE_HOURLY_RATE.max}
          step={V03_CHALLENGE_HOURLY_RATE.step}
          decimals={1}
          onClose={() => {
            setRateEditOpen(false);
            if (calculatorOpen) uncoverCalcAfterNested();
          }}
          onConfirm={(next) => {
            const wasOpen = calculatorOpen;
            const baseline = currentCalcSnapshot();
            setHourlyRate(next);
            setRateEditOpen(false);
            if (wasOpen) {
              uncoverCalcAfterNested();
              return;
            }
            openCalculator(baseline);
          }}
        />
      </div>
    </FunnelStepRoot>
  );
}
