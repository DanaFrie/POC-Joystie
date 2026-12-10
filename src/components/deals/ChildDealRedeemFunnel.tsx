'use client';

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useRedeemSnakeSession } from '@/hooks/useRedeemSnakeSession';
import {
  clearChildPayout,
  markChildArrived,
  markChildJarSeen,
  markChildPayout,
} from '@/lib/game/snake/room';
import { FunnelRouteLoading } from '@/components/onboarding/FunnelRouteLoading';
import { BallGameCountdownOverlay } from '@/components/onboarding/game/BallGameCountdownOverlay';
import { BallGameFailureOverlay } from '@/components/onboarding/game/BallGameFailureOverlay';
import { ParentRoleCard } from '@/components/onboarding/parent-role/ParentRoleCard';
import {
  SnakeGameCourt,
  SnakeGameDPad,
} from '@/components/game/snake/SnakeGameCourt';
import { FunnelStepRoot } from '@/components/ui/funnel-layout';
import {
  assignChildDashboard,
  readChildDashboardTokenFromLocation,
} from '@/utils/url-encoding';
import {
  CHILD_DEAL_REDEEM_AMOUNT,
  CHILD_DEAL_REDEEM_ASSETS,
  CHILD_DEAL_REDEEM_GOAL_LABEL,
  CHILD_DEAL_REDEEM_PARENT_LABEL,
  CHILD_DEAL_REDEEM_SAVED_HOURS,
  CHILD_DEAL_REDEEM_SCREEN_HOURS,
  CHILD_DEAL_REDEEM_SCREEN_HOURS_ZERO,
  CHILD_DEAL_REDEEM_STEPS,
} from '@/constants/child-deal-redeem';
import { CHILD_ONBOARDING_ASSETS } from '@/constants/child-onboarding-assets';
import { DEAL_REDEEM_ASSETS } from '@/constants/deal-redeem';
import { formatGoalAmount, hebrewDealOrdinal } from '@/lib/challenge/v03ChallengeFirestore';
import {
  FUNNEL_CTA_HEIGHT_PX,
  V03_CTA_LABEL_CLASS,
} from '@/constants/funnel-vertical-layout';
import { formatNumber } from '@/utils/formatting';

/** Weekly screen hours as a daily clock, matching the jar card's "שעות ביום". */
function formatDailyScreenClock(weekHours: number): string {
  const dailyMinutes = Math.max(0, Math.round((weekHours / 7) * 60));
  const hours = Math.floor(dailyMinutes / 60);
  const minutes = dailyMinutes % 60;
  return `${hours}:${String(minutes).padStart(2, '0')}`;
}

const TOTAL = CHILD_DEAL_REDEEM_STEPS.length;
const CHILD_STEP_KEY = 'joystie-child-redeem-step';
const FINAL_STEP = CHILD_DEAL_REDEEM_STEPS.findIndex((s) => s.id === 'final');
const WIN_HOLD_MS = 2800;

const CTA_MINT =
  `${V03_CTA_LABEL_CLASS} inline-flex w-full max-w-v03-content items-center justify-center gap-2 overflow-hidden rounded-v03-button bg-v03-accent px-[15px] py-2 text-v03-green-900 shadow-v03-button transition hover:brightness-105`;
const CTA_WHITE =
  `${V03_CTA_LABEL_CLASS} inline-flex w-full max-w-v03-content items-center justify-center gap-2 overflow-hidden rounded-v03-button bg-white px-[15px] py-2 text-v03-turquoise-950 shadow-v03-button transition hover:brightness-95`;
const CTA_OUTLINE =
  `${V03_CTA_LABEL_CLASS} inline-flex w-full max-w-v03-content items-center justify-center gap-2 overflow-hidden rounded-v03-button border border-white bg-transparent px-[15px] py-2 text-white shadow-v03-button transition hover:bg-white/10`;
const CTA_DISABLED =
  `${V03_CTA_LABEL_CLASS} inline-flex w-full max-w-v03-content items-center justify-center gap-2 overflow-hidden rounded-v03-button bg-white/30 px-[15px] py-2 text-v03-green-900/50 shadow-v03-button`;

const ROADMAP = [
  { badge: 'שלב ראשון', title: 'משחק משותף במסך' },
  { badge: 'שלב שני', title: 'מגלים כמה דמי כיס חסכנו!' },
  { badge: 'שלב שלישי', title: 'מקבלים את הכסף!' },
] as const;

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Figma Ellipse 386 (top) + 385 (bottom-left) — turquoise #00FFB3 @ 0.9, blur 150. */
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

function BackChevron({
  onClick,
  dark,
  className = '',
}: {
  onClick: () => void;
  /** Light screens — dark chevron (Figma win 76714). */
  dark?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label="חזרה"
      onClick={onClick}
      className={`absolute right-6 top-[clamp(40px,7dvh,58px)] z-[2] -m-[10px] flex size-11 items-center justify-center ${className}`}
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M9 6l6 6-6 6"
          stroke={dark ? '#3E3E3E' : 'white'}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

function StageBadge({ children }: { children: string }) {
  return (
    <span className="inline-flex items-center justify-center rounded-full bg-white/20 px-2 py-1.5 font-rubik text-[12px] font-bold leading-[1.1] tracking-[-0.36px] text-white">
      {children}
    </span>
  );
}

function CtaBar({ children }: { children: ReactNode }) {
  return (
    <div className="relative z-[1] mx-auto flex w-full max-w-[375px] shrink-0 flex-col items-center gap-[clamp(10px,2dvh,15px)] px-v03-gutter pb-[clamp(16px,3dvh,32px)] pt-[clamp(12px,2dvh,20px)]">
      {children}
    </div>
  );
}

/**
 * Route: `/child/deal-redeem` — Figma 15282:76707 → 15282:76725.
 * Child joins the snake room of the signed-in parent.
 * Savings path skips ריבית (76721→76725). Goal slot shows the stored goal when one exists.
 */
export function ChildDealRedeemFunnel({
  startAtGame = false,
  startAtInvite = false,
  skipGame = false,
  onPayoutChoice,
  parentId = null,
  preview = false,
  zeroSavings = false,
  sameAccountChild = false,
  childName = '',
  savingsGoal = '',
  savingsGoalAmount = null,
  savedTotal,
  redeemedDealNumber = 1,
  weekPocket = null,
  weekHours = null,
}: {
  startAtGame?: boolean;
  /** Preview close: open on the snake invite. */
  startAtInvite?: boolean;
  /** `skipGame=1`: יאללה, אני מוכן opens the screens after the game. */
  skipGame?: boolean;
  onPayoutChoice?: (choice: 'cash' | 'save') => void | Promise<void>;
  /** Parent uid from the child dashboard token. */
  parentId?: string | null;
  /** Admin review. No Firestore choice and no game-room writes. */
  preview?: boolean;
  /** Zero-ILS jar and final. Also on when the page URL has `zero=1`. */
  zeroSavings?: boolean;
  /** Admin review: the same account sits in the child seat of the parent's snake room. */
  sameAccountChild?: boolean;
  /** The child on this deal. The game must not invent a different name. */
  childName?: string;
  /** First goal saved in /ops, and its evaluated cost. */
  savingsGoal?: string;
  savingsGoalAmount?: number | null;
  /**
   * Aggregated goal savings for the ring. `null` while the page is still loading.
   * Preview passes the demo amount.
   */
  savedTotal?: number | null;
  /** Which close this is: 1 = ראשון, 2 = שני, and so on. */
  redeemedDealNumber?: number;
  /** Pocket ops saved for this week. The jar and the payout choice show this. Preview ignores it. */
  weekPocket?: number | null;
  /** Screen hours ops entered for this week. Preview ignores this and uses the mock. */
  weekHours?: number | null;
}) {
  const CHILD = childName.trim() || 'הילד';
  const dealOrdinal = hebrewDealOrdinal(redeemedDealNumber, true);
  const nextDealOrdinal = hebrewDealOrdinal(redeemedDealNumber + 1, true);
  const storedGoal = savingsGoal.trim();
  const goalName = storedGoal || CHILD_DEAL_REDEEM_GOAL_LABEL;
  const goalOf = typeof savingsGoalAmount === 'number' ? savingsGoalAmount : null;
  const [step, setStep] = useState(startAtGame ? 4 : startAtInvite ? 2 : 0);
  const childArmed = useRef(false);
  const skipStepPersist = useRef(true);
  /** Outgoing step kept mounted during enter/back crossfade. */
  const [exitStep, setExitStep] = useState<number | null>(null);
  const [navKind, setNavKind] = useState<'enter' | 'back' | 'dissolve'>('enter');
  /** 0 mystery → 1 screen-time card → 2 amount badge (76716→76718 / zero 94790→94789). */
  const [jarPhase, setJarPhase] = useState(0);
  const [jarCardsIn, setJarCardsIn] = useState(false);
  const [payoutChoice, setPayoutChoice] = useState<'save' | 'cash' | null>(null);
  const [payoutBusy, setPayoutBusy] = useState(false);
  const [payoutError, setPayoutError] = useState<string | null>(null);
  const [invitePhase, setInvitePhase] = useState<'enter' | 'exit'>('enter');
  /** Preview `?zero=1`. A live week with no pocket is zero on its own. */
  const [isZeroSavings, setIsZeroSavings] = useState(zeroSavings);
  /** Positive final fades the bucket still in when the clip ends. */
  const [finalHero, setFinalHero] = useState<'video' | 'still'>('video');
  const finalVideoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    setIsZeroSavings(zeroSavings);
  }, [zeroSavings]);

  const pocketShekels = preview
    ? isZeroSavings
      ? 0
      : CHILD_DEAL_REDEEM_AMOUNT
    : weekPocket;
  const zeroJar = pocketShekels === 0;
  const amountLabel = pocketShekels == null ? '' : formatNumber(pocketShekels, 1);
  const screenHours = preview
    ? isZeroSavings
      ? CHILD_DEAL_REDEEM_SCREEN_HOURS_ZERO
      : CHILD_DEAL_REDEEM_SCREEN_HOURS
    : formatDailyScreenClock(weekHours ?? 0);
  const savedHoursLabel = preview
    ? String(CHILD_DEAL_REDEEM_SAVED_HOURS)
    : formatNumber(weekHours ?? 0, 1);

  useLayoutEffect(() => {
    if (step !== FINAL_STEP) return;
    const video = finalVideoRef.current;
    if (prefersReducedMotion() || !video) {
      setFinalHero('still');
      return;
    }
    setFinalHero('video');
    try {
      video.currentTime = 0;
    } catch {
      /* metadata not ready yet — play() starts at 0 */
    }
    const showStill = () => setFinalHero('still');
    const onEnded = () => {
      if (!zeroJar) showStill();
    };
    video.addEventListener('ended', onEnded);
    video.addEventListener('error', showStill);
    void video.play().catch(showStill);
    return () => {
      video.removeEventListener('ended', onEnded);
      video.removeEventListener('error', showStill);
    };
  }, [step, zeroJar]);

  const go = (
    n: number,
    kind: 'enter' | 'back' | 'dissolve' = 'enter',
    opts?: { skipExit?: boolean },
  ) => {
    const nextStep = Math.max(0, Math.min(TOTAL - 1, n));
    setNavKind(kind);
    if (opts?.skipExit || prefersReducedMotion() || nextStep === step) {
      setExitStep(null);
      setStep(nextStep);
      return;
    }
    setExitStep(step);
    setStep(nextStep);
  };
  const back = () => go(step - 1, 'back');
  const next = () => go(step + 1, 'enter');
  const returnToWallet = () => {
    try {
      sessionStorage.removeItem(CHILD_STEP_KEY);
    } catch {
      /* private mode */
    }
    const token = readChildDashboardTokenFromLocation(null);
    if (token) {
      window.location.assign(`/wallet?token=${encodeURIComponent(token)}`);
      return;
    }
    if (parentId) {
      assignChildDashboard(parentId);
      return;
    }
    window.location.assign('/wallet');
  };

  const reset = () => {
    setNavKind('enter');
    setExitStep(null);
    setStep(0);
    setJarPhase(0);
    setJarCardsIn(false);
    setPayoutChoice(null);
    setInvitePhase('enter');
    try {
      sessionStorage.removeItem(CHILD_STEP_KEY);
    } catch {
      /* private mode */
    }
  };

  useEffect(() => {
    if (startAtGame || startAtInvite || sameAccountChild || preview) return;
    try {
      const raw = sessionStorage.getItem(CHILD_STEP_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as { step?: number; at?: number };
      if (typeof saved.step !== 'number' || typeof saved.at !== 'number') return;
      if (Date.now() - saved.at > 30 * 60 * 1000) return;
      if (saved.step < 1 || saved.step >= TOTAL) return;
      childArmed.current = saved.step >= 3;
      setStep(saved.step);
    } catch {
      /* ignore a broken snapshot */
    }
  }, [startAtGame, startAtInvite, sameAccountChild, preview]);

  useEffect(() => {
    if (startAtInvite || sameAccountChild || preview || skipStepPersist.current) {
      skipStepPersist.current = false;
      return;
    }
    try {
      sessionStorage.setItem(CHILD_STEP_KEY, JSON.stringify({ step, at: Date.now() }));
    } catch {
      /* private mode */
    }
  }, [step, startAtInvite, sameAccountChild, preview]);

  useEffect(() => {
    if (exitStep === null) return undefined;
    const t = window.setTimeout(() => setExitStep(null), 180);
    return () => window.clearTimeout(t);
  }, [exitStep, step]);

  /** Forward, back, and dissolve share bottom-up enter + fade exit. */
  const motionClass = 'm-screen-enter';
  const exitMotionClass = 'm-screen-exit';

  const roomId = preview ? null : parentId;
  const snake = useRedeemSnakeSession(
    'child',
    step === 3 || step === 4,
    roomId,
    sameAccountChild
  );

  useEffect(() => {
    if (!roomId || snake.room?.childArrived) return undefined;
    let cancelled = false;
    const announce = () => {
      void markChildArrived(roomId, { allowSameAccount: sameAccountChild }).catch(() => {
        if (cancelled) return;
      });
    };
    announce();
    const id = window.setInterval(announce, 1000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [roomId, sameAccountChild, snake.room?.childArrived]);

  useEffect(() => {
    if (!roomId || jarPhase < 2) return;
    void markChildJarSeen(roomId).catch(() => {});
  }, [roomId, jarPhase]);
  const liveMatch = snake.room?.match ?? null;
  const liveTurn = liveMatch?.turn ?? 'child';
  const countingDown = snake.room?.status === 'countdown';
  /** Arrows and the "your turn" line share this. It is null while the pad is dark. */
  const controlTurn =
    !countingDown && liveMatch?.phase === 'playing' ? liveTurn : null;
  const waitingTurn: 'parent' | 'child' =
    liveMatch?.phase === 'crashed' ? (liveTurn === 'parent' ? 'child' : 'parent') : liveTurn;
  const turnLine =
    controlTurn === 'child'
      ? (snake.error ?? `${CHILD}, תורך!`)
      : controlTurn === 'parent'
        ? `תורו של ${CHILD_DEAL_REDEEM_PARENT_LABEL}…`
        : `תורו של ${waitingTurn === 'child' ? CHILD : CHILD_DEAL_REDEEM_PARENT_LABEL}…`;

  useEffect(() => {
    if (step !== 2) {
      setInvitePhase('enter');
      return;
    }
    setInvitePhase('enter');
  }, [step]);

  useEffect(() => {
    if (step !== 3 || !childArmed.current) return;
    if (snake.room?.status !== 'playing' && snake.room?.status !== 'countdown') return;
    go(4, 'dissolve');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, snake.room?.status]);

  useEffect(() => {
    if (step !== 10 || !snake.room?.parentCashApproved) return;
    if (FINAL_STEP < 0) return;
    go(FINAL_STEP, 'dissolve');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, snake.room?.parentCashApproved]);

  useEffect(() => {
    if (step !== 4 || snake.room?.status !== 'won') return undefined;
    const t = window.setTimeout(() => go(5, 'enter'), 350);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, snake.room?.status]);

  useEffect(() => {
    if (step !== 5) return;
    const hold = prefersReducedMotion() ? 900 : WIN_HOLD_MS;
    const t = window.setTimeout(() => go(6, 'dissolve'), hold);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  /** Jar reveal — cards enter; child taps to expose (card → badge). */
  useEffect(() => {
    if (step !== 7) {
      setJarPhase(0);
      setJarCardsIn(false);
      return;
    }
    setJarPhase(0);
    setJarCardsIn(false);
    const enter = window.setTimeout(() => setJarCardsIn(true), 40);
    return () => window.clearTimeout(enter);
  }, [step]);

  const ringAmountLabel =
    typeof savedTotal === 'number'
      ? formatNumber(savedTotal, 1)
      : savedTotal === null
        ? ''
        : amountLabel;
  const jarReady = jarPhase >= 2;
  const revealJarCard = () => {
    if (jarPhase !== 0) return;
    setJarPhase(1);
  };
  const revealJarBadge = () => {
    if (jarPhase !== 1) return;
    setJarPhase(2);
  };
  const publishPayout = async (choice: 'cash' | 'save'): Promise<boolean> => {
    if (payoutBusy) return false;
    setPayoutError(null);
    setPayoutBusy(true);
    try {
      if (preview) return true;
      if (onPayoutChoice) await onPayoutChoice(choice);
      if (roomId) await markChildPayout(roomId, choice);
      return true;
    } catch {
      setPayoutError('לא הצלחנו לשמור את הבחירה. נסו שוב.');
      return false;
    } finally {
      setPayoutBusy(false);
    }
  };

  const continueAfterJar = () => {
    if (!zeroJar) {
      next();
      return;
    }
    void publishPayout('save').then((ok) => {
      if (!ok) return;
      if (FINAL_STEP >= 0) {
        go(FINAL_STEP, 'enter');
        return;
      }
      next();
    });
  };

  const leaveInvite = (to: number, kind: 'enter' | 'back') => {
    if (to === 3) childArmed.current = true;
    if (prefersReducedMotion()) {
      go(to, kind, { skipExit: true });
      return;
    }
    setInvitePhase('exit');
    window.setTimeout(() => go(to, kind, { skipExit: true }), 200);
  };

  const renderStep = (s: number) => (
            <>
        {/* 0 — Roadmap intro (Figma 15282:76707) */}
        {s === 0 && (
          <section
            className={`relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#05161A]`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={CHILD_DEAL_REDEEM_ASSETS.introBg}
              alt=""
              className="pointer-events-none absolute inset-0 z-0 h-full w-full object-cover"
              draggable={false}
            />
            <BackChevron onClick={reset} />
            <div className="relative z-[1] mx-auto mt-[clamp(36px,6dvh,64px)] flex w-v03-content shrink-0 flex-col items-center">
              <h1 className="w-full text-center font-rubik text-[clamp(32px,5.5dvh,40px)] font-bold leading-[1.1] tracking-[-1.2px] text-white">
                {`סוגרים דיל ${hebrewDealOrdinal(redeemedDealNumber)}!`}
              </h1>
            </div>
            <div className="relative z-[1] mx-auto flex min-h-0 w-[min(311px,100%)] flex-1 flex-col items-center px-v03-gutter pb-[clamp(4px,1dvh,8px)] pt-[clamp(12px,2.2dvh,22px)]">
              {ROADMAP.map((item, i) => (
                <div key={item.title} className="flex w-full shrink-0 flex-col items-center">
                  <div className="flex h-[clamp(72px,11dvh,94px)] w-full flex-col items-center justify-center rounded-[30px] bg-white/10">
                    <div className="flex w-full flex-col items-center justify-center gap-1.5">
                      <StageBadge>{item.badge}</StageBadge>
                      <p className="w-full text-center font-rubik text-[clamp(18px,3.2dvh,24px)] font-bold leading-[1.1] tracking-[-0.72px] text-white">
                        {item.title}
                      </p>
                    </div>
                  </div>
                  {i < ROADMAP.length - 1 ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={CHILD_DEAL_REDEEM_ASSETS.connector}
                      alt=""
                      width={26}
                      height={58}
                      className="h-[clamp(18px,3.2dvh,36px)] w-auto shrink-0"
                      draggable={false}
                    />
                  ) : null}
                </div>
              ))}
            </div>
            <CtaBar>
              <button
                type="button"
                className={`${CTA_MINT} w-v03-content max-w-none`}
                style={{ minHeight: FUNNEL_CTA_HEIGHT_PX }}
                onClick={next}
              >
                מתחילים
              </button>
            </CtaBar>
          </section>
        )}

        {/* 1 — Stage 1 intro (Figma 15282:76708) */}
        {s === 1 && (
          <section
            className={`relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#092125]`}
          >
            <div
              className="pointer-events-none absolute z-0 h-[264px] w-[264px] rounded-full"
              style={{
                left: 'calc(50% - 184.5px - 132px)',
                top: 10,
                background: 'rgba(0, 255, 179, 0.55)',
                filter: 'blur(150px)',
              }}
              aria-hidden
            />
            <SoftGlow />
            <div className="relative z-[1] mx-auto flex min-h-0 w-full max-w-[333px] flex-1 flex-col items-center justify-center gap-[clamp(16px,4dvh,39px)] px-v03-gutter pt-[clamp(24px,6dvh,88px)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={CHILD_DEAL_REDEEM_ASSETS.doriGame}
                alt=""
                width={275}
                height={275}
                className="h-[clamp(160px,32dvh,275px)] w-[clamp(160px,32dvh,275px)] shrink-0 object-cover"
                draggable={false}
              />
              <div className="flex w-full flex-col items-center justify-center gap-[clamp(10px,2.2dvh,19px)]">
                <span className="inline-flex items-center justify-center rounded-[16px] bg-[#243E35] px-[19px] py-2.5 font-rubik text-[18px] font-bold leading-[1.2] tracking-[-0.36px] text-white">
                  שלב ראשון
                </span>
                <h1 className="w-full text-center font-rubik text-[clamp(28px,5dvh,40px)] font-bold leading-[1.1] tracking-[-1.2px] text-white">
                  משחקים משחק משותף במסך
                </h1>
                <p className="w-full text-center font-rubik text-[clamp(16px,2.6dvh,20px)] font-normal leading-[1.2] tracking-[-0.4px] text-white">
                  לפני שסוגרים את הדיל, ממשיכים לחזק את שיתוף הפעולה ביניכם דרך המסך!
                </p>
              </div>
            </div>
            <CtaBar>
              <button
                type="button"
                className={`${CTA_WHITE} w-v03-content max-w-none`}
                style={{ minHeight: FUNNEL_CTA_HEIGHT_PX }}
                onClick={next}
              >
                קדימה!
              </button>
              <button
                type="button"
                className="inline-flex min-h-[44px] items-center py-3 -my-3 font-rubik text-[16px] font-normal leading-[1.28] tracking-[-0.32px] text-white"
                onClick={() => go(6, 'enter')}
              >
                <span>רוצים רק לפדות את הכסף?</span>
                <span className="underline decoration-solid underline-offset-2">
                  {' '}
                  אפשר גם לדלג &gt;&gt;
                </span>
              </button>
            </CtaBar>
          </section>
        )}

        {/* 2 — Snake invite modal (Figma 15282:76709) */}
        {s === 2 && (
          <section className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#092125]">
            <SoftGlow />
            <div className="pointer-events-none absolute inset-x-0 top-[clamp(24px,5dvh,42px)] bottom-[220px] z-0 flex justify-center px-4">
              <SnakeGameCourt score={0} gameTurn="child" dimmed />
            </div>
            <BackChevron onClick={() => leaveInvite(1, 'back')} />

            <div
              className={`redeem-invite-scrim absolute inset-0 z-[2] flex flex-col items-center justify-center bg-black/20 backdrop-blur-[15px] ${
                invitePhase === 'exit' ? 'is-exit' : 'is-enter'
              }`}
            >
              <div
                className={`redeem-invite-card relative flex max-h-[min(495px,86dvh)] w-[min(327px,88vw)] flex-col items-center justify-between overflow-hidden rounded-[18px] border border-white/25 bg-[#092125] px-[18px] py-[clamp(18px,3dvh,30px)] shadow-[2px_2px_15px_0_rgba(0,0,0,0.08)] ${
                  invitePhase === 'exit' ? 'is-exit' : 'is-enter'
                }`}
              >
                <div
                  className="pointer-events-none absolute bottom-[-94px] left-1/2 h-[113px] w-[113px] -translate-x-1/2 rounded-full"
                  style={{
                    background: 'rgba(0, 255, 179, 0.85)',
                    filter: 'blur(80px)',
                  }}
                  aria-hidden
                />
                <div className="relative z-[1] flex w-full flex-col items-center gap-[clamp(16px,3dvh,29px)]">
                  <div className="relative h-[clamp(120px,22dvh,165px)] w-[clamp(120px,22dvh,165px)] shrink-0 overflow-hidden rounded-[15px] bg-[#0C2B30]" dir="ltr">
                    <div className="absolute left-8 top-[35.5px] h-[95px] w-[111px] origin-top-left scale-[min(1,0.85)]">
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
                          className="absolute h-[11px] w-[11px] rounded-[3px] bg-[#00FFB3]"
                          style={{ left: l, top: t }}
                        />
                      ))}
                      <div
                        className="absolute h-[11px] w-[11px] rounded-[3px] bg-[#9F29FF]"
                        style={{ left: 104, top: 10 }}
                      />
                    </div>
                  </div>
                  <div className="flex w-full flex-col items-center gap-[15px]">
                    <p className="text-center font-rubik text-[16px] font-normal leading-[1.28] tracking-[-0.32px] text-white">
                      משחק לחיזוק שיתוף הפעולה
                    </p>
                    <p className="w-full px-[15px] text-center font-rubik text-[clamp(22px,4dvh,30px)] font-extrabold leading-[1.1] tracking-[-0.9px] text-white">
                      {`מוכן למשחק סנייק עם ${CHILD_DEAL_REDEEM_PARENT_LABEL}?`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className={`${CTA_MINT} relative z-[1] mt-[clamp(12px,2dvh,20px)] w-full max-w-none`}
                  style={{ minHeight: FUNNEL_CTA_HEIGHT_PX }}
                  onClick={() =>
                    skipGame ? go(5, 'enter') : leaveInvite(3, 'enter')
                  }
                >
                  יאללה, אני מוכן!
                </button>
              </div>
            </div>
          </section>
        )}

        {/* 3 — Waiting */}
        {s === 3 && (
          <div className="deal-setup-loading-enter relative h-full min-h-0 flex-1">
            {preview ? (
              <button
                type="button"
                className="absolute inset-0 z-[11]"
                aria-label="המשך"
                onClick={() => go(4, 'enter')}
              />
            ) : null}
            <FunnelRouteLoading
              headline={snake.error ?? `מחכים ש${CHILD_DEAL_REDEEM_PARENT_LABEL} יאשר שהוא מוכן`}
              surface="dark"
              cover="funnel"
            />
          </div>
        )}

        {/* 4 — Game: child 76712 / parent 76713 */}
        {s === 4 && (
          <section
            className={`relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#092125]`}
          >
            <SoftGlow />
            <div className="relative z-[1] flex min-h-0 w-full flex-1 flex-col px-4 pt-[clamp(16px,4dvh,42px)]">
              <SnakeGameCourt
                score={liveMatch?.score ?? 0}
                gameTurn={liveTurn}
                match={liveMatch}
                viewer="child"
                stepAt={snake.room?.stepAt ?? null}
              />
            </div>
            <div className="relative z-[2] flex shrink-0 flex-col items-center justify-center gap-5 rounded-t-[32px] bg-[#092125]/55 px-6 pb-[clamp(16px,3dvh,30px)] pt-[clamp(16px,3dvh,30px)] backdrop-blur-[25px]">
              <div className="relative w-full">
                <p className="w-full text-center font-rubik text-[clamp(24px,4.2dvh,30px)] font-extrabold leading-[1.1] tracking-[-0.9px] text-white">
                  {turnLine}
                </p>
              </div>
              <SnakeGameDPad dimmed={controlTurn !== 'child'} onDir={snake.sendDir} />
              {preview ? (
                <button
                  type="button"
                  className="font-simpler text-[16px] text-white/80"
                  onClick={() => go(5, 'enter')}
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
                actionLabel={`עכשיו תורו של ${(liveMatch?.crashedRole ?? liveTurn) === 'child' ? CHILD_DEAL_REDEEM_PARENT_LABEL : CHILD}`}
              />
            ) : null}
          </section>
        )}

        {/* 5 — Win (Figma 15282:76714) */}
        {s === 5 && (
          <section
            className={`relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-gradient-to-b from-[#E1E1E1] to-white to-[45%]`}
          >
            <BackChevron dark onClick={() => go(6, 'enter')} />
            <div className="relative z-[1] mx-auto flex min-h-0 w-v03-content flex-1 flex-col items-center justify-center gap-[clamp(12px,2.5dvh,17px)] px-v03-gutter">
              <div className="flex w-full flex-col items-center gap-[clamp(16px,3dvh,24px)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={CHILD_DEAL_REDEEM_ASSETS.winCheck}
                  alt=""
                  width={49}
                  height={49}
                  className="h-[49px] w-[49px] shrink-0"
                  draggable={false}
                />
                <div className="flex w-full flex-col items-center gap-1 text-center">
                  <h1 className="w-full font-rubik text-[clamp(24px,4.2dvh,30px)] font-extrabold leading-[1.1] tracking-[-0.9px] text-[#3E3E3E]">
                    {`אליפות, כל הכבוד ${CHILD}!`}
                  </h1>
                  <p className="w-full font-rubik text-[clamp(18px,3.2dvh,24px)] font-normal leading-[1.2] tracking-[-0.72px] text-[#092125]">
                    איזה שיתוף פעולה נהדר,
                    <br />
                    הצלחתם במשחק!
                  </p>
                </div>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={CHILD_DEAL_REDEEM_ASSETS.doriWin}
                alt=""
                width={267}
                height={267}
                className="h-[clamp(160px,34dvh,267px)] w-[clamp(160px,34dvh,267px)] shrink-0 object-cover"
                draggable={false}
              />
            </div>
          </section>
        )}

        {/* 6 — Stage 2 intro (Figma 15282:76715) */}
        {s === 6 && (
          <section
            className={`relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#092125]`}
          >
            {/* Bottom mint glow only — keep sky bright (Figma Ellipse 385). */}
            <div
              className="pointer-events-none absolute z-0"
              style={{
                left: -98,
                bottom: -120,
                width: 272,
                height: 272,
                borderRadius: 272,
                background: 'rgba(0, 255, 179, 0.9)',
                filter: 'blur(150px)',
              }}
              aria-hidden
            />
            <div className="relative z-[1] flex min-h-0 w-full flex-1 flex-col items-center overflow-hidden">
              {/*
                Figma stack: flex-col items-center
                1) hero — full canvas width (100vw in scroll mode)
                2) copy gap-19
                leftover height stays between copy and CTA
              */}
              <div className="flex w-full flex-col items-center">
                <div
                  className="relative -mb-px w-full shrink-0 overflow-hidden"
                  style={{ height: 'min(382px, 42dvh)' }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={CHILD_DEAL_REDEEM_ASSETS.chestHero}
                    alt=""
                    width={377}
                    height={382}
                    className="absolute inset-x-0 top-0 h-[calc(100%+2px)] w-full object-cover object-bottom"
                    draggable={false}
                  />
                  {/* Figma fade into section bg — cover 1px seam at hero bottom */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 top-0 bg-gradient-to-b from-transparent from-[66%] to-[#092125] to-[85%]" />
                </div>
                <div className="flex w-full max-w-[333px] flex-col items-center justify-center gap-[19px] px-v03-gutter">
                  <span className="inline-flex items-center justify-center rounded-[16px] bg-[#243E35] px-[19px] py-2.5 font-rubik text-[18px] font-bold leading-[1.2] tracking-[-0.36px] text-white">
                    שלב שני
                  </span>
                  <h1 className="w-full text-center font-rubik text-[clamp(28px,5dvh,40px)] font-bold leading-[1.1] tracking-[-1.2px] text-white">
                    מגלים כמה דמי כיס חסכנו!
                  </h1>
                  <p className="w-full text-center font-rubik text-[clamp(16px,2.6dvh,20px)] font-normal leading-[1.2] tracking-[-0.4px] text-white">
                    יחד עם דורי הדרקון נגלה כמה היינו במסך השבוע וכמה הרווחנו
                  </p>
                </div>
              </div>
              <div className="min-h-0 flex-1" aria-hidden />
            </div>
            <CtaBar>
              <button
                type="button"
                className={`${CTA_MINT} w-v03-content max-w-none`}
                style={{ minHeight: FUNNEL_CTA_HEIGHT_PX }}
                onClick={next}
              >
                קדימה!
              </button>
            </CtaBar>
          </section>
        )}

        {/* 7 — Jar reveal (Figma 15282:76718) */}
        {s === 7 && (
          <section
            className={`relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#05161A]`}
          >
            {/* Soft mint glows — Ellipse 387 */}
            <div
              className="pointer-events-none absolute z-0 h-[264px] w-[264px] rounded-full"
              style={{
                left: 'calc(50% - 184.5px - 132px)',
                top: 10,
                background: 'rgba(0, 255, 179, 0.9)',
                filter: 'blur(150px)',
                opacity: 0.55,
              }}
              aria-hidden
            />
            <div
              className="pointer-events-none absolute z-0 h-[264px] w-[264px] rounded-full"
              style={{
                right: -80,
                bottom: -168,
                background: 'rgba(0, 255, 179, 0.9)',
                filter: 'blur(150px)',
                opacity: 0.45,
              }}
              aria-hidden
            />
            <BackChevron onClick={back} />

            <div className="relative z-[1] flex min-h-0 flex-1 flex-col overflow-hidden pb-2 pt-[clamp(40px,8.9dvh,75px)]">
              <h1 className="mx-auto w-[min(295px,100%)] shrink-0 px-v03-gutter text-center font-rubik text-[clamp(28px,4.3dvh,36px)] font-bold leading-[1.15] tracking-[-1.08px] text-white">
                כמה דמי כיס חסכתי?
              </h1>

              {/*
                Figma jar group: 217×301 @ top 149.
                Dori 169×169 @ 126,108 (behind jar) — same stack as deal-setup badge.
                Savings badge @ -50,87 — show ? only after screen-time card is revealed.
              */}
              <div className="relative mx-auto mt-[clamp(12px,2.5dvh,24px)] flex min-h-[140px] w-[217px] max-h-[301px] max-w-[calc(100%-48px)] flex-1 flex-col">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={CHILD_DEAL_REDEEM_ASSETS.jar}
                  alt=""
                  className="absolute left-1/2 top-0 z-[2] h-full w-auto max-w-[87%] -translate-x-1/2 object-contain"
                  draggable={false}
                />
                {/*
                  Dori in front of jar so paws grip the rim (sprite hands are on the left edge).
                  Figma 126,108 · 169×169 within the 217 jar group.
                */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={CHILD_DEAL_REDEEM_ASSETS.doriPeek}
                  alt=""
                  width={169}
                  height={169}
                  className="pointer-events-none absolute left-[138px] top-[108px] z-[3] h-[min(169px,56%)] w-[min(169px,78%)] object-cover"
                  draggable={false}
                />
                {/* Amount badge — Figma top ~87; ? only after bottom card reveal */}
                <button
                  type="button"
                  disabled={jarPhase !== 1}
                  aria-label={
                    jarPhase >= 2
                      ? `דמי כיס שחסכתי ${amountLabel} שקלים`
                      : jarPhase >= 1
                        ? 'לחצו כדי לגלות כמה דמי כיס חסכתי'
                        : 'דמי כיס שחסכתי'
                  }
                  onClick={revealJarBadge}
                  className={`absolute left-[-50px] top-[clamp(56px,28%,87px)] z-[4] flex h-[131px] w-[131px] flex-col items-center rounded-[36px] border border-white bg-black/5 pt-[23px] backdrop-blur-[21px] disabled:cursor-default ${
                    jarPhase >= 1
                      ? `redeem-jar-badge-enter is-in ${jarPhase === 1 ? 'redeem-jar-tap-hint' : ''}`
                      : 'pointer-events-none opacity-0'
                  } ${jarPhase >= 2 ? 'redeem-jar-revealed' : ''}`}
                >
                  <p className="w-[97px] max-w-[80%] text-center font-rubik text-[14px] font-normal leading-[1.25] tracking-[-0.28px] text-white/70">
                    דמי כיס שחסכתי
                  </p>
                  <div className="relative mt-0.5 grid h-[74px] w-full place-items-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={CHILD_DEAL_REDEEM_ASSETS.mysteryQ}
                      alt="?"
                      width={74}
                      height={74}
                      className={`redeem-reveal-fade col-start-1 row-start-1 h-[74px] w-[74px] ${
                        jarPhase >= 2 ? 'opacity-0' : 'opacity-100'
                      }`}
                      style={{ filter: 'drop-shadow(0 0 16px rgba(0,255,179,0.55))' }}
                      draggable={false}
                      aria-hidden={jarPhase >= 2}
                    />
                    <p
                      className={`col-start-1 row-start-1 whitespace-nowrap text-center font-rubik font-extrabold leading-[1.28] tracking-[-2.4px] text-white ${
                        jarPhase >= 2 ? 'redeem-jar-pop opacity-100' : 'opacity-0'
                      }`}
                      aria-hidden={jarPhase < 2}
                    >
                      <span className="text-[20.5px] font-normal">₪</span>
                      <span className="text-[40px]">{amountLabel}</span>
                    </p>
                  </div>
                </button>
              </div>

              {/* Screen-time card — Figma ~45px below badge; light jar overlap only */}
              <button
                type="button"
                disabled={jarPhase !== 0}
                aria-label={
                  jarPhase === 0
                    ? 'לחצו כדי לגלות כמה זמן הייתי במסך'
                    : 'זמן מסך שהתגלה'
                }
                onClick={revealJarCard}
                className={`redeem-jar-card-enter relative z-[2] mx-auto mt-[clamp(8px,2dvh,16px)] flex w-[324px] max-w-[calc(100%-32px)] shrink-0 flex-col items-center justify-center gap-[clamp(12px,3dvh,26px)] rounded-[35px] border border-white bg-white/5 px-5 py-[clamp(10px,2dvh,16px)] text-right backdrop-blur-[8.5px] disabled:cursor-default ${
                  jarCardsIn ? 'is-in' : ''
                } ${jarPhase === 0 ? 'redeem-jar-tap-hint' : ''} ${
                  jarPhase >= 1 ? 'redeem-jar-revealed' : ''
                }`}
              >
                <div className="relative w-full">
                  {/* Revealed layer — always in flow so card height never jumps */}
                  <div
                    className={`flex w-full flex-col items-center justify-center gap-[clamp(12px,3dvh,26px)] ${
                      jarPhase >= 1 ? 'redeem-jar-pop opacity-100' : 'opacity-0'
                    }`}
                    aria-hidden={jarPhase < 1}
                  >
                    <div className="flex w-full flex-col gap-[21px]">
                      <div className="flex w-full items-center justify-between">
                        <div className="flex flex-col items-start text-center">
                          <p className="font-rubik text-[14px] font-normal leading-[1.25] tracking-[-0.28px] text-white/70">
                            כמה זמן הייתי במסך?
                          </p>
                          <p className="whitespace-pre text-start font-rubik text-[clamp(24px,3.6dvh,30px)] font-extrabold leading-[1.1] tracking-[-0.9px] text-white">
                            {`${screenHours} שעות`}
                            {'\n'}
                            {' ביום'}
                          </p>
                        </div>
                        <div className="relative h-[101px] w-[99px] shrink-0 overflow-hidden">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={CHILD_DEAL_REDEEM_ASSETS.phoneTimer}
                            alt=""
                            width={99}
                            height={101}
                            className="pointer-events-none absolute left-[-31.49%] top-0 h-full w-[152.52%] max-w-none"
                            draggable={false}
                          />
                          <div
                            className="pointer-events-none absolute left-[67px] top-[66px] flex h-[28px] w-[28px] -translate-x-1/2 -translate-y-1/2 items-center justify-center overflow-hidden"
                            aria-hidden
                          >
                            <span className="block max-w-full origin-center rotate-[13deg] truncate text-center font-rubik text-[11px] font-semibold leading-none tracking-[-0.6px] text-[#071E23] tabular-nums">
                              {screenHours}
                            </span>
                          </div>
                        </div>
                      </div>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={CHILD_DEAL_REDEEM_ASSETS.cardDivider}
                        alt=""
                        className="h-px w-full"
                        draggable={false}
                      />
                    </div>
                    <p className="w-full text-center font-rubik text-[clamp(13px,2.4dvh,18px)] font-semibold leading-[1.28] tracking-[-1.08px] text-white">
                      {zeroJar ? (
                        <>
                          {`${CHILD}, לא נשאר לנו דמי כיס השבוע :(`}
                          <br />
                          לא נורא, שבוע הבא נשתפר!
                        </>
                      ) : (
                        <>
                          {`כל הכבוד ${CHILD}!`}
                          <br />
                          {`חסכת ${savedHoursLabel} שעות במסך השבוע. זה מדהים!`}
                        </>
                      )}
                    </p>
                  </div>
                  {/* Mystery overlay — does not affect card height */}
                  <div
                    className={`redeem-reveal-fade absolute inset-0 flex flex-col items-center justify-center ${
                      jarPhase >= 1 ? 'pointer-events-none opacity-0' : 'opacity-100'
                    }`}
                    aria-hidden={jarPhase >= 1}
                  >
                    <p className="text-center font-rubik text-[14px] font-normal leading-[1.25] tracking-[-0.28px] text-white/70">
                      כמה זמן הייתי במסך?
                    </p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={CHILD_DEAL_REDEEM_ASSETS.mysteryQ}
                      alt="?"
                      width={141}
                      height={141}
                      className="mt-2 h-[141px] w-[141px] max-h-[22dvh] max-w-[22dvh]"
                      style={{ filter: 'drop-shadow(0 0 20px rgba(0,255,179,0.55))' }}
                      draggable={false}
                    />
                  </div>
                </div>
              </button>
            </div>

            <CtaBar>
              {payoutError && zeroJar ? (
                <p className="w-v03-content text-center font-simpler text-sm text-red-300">{payoutError}</p>
              ) : null}
              <button
                type="button"
                className={`${CTA_WHITE} w-v03-content max-w-none ${
                  jarReady ? 'm-cta-in' : 'pointer-events-none opacity-0'
                } disabled:opacity-50`}
                style={{ minHeight: FUNNEL_CTA_HEIGHT_PX }}
                onClick={continueAfterJar}
                disabled={!jarReady || payoutBusy}
                aria-hidden={!jarReady}
              >
                המשך
              </button>
            </CtaBar>
          </section>
        )}

        {/* 8 — Stage 3: פודים את הכסף (Figma 15282:76719) */}
        {s === 8 && (
          <section
            className={`relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#092125]`}
          >
            <div
              className="pointer-events-none absolute left-[calc(50%-184.5px)] top-[10px] z-0 h-[264px] w-[264px] -translate-x-1/2 rounded-full"
              style={{
                background: 'rgba(0, 255, 179, 0.9)',
                filter: 'blur(150px)',
              }}
              aria-hidden
            />
            <SoftGlow />
            <div className="relative z-[1] mx-auto flex min-h-0 w-full max-w-[333px] flex-1 flex-col items-center justify-center gap-[clamp(16px,4dvh,39px)] px-v03-gutter pt-[clamp(24px,6dvh,88px)]">
              <div className="relative h-[clamp(160px,32dvh,275px)] w-[clamp(160px,32dvh,275px)] shrink-0 overflow-visible">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={CHILD_DEAL_REDEEM_ASSETS.doriCash}
                  alt=""
                  width={313}
                  height={313}
                  className="pointer-events-none absolute left-1/2 top-1/2 h-[114%] w-[114%] max-w-none -translate-x-1/2 -translate-y-1/2 object-cover"
                  draggable={false}
                />
              </div>
              <div className="flex w-full flex-col items-center justify-center gap-[clamp(10px,2.2dvh,19px)]">
                <span className="inline-flex items-center justify-center rounded-[16px] bg-[#243E35] px-[19px] py-2.5 font-rubik text-[18px] font-bold leading-[1.2] tracking-[-0.36px] text-white">
                  שלב שלישי
                </span>
                <h1 className="w-full text-center font-rubik text-[clamp(28px,5dvh,40px)] font-bold leading-[1.1] tracking-[-1.2px] text-white">
                  פודים את הכסף!
                </h1>
                <p className="w-full text-center font-rubik text-[clamp(16px,2.6dvh,20px)] font-normal leading-[1.2] tracking-[-0.4px] text-white">
                  {`מזומן, חסכון או פייבוקס - זו ההחלטה שלך ${CHILD}! אחר כך נקבע את הדיל הבא`}
                </p>
              </div>
            </div>
            <CtaBar>
              <button
                type="button"
                className={`${CTA_WHITE} w-v03-content max-w-none`}
                style={{ minHeight: FUNNEL_CTA_HEIGHT_PX }}
                onClick={next}
              >
                המשך
              </button>
            </CtaBar>
          </section>
        )}

        {/* 9 — Payout destination (Figma 15282:76720) */}
        {s === 9 && (
          <section
            className={`relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#092125]`}
          >
            <SoftGlow />
            <BackChevron onClick={back} />
            <div className="relative z-[1] mx-auto flex min-h-0 w-full max-w-[333px] flex-1 flex-col items-center gap-[clamp(12px,2.5dvh,19px)] overflow-y-auto overscroll-y-contain v03-scroll-hidden px-v03-gutter pt-[clamp(64px,12dvh,103px)]">
              <h1 className="w-full shrink-0 text-center font-rubik text-[clamp(24px,4.2dvh,30px)] font-bold leading-[1.1] tracking-[-0.9px] text-white">
                לאן נעביר את הכסף?
              </h1>
              <div className="flex w-full shrink-0 items-center justify-center gap-5">
                <div className="h-px min-w-0 flex-1 bg-white/30" />
                <p className="shrink-0 whitespace-nowrap text-center font-rubik font-extrabold leading-[1.28] text-white">
                  <span className="text-[clamp(16px,2.8dvh,21px)] font-normal tracking-[-1.23px]">₪</span>
                  <span className="text-[clamp(28px,5dvh,40px)] tracking-[-2.4px]">{amountLabel}</span>
                </p>
                <div className="h-px min-w-0 flex-1 bg-white/30" />
              </div>

              <div className="flex w-full max-w-v03-content flex-col gap-[clamp(12px,2.5dvh,19px)] pb-2">
                <ParentRoleCard
                  label="לחסכון שלי"
                  subtitle={goalName}
                  imageSrc={CHILD_DEAL_REDEEM_ASSETS.jar}
                  imageAlt=""
                  selected={payoutChoice === 'save'}
                  dimmed={payoutChoice === 'cash'}
                  onSelect={() => setPayoutChoice('save')}
                />
                <ParentRoleCard
                  label="מזומן"
                  subtitle={
                    <span className="whitespace-pre">{'לקבל עכשיו \nאת הכסף'}</span>
                  }
                  imageSrc={CHILD_DEAL_REDEEM_ASSETS.wallet}
                  imageAlt=""
                  imageClassName="absolute inset-0 m-auto h-[82%] w-full object-contain"
                  selected={payoutChoice === 'cash'}
                  dimmed={payoutChoice === 'save'}
                  onSelect={() => setPayoutChoice('cash')}
                />
              </div>
            </div>

            <CtaBar>
              {payoutError ? (
                <p className="w-v03-content text-center font-simpler text-sm text-red-300">{payoutError}</p>
              ) : null}
              <button
                type="button"
                disabled={!payoutChoice || payoutBusy}
                className={`${
                  !payoutChoice || payoutBusy
                    ? CTA_DISABLED
                    : payoutChoice === 'save'
                      ? CTA_MINT
                      : CTA_WHITE
                } w-v03-content max-w-none`}
                style={{ minHeight: FUNNEL_CTA_HEIGHT_PX }}
                onClick={() => {
                  if (!payoutChoice || payoutBusy) return;
                  setPayoutError(null);
                  if (payoutChoice === 'cash') {
                    void publishPayout('cash').then((ok) => {
                      if (ok) go(10, 'enter');
                    });
                    return;
                  }
                  go(11, 'enter');
                }}
              >
                אישור
              </button>
            </CtaBar>
          </section>
        )}

        {/* 10 — Cash payout waiting */}
        {s === 10 && (
          <div className="deal-setup-loading-enter relative h-full min-h-0 flex-1">
            {preview ? (
              <button
                type="button"
                className="absolute inset-0 z-[11]"
                aria-label="המשך"
                onClick={() => go(FINAL_STEP, 'dissolve')}
              />
            ) : null}
            <FunnelRouteLoading
              headline={`מחכים ש${CHILD_DEAL_REDEEM_PARENT_LABEL} יאשר תשלום במזומן`}
              surface="dark"
              cover="funnel"
            />
          </div>
        )}

        {/* 11 — Savings loader (Figma 15391:94791) */}
        {s === 11 && (
          <section
            className={`relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#092125]`}
          >
            <SoftGlow />
            <BackChevron
              onClick={() => {
                if (roomId) void clearChildPayout(roomId).catch(() => {});
                go(9, 'back');
              }}
            />

            <div className="relative z-[1] mx-auto flex min-h-0 w-full max-w-[333px] flex-1 flex-col items-center px-v03-gutter pt-[clamp(24px,5dvh,38px)]">
              <div className="relative h-[clamp(140px,24dvh,195px)] w-[clamp(150px,26dvh,197px)] shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={CHILD_DEAL_REDEEM_ASSETS.doriSavings}
                  alt=""
                  width={167}
                  height={167}
                  className="absolute left-1/2 top-[8%] h-[clamp(100px,18dvh,167px)] w-[clamp(100px,18dvh,167px)] max-w-none -translate-x-1/2 object-contain"
                  draggable={false}
                />
                <div className="absolute bottom-0 left-0 flex w-full items-center justify-center rounded-[16px] bg-[#254851] px-[19px] py-2.5">
                  <p className="font-rubik text-[16px] font-semibold leading-[1.28] tracking-[-0.32px] text-white">
                    החסכון שלי
                  </p>
                </div>
              </div>

              <div className="mt-3 flex w-full shrink-0 items-center justify-center gap-5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/20">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={DEAL_REDEEM_ASSETS.edit}
                    alt=""
                    width={20}
                    height={20}
                    className="size-5 brightness-0 invert"
                    draggable={false}
                  />
                </span>
                <p className="font-rubik text-[clamp(24px,4dvh,30px)] font-extrabold leading-[1.1] tracking-[-0.9px] text-white">
                  {goalName}
                </p>
              </div>

              <div className="relative mt-5 flex min-h-0 w-full flex-1 items-center justify-center">
                <div className="redeem-savings-ring-enter relative z-[1] h-[clamp(160px,32dvh,235px)] w-[clamp(160px,32dvh,235px)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={CHILD_DEAL_REDEEM_ASSETS.savingsRing}
                    alt=""
                    width={235}
                    height={235}
                    className="absolute inset-0 h-full w-full"
                    draggable={false}
                  />
                  {/* Coin path stays in the top of the file so the stream rises above the ring. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={CHILD_DEAL_REDEEM_ASSETS.savingsCoin}
                    alt=""
                    width={331}
                    height={331}
                    className="pointer-events-none absolute left-1/2 top-1/2 z-[1] h-[141%] w-[141%] max-w-none -translate-x-1/2 -translate-y-1/2"
                    draggable={false}
                  />
                  <div className="absolute inset-0 z-[2] flex flex-col items-center justify-center gap-3">
                    <p className="redeem-savings-label-enter whitespace-nowrap font-rubik text-[clamp(14px,2.4dvh,17px)] font-normal leading-[1.2] tracking-[-0.34px] text-[#00FFB3]">
                      חסכתי עד עכשיו
                    </p>
                    <div className="redeem-savings-amount-enter flex flex-col items-center text-center">
                      <p className="whitespace-nowrap font-rubik font-extrabold leading-[1.1] text-white">
                        <span className="text-[clamp(16px,2.8dvh,21px)] font-normal tracking-[-0.62px]">₪</span>
                        <span className="text-[clamp(28px,5.5dvh,42px)] tracking-[-0.85px]">{ringAmountLabel}</span>
                      </p>
                      {goalOf != null ? (
                        <p className="whitespace-nowrap font-rubik text-[clamp(13px,2.2dvh,17px)] font-normal leading-[1.2] tracking-[-0.34px] text-[#97ABB1]">
                          {`מתוך ₪${formatGoalAmount(goalOf)}`}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <CtaBar>
              {payoutError ? (
                <p className="w-v03-content text-center font-simpler text-sm text-red-300">{payoutError}</p>
              ) : null}
              <button
                type="button"
                disabled={payoutBusy}
                className={`${CTA_WHITE} w-v03-content max-w-none disabled:opacity-50`}
                style={{ minHeight: FUNNEL_CTA_HEIGHT_PX }}
                onClick={() => {
                  if (payoutBusy) return;
                  void publishPayout('save').then((ok) => {
                    if (ok) go(FINAL_STEP, 'enter');
                  });
                }}
              >
                המשך
              </button>
            </CtaBar>
          </section>
        )}

        {/* 12 — Deal closed final (zero 15391:94792 · positive 15282:76728) */}
        {s === FINAL_STEP && (
          <section
            className={`relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#092125]`}
          >
            <div
              className="pointer-events-none absolute left-1/2 top-[-40px] z-0 h-[272px] w-[272px] -translate-x-1/2 rounded-full"
              style={{
                background: 'rgba(0, 255, 179, 0.9)',
                filter: 'blur(150px)',
              }}
              aria-hidden
            />
            <div className="relative z-[1] mx-auto flex min-h-0 w-full flex-1 flex-col items-center px-v03-gutter pt-[clamp(48px,9dvh,77px)]">
              <div className="flex w-full shrink-0 flex-col items-center gap-6">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={CHILD_DEAL_REDEEM_ASSETS.finalCheck}
                  alt=""
                  width={49}
                  height={49}
                  className="deal-setup-celebrate-check is-in h-[49px] w-[49px]"
                  draggable={false}
                />
                <div className="flex w-full flex-col items-center gap-1 text-center">
                  <h1 className="w-full font-rubik text-[clamp(28px,5dvh,36px)] font-bold leading-[1.1] tracking-[-1.08px] text-white">
                    {`כל הכבוד ${CHILD}!`}
                    <br />
                    מוכן לעוד דיל?
                  </h1>
                  <p className="w-full font-rubik text-[clamp(18px,3dvh,24px)] font-normal leading-[1.2] tracking-[-0.72px] text-[#ABBEC3]">
                    {zeroJar
                      ? `סגרנו את הדיל ${dealOrdinal}, עכשיו נחכה ש${CHILD_DEAL_REDEEM_PARENT_LABEL} יפתח את הדיל ${nextDealOrdinal}`
                      : `סגרנו את הדיל ${dealOrdinal} בהצלחה! ניפגש בוואטסאפ :)`}
                  </p>
                </div>
              </div>

              <div className="relative mt-[clamp(12px,3dvh,28px)] flex min-h-0 w-full flex-1 items-center justify-center">
                <div className="relative h-[clamp(200px,42dvh,324px)] w-[clamp(200px,42dvh,324px)]">
                  <video
                    ref={finalVideoRef}
                    src={CHILD_ONBOARDING_ASSETS.doriPhone}
                    muted
                    playsInline
                    preload="auto"
                    aria-hidden
                    className="redeem-final-hero absolute inset-0 h-full w-full object-contain"
                    style={{ opacity: finalHero === 'video' ? 1 : 0 }}
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={
                      zeroJar
                        ? CHILD_DEAL_REDEEM_ASSETS.doriFinalZero
                        : CHILD_DEAL_REDEEM_ASSETS.doriFinalPositive
                    }
                    alt=""
                    width={324}
                    height={324}
                    draggable={false}
                    className={`redeem-final-hero absolute inset-0 h-full w-full object-contain${
                      zeroJar ? '' : ' redeem-final-still'
                    }`}
                    style={{ opacity: finalHero === 'still' ? 1 : 0 }}
                  />
                </div>
              </div>
            </div>

            <CtaBar>
              <button
                type="button"
                className={`${CTA_OUTLINE} w-v03-content max-w-none`}
                style={{ minHeight: FUNNEL_CTA_HEIGHT_PX }}
                onClick={returnToWallet}
              >
                חזרה לארנק שלי
              </button>
            </CtaBar>
          </section>
        )}
            </>
  );

  return (
    <FunnelStepRoot fillViewport className="h-full bg-[#05161A]" aria-label="סגירת דיל - ילד">
      <div
        className="child-deal-redeem relative flex h-full min-h-0 w-full flex-col bg-[#05161A] text-white"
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
      </div>
    </FunnelStepRoot>
  );
}
