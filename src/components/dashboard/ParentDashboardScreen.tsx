'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type AnimationEvent,
} from 'react';
import nextDynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { DashboardFigmaBackground } from '@/components/dashboard/DashboardFigmaBackground';
import { DashboardTopBar } from '@/components/dashboard/DashboardTopBar';
import { DashboardHeaderMenu } from '@/components/dashboard/DashboardHeaderMenu';
import { DashboardEnter } from '@/components/dashboard/DashboardEnter';
import { DashboardDailyAverageCard } from '@/components/dashboard/DashboardDailyAverageCard';
import {
  DashboardChallengeBanner,
} from '@/components/dashboard/DashboardChallengeBanner';
import { DashboardQuickActions } from '@/components/dashboard/DashboardQuickActions';
import {
  DashboardContractImageCard,
  DashboardDealBadgeCard,
} from '@/components/dashboard/DashboardQuickActionCards';
import {
  DashboardCompletedDealsView,
  DashboardDealsSection,
} from '@/components/dashboard/DashboardDealsSection';
import { ChildCastleConfetti } from '@/components/onboarding/child/ChildCastleConfetti';
import { FunnelRouteLoading } from '@/components/onboarding/FunnelRouteLoading';
import {
  FunnelViewportProvider,
  type FunnelViewportMetrics,
} from '@/components/ui/FunnelViewportContext';
import { preloadSubscriptionHero } from '@/lib/onboarding/preloadSubscriptionHero';

import {
  PARENT_DASHBOARD_COLORS,
  PARENT_DASHBOARD_LAYOUT,
} from '@/constants/parent-dashboard-layout';
import {
  V03_CHALLENGE_SETUP_ASSETS,
  V03_CHALLENGE_SETUP_LAYOUT,
} from '@/constants/v03-challenge-layout';
import {
  canOpenParentChallengeSetup,
  deriveHourlyRate,
  deriveWeeklyBudget,
  estimatedDailyHoursFromDashboard,
  getRedemptionCountdownTarget,
  isParentChallengeSet,
} from '@/lib/challenge/v03DashboardChallenge';
import {
  persistParentChallengeSetup,
  storedSavingsGoal,
  type DealSetupWrite,
} from '@/lib/challenge/v03ChallengeFirestore';
import { storeDealBadge } from '@/lib/challenge/dealBadge';
import { updateChild } from '@/lib/api/children';
import { computeParentDailyAverageMetrics } from '@/lib/dashboard/parentDailyAverage';
import { getUserChallenges } from '@/lib/api/challenges';
import { resolveDashboardChildShareUrl } from '@/lib/api/bondingInvites';
import { getChildShareCardAccess } from '@/lib/api/shareCard';
import { loadImageBlob, shareImageFile } from '@/lib/share/shareImage';
import { generateChildUrl } from '@/utils/url-encoding';
import type { DashboardState, WeekDay } from '@/types/dashboard';
import type { FirestoreChallenge, WeeklyUpload } from '@/types/firestore';
import { onAuthStateChange } from '@/utils/auth';
import { isAdminEmail } from '@/lib/auth/adminPreview';
import { createContextLogger } from '@/utils/logger';
import { PLACEHOLDER_CHILD } from '@/constants/placeholder-child';

const TempDealSetupReviewFunnel = nextDynamic(
  () =>
    import('@/components/temp/TempDealSetupReviewFunnel').then((m) => ({
      default: m.TempDealSetupReviewFunnel,
    })),
  { ssr: false }
);
const TempDealRedeemFunnel = nextDynamic(
  () =>
    import('@/components/temp/TempDealRedeemFunnel').then((m) => ({
      default: m.TempDealRedeemFunnel,
    })),
  { ssr: false }
);
const DashboardSubscriptionOverlay = nextDynamic(
  () =>
    import('@/components/dashboard/DashboardSubscriptionOverlay').then((m) => ({
      default: m.DashboardSubscriptionOverlay,
    })),
  { ssr: false }
);

const logger = createContextLogger('ParentDashboard');

/** Re-show parent redemption card after dismiss without confirm. */
const PARENT_REDEMPTION_REOPEN_MS = 15_000;

type BeforeInstallPromptEventLike = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

let deferredPwaInstall: BeforeInstallPromptEventLike | null = null;
let pwaInstallListenerAttached = false;

function ensurePwaInstallListener() {
  if (typeof window === 'undefined' || pwaInstallListenerAttached) return;
  pwaInstallListenerAttached = true;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPwaInstall = event as BeforeInstallPromptEventLike;
  });
}

function isChildDashboardTokenUrl(url: string): boolean {
  try {
    const parsed = new URL(url, typeof window !== 'undefined' ? window.location.origin : 'https://joystie.local');
    return parsed.pathname === '/wallet' && Boolean(parsed.searchParams.get('token')?.trim());
  } catch {
    return false;
  }
}

type ParentDashboardScreenProps = {
  dashboardData: DashboardState;
  displayWeek: WeekDay[];
  totalWeeklyHours: number;
  weeklyUpload: WeeklyUpload | null;
  activeChallengeData: FirestoreChallenge | null;
  childShareUrl: string;
  noChallengeExists: boolean;
  /** Open subscription popup on load (e.g. after onboarding or failed checkout). */
  initialSubscriptionOpen?: boolean;
  /** Open challenge setup + confetti after successful Cardcom checkout. */
  initialChallengeSetupOpen?: boolean;
  /** Admin-only walkthrough query: deal-setup, deal-close. Child close has its own route. */
  adminPreview?: string | null;
  /** `?skipGame=1` on the deal-close preview. */
  skipGame?: boolean;
  challengeEnabled?: boolean;
  onRefresh: () => Promise<void>;
};

/** Direct /dashboard loader — fixed 100dvh (never funnel 812 canvas). */
export function DashboardLoadingState() {
  return <FunnelRouteLoading cover="viewport" />;
}

export function ParentDashboardScreen({
  dashboardData,
  displayWeek,
  weeklyUpload,
  childShareUrl,
  noChallengeExists,
  initialSubscriptionOpen = false,
  initialChallengeSetupOpen = false,
  adminPreview = null,
  skipGame = false,
  challengeEnabled = true,
  onRefresh,
}: ParentDashboardScreenProps) {
  const router = useRouter();
  const childName = dashboardData.child.name;

  const shareUrl = childShareUrl || '#';

  const [subscriptionOpen, setSubscriptionOpen] = useState(initialSubscriptionOpen);
  const [parentSetupOpen, setParentSetupOpen] = useState(false);
  /** Admin walkthrough — the setup overlay does not write a deal. */
  const [setupPreview, setSetupPreview] = useState(false);
  /** Admin walkthrough — close-deal funnels on top of this dashboard. Snake stays in the flow. */
  const [adminRedeem, setAdminRedeem] = useState<'parent' | null>(null);
  const [setupExiting, setSetupExiting] = useState(false);
  const setupHostRef = useRef<HTMLDivElement>(null);
  const [setupMetrics, setSetupMetrics] = useState<FunnelViewportMetrics | null>(null);
  const [showChallengeConfetti, setShowChallengeConfetti] = useState(false);
  // TODO: ParentRedemptionConfirmOverlay is never mounted. Live week summary is /deal-redeem. This flag only blocks a second auto-redirect.
  const [parentRedemptionOpen, setParentRedemptionOpen] = useState(false);
  const [redemptionDismissedAt, setRedemptionDismissedAt] = useState<number | null>(null);
  const [challengesHistory, setChallengesHistory] = useState<FirestoreChallenge[]>([]);
  const [completedDealsOpen, setCompletedDealsOpen] = useState(false);
  const [contractImageOpen, setContractImageOpen] = useState(false);
  const [contractImageUrl, setContractImageUrl] = useState<string | null>(null);
  const contractBlobRef = useRef<Blob | null>(null);
  const [dealBadgeOpen, setDealBadgeOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [pageVisible, setPageVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState === 'visible'
  );
  const parentRedemptionOpenRef = useRef(parentRedemptionOpen);
  parentRedemptionOpenRef.current = parentRedemptionOpen;

  const weeklyBudget = deriveWeeklyBudget(dashboardData.challenge);
  const hourlyRate = deriveHourlyRate(dashboardData.challenge);
  const estimatedDailyHours = estimatedDailyHoursFromDashboard(dashboardData);
  const dealSet = isParentChallengeSet(dashboardData.challenge, noChallengeExists);
  const canSetup = canOpenParentChallengeSetup(
    challengeEnabled,
    dashboardData.challenge,
    noChallengeExists
  );

  const countdownStart = dashboardData.challenge.startDate
    ? new Date(dashboardData.challenge.startDate)
    : null;
  const countdownTarget = getRedemptionCountdownTarget(dashboardData.challenge.startDate);
  const countdownDone = Boolean(countdownTarget) && now >= (countdownTarget?.getTime() ?? Infinity);
  const summaryMode = dealSet && countdownDone;

  const completedChallenges = useMemo(
    () =>
      challengesHistory.filter(
        (c) =>
          Boolean(c.redemptionAmount != null || c.redeemedAt) ||
          (!c.isActive && Boolean(c.startDate))
      ),
    [challengesHistory]
  );

  /** Live deal card — not during freemium, setup-empty, or week-summary CTA. */
  const showActiveDealCard = challengeEnabled && dealSet && !summaryMode;
  /** Paid, no active deal, never redeemed — first-deal hero. */
  const showFirstDealHero =
    challengeEnabled && canSetup && completedChallenges.length === 0 && !dealSet;
  /** Paid, no active deal, after at least one redemption. */
  const showEmptyActiveDeals =
    challengeEnabled && canSetup && completedChallenges.length > 0 && !dealSet;
  const showQuickActions = true;

  const metrics = useMemo(
    () =>
      computeParentDailyAverageMetrics({
        child: dashboardData.child,
        challenges: challengesHistory,
      }),
    [dashboardData.child, challengesHistory]
  );

  const reductionPercent =
    metrics.source === 'baseline' || metrics.weekOverWeekPercent === 0
      ? null
      : Math.abs(metrics.weekOverWeekPercent);

  // Flip to summary / redemption window when the countdown hits zero (no 1s polling).
  useEffect(() => {
    if (!countdownTarget) return;
    const remaining = countdownTarget.getTime() - Date.now();
    if (remaining <= 0) return;
    const id = window.setTimeout(() => setNow(Date.now()), remaining + 50);
    return () => window.clearTimeout(id);
  }, [countdownTarget]);

  useEffect(() => {
    const onVisibility = () => {
      setPageVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    const parentId = dashboardData.parent.id;
    if (!parentId) return;
    let cancelled = false;
    void getUserChallenges(parentId)
      .then((list) => {
        if (!cancelled) setChallengesHistory(list);
      })
      .catch((error) => logger.warn('Could not load challenge history:', error));
    return () => {
      cancelled = true;
    };
  }, [dashboardData.parent.id, dashboardData.activeChallengeId]);

  const resolveChildShareUrl = useCallback(async () => {
    const parentId = dashboardData.parent.id;
    const childId = dashboardData.child.id || undefined;
    if (!parentId) {
      return isChildDashboardTokenUrl(shareUrl) ? shareUrl : '';
    }
    try {
      const url = await resolveDashboardChildShareUrl({
        parentId,
        childId: childId || null,
      });
      if (isChildDashboardTokenUrl(url)) return url;
    } catch {
      // fall through to local token URL
    }
    if (isChildDashboardTokenUrl(shareUrl)) return shareUrl;
    return generateChildUrl(parentId, childId);
  }, [dashboardData.parent.id, dashboardData.child.id, shareUrl]);

  const handleCopyChildUrl = useCallback(async (): Promise<boolean> => {
    const url = await resolveChildShareUrl();
    if (!url || !isChildDashboardTokenUrl(url)) {
      return false;
    }
    try {
      await navigator.clipboard.writeText(url);
      return true;
    } catch {
      return false;
    }
  }, [resolveChildShareUrl]);

  const resolveContractImageUrl = useCallback(async (): Promise<string | null> => {
    const parentId = dashboardData.parent.id;
    if (!parentId) return null;
    try {
      let imageUrl = dashboardData.child.shareCardUrl || '';
      if (dashboardData.child.shareCardStored) {
        const access = await getChildShareCardAccess({
          parentId,
          childId: dashboardData.child.id || undefined,
        });
        imageUrl = access?.url || imageUrl;
      }
      return imageUrl || null;
    } catch (error) {
      logger.warn('Could not resolve contract image:', error);
      return null;
    }
  }, [
    dashboardData.parent.id,
    dashboardData.child.id,
    dashboardData.child.shareCardUrl,
    dashboardData.child.shareCardStored,
  ]);

  /** Prefetch agreement bytes so share stays inside the user-gesture window. */
  useEffect(() => {
    let cancelled = false;
    contractBlobRef.current = null;
    if (!dashboardData.child.shareCardStored && !dashboardData.child.shareCardUrl) {
      return;
    }
    void (async () => {
      try {
        const imageUrl = await resolveContractImageUrl();
        if (!imageUrl || cancelled) return;
        const blob = await loadImageBlob({ imageUrl });
        if (!cancelled) contractBlobRef.current = blob;
      } catch (error) {
        logger.warn('Contract image prefetch failed:', error);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    dashboardData.child.shareCardStored,
    dashboardData.child.shareCardUrl,
    dashboardData.child.id,
    resolveContractImageUrl,
  ]);

  const handleViewContract = useCallback(async () => {
    const imageUrl = await resolveContractImageUrl();
    setContractImageUrl(imageUrl);
    setContractImageOpen(true);
  }, [resolveContractImageUrl]);

  const handleShareContract = useCallback(async () => {
    try {
      let blob = contractBlobRef.current;
      if (!blob) {
        const imageUrl = await resolveContractImageUrl();
        if (!imageUrl) {
          logger.warn('No contract image to share');
          return;
        }
        blob = await loadImageBlob({ imageUrl });
        contractBlobRef.current = blob;
      }
      await shareImageFile({
        imageBlob: blob,
        fileName: 'joystie-handshake.jpg',
        title: 'Joystie',
        text: 'החוזה שלנו ב- joystie.com',
      });
    } catch (error) {
      logger.warn('Contract share failed:', error);
    }
  }, [resolveContractImageUrl]);

  const handleAddToHome = useCallback(async (): Promise<boolean> => {
    ensurePwaInstallListener();
    if (deferredPwaInstall) {
      try {
        await deferredPwaInstall.prompt();
        const choice = await deferredPwaInstall.userChoice;
        deferredPwaInstall = null;
        return choice.outcome === 'accepted';
      } catch {
        return false;
      }
    }

    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({
          title: 'Joystie',
          text: 'הוסיפו את ג׳ויסטי למסך הבית',
          url: window.location.origin,
        });
        return true;
      }
    } catch {
      // dismissed
    }
    return false;
  }, []);

  useEffect(() => {
    ensurePwaInstallListener();
  }, []);

  const tryOpenParentRedemption = useCallback(() => {
    if (!challengeEnabled || !countdownDone || !pageVisible) return;
    if (weeklyUpload?.status !== 'pending') return;
    if (parentRedemptionOpenRef.current) return;
    if (
      redemptionDismissedAt != null &&
      Date.now() - redemptionDismissedAt < PARENT_REDEMPTION_REOPEN_MS
    ) {
      return;
    }
    parentRedemptionOpenRef.current = true;
    router.push('/deal-redeem');
  }, [
    challengeEnabled,
    countdownDone,
    pageVisible,
    weeklyUpload?.status,
    redemptionDismissedAt,
    router,
  ]);

  useEffect(() => {
    tryOpenParentRedemption();
  }, [tryOpenParentRedemption]);

  // After dismiss without confirm — reopen in 15s while still pending.
  useEffect(() => {
    if (redemptionDismissedAt == null) return;
    if (!challengeEnabled || !countdownDone) return;
    if (weeklyUpload?.status !== 'pending') return;
    const wait = Math.max(
      0,
      PARENT_REDEMPTION_REOPEN_MS - (Date.now() - redemptionDismissedAt)
    );
    const id = window.setTimeout(() => {
      setRedemptionDismissedAt(null);
    }, wait);
    return () => window.clearTimeout(id);
  }, [
    redemptionDismissedAt,
    challengeEnabled,
    countdownDone,
    weeklyUpload?.status,
  ]);

  const openParentSetup = () => {
    setSetupExiting(false);
    setSetupPreview(false);
    setAdminRedeem(null);
    setParentSetupOpen(true);
  };

  const dismissParentSetup = () => {
    setSetupExiting(true);
    if (setupPreview) router.replace('/dashboard', { scroll: false });
  };

  const previewHostOpen = parentSetupOpen || adminRedeem !== null;

  const finishParentSetupExit = (event: AnimationEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (!setupExiting) return;
    setParentSetupOpen(false);
    setSetupPreview(false);
    setAdminRedeem(null);
    setSetupExiting(false);
    setSetupMetrics(null);
  };

  const dismissPreviewHost = () => {
    setSetupExiting(true);
    router.replace('/dashboard', { scroll: false });
  };

  const appliedAdminPreview = useRef<string | null>(null);

  useEffect(() => {
    const preview = adminPreview;
    if (preview !== 'deal-setup' && preview !== 'deal-close') {
      appliedAdminPreview.current = null;
      return undefined;
    }
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    void onAuthStateChange((user) => {
      if (cancelled) return;
      if (!isAdminEmail(user?.email)) return;
      if (appliedAdminPreview.current === preview) return;
      appliedAdminPreview.current = preview;
      setSetupExiting(false);
      if (preview === 'deal-setup') {
        setAdminRedeem(null);
        setSetupPreview(true);
        setParentSetupOpen(true);
        return;
      }
      setParentSetupOpen(false);
      setSetupPreview(false);
      setAdminRedeem('parent');
    }).then((stop) => {
      unsubscribe = stop;
    });
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [adminPreview]);

  useLayoutEffect(() => {
    if (!previewHostOpen) return undefined;
    const el = setupHostRef.current;
    if (!el) return undefined;
    const measure = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;
      if (width <= 0 || height <= 0) return;
      el.style.setProperty('--v03-screen-width', `${width}px`);
      el.style.setProperty('--v03-content-width', `${Math.max(width - 48, 0)}px`);
      setSetupMetrics({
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
  }, [previewHostOpen]);

  const handleBannerClick = () => {
    if (!challengeEnabled) {
      setSubscriptionOpen(true);
      return;
    }
    if (canSetup) {
      openParentSetup();
      return;
    }
    // Week-summary banner — open parent redemption / week summary.
    if (countdownDone) {
      router.push('/deal-redeem');
    }
  };

  /** Quick-action create deal — setup, or the subscription gate when unpaid. */
  const handleCreateDeal = () => {
    if (!challengeEnabled) {
      setSubscriptionOpen(true);
      return;
    }
    openParentSetup();
  };

  const handleDealSetupCreate = useCallback(
    async (draft: {
      baselineHours: number;
      targetHours: number;
      weeklyBudget: number;
      hourlyRate: number;
    }) => {
      const parentId = dashboardData.parent.id;
      if (!parentId) return;
      const { allocateChallengeId } = await import('@/lib/api/challenges');
      const dealId = await allocateChallengeId();
      const storagePath = await storeDealBadge({
        parentId,
        dealId,
        childName: dashboardData.child.name || 'דיל',
        weeklyBudget: draft.weeklyBudget,
        targetHours: draft.targetHours,
        hourlyRate: draft.hourlyRate,
      });
      const result: DealSetupWrite = {
        weeklyBudget: draft.weeklyBudget,
        hourlyRate: draft.hourlyRate,
        estimatedDailyHours: draft.baselineHours,
        projectedRemaining: 0,
        startDateIso: new Date().toISOString(),
        redemptionOpenIso: new Date().toISOString(),
        targetDailyHours: draft.targetHours,
        baselineDailyHours: draft.baselineHours,
        challengeId: dealId,
        badge: { storagePath, createdAt: new Date().toISOString() },
      };
      await persistParentChallengeSetup(parentId, dashboardData.child.id || undefined, result);
      const device =
        typeof sessionStorage !== 'undefined'
          ? sessionStorage.getItem('onboardingChildDeviceType')
          : null;
      if ((device === 'ios' || device === 'android') && dashboardData.child.id) {
        await updateChild(dashboardData.child.id, { deviceType: device }, parentId);
      }
      await onRefresh();
    },
    [dashboardData.parent.id, dashboardData.child.id, dashboardData.child.name, onRefresh]
  );

  useEffect(() => {
    preloadSubscriptionHero();
  }, []);

  useEffect(() => {
    if (initialSubscriptionOpen) setSubscriptionOpen(true);
  }, [initialSubscriptionOpen]);

  useEffect(() => {
    if (!initialChallengeSetupOpen) return;
    openParentSetup();
    setShowChallengeConfetti(true);
    const timer = window.setTimeout(
      () => setShowChallengeConfetti(false),
      V03_CHALLENGE_SETUP_LAYOUT.celebrationMs
    );
    return () => window.clearTimeout(timer);
  }, [initialChallengeSetupOpen]);

  const closeSubscription = () => setSubscriptionOpen(false);

  const topBarBalance = dealSet ? weeklyBudget : dashboardData.weeklyTotals?.coinsEarned ?? 0;
  const displayChildName = childName || PLACEHOLDER_CHILD.name;

  return (
    <div
      className="absolute inset-0 flex h-full w-full min-w-0 max-w-none flex-col overflow-hidden"
      style={{ background: PARENT_DASHBOARD_COLORS.canvas }}
      dir="rtl"
      data-v03-dashboard-screen
    >
      <DashboardEnter variant="fade" index={0} className="pointer-events-none absolute inset-x-0 top-0 z-20">
        <div className="pointer-events-auto">
          <DashboardTopBar
            balance={topBarBalance}
            menuSlot={<DashboardHeaderMenu variant="parent" />}
          />
        </div>
      </DashboardEnter>

      {/* One scroll surface — background + cards move together. */}
      <div
        data-dashboard-scroll
        className="absolute inset-0 overflow-x-hidden overflow-y-auto overscroll-y-none v03-scroll-hidden"
      >
        <div className="relative min-h-full w-full max-w-[100vw] pb-10">
          <DashboardFigmaBackground mode="embedded" />

          <DashboardEnter
            variant="frame"
            index={0}
            className="relative z-[2] mx-auto flex h-auto w-full max-w-full flex-col items-center"
          >
            <div
              className="flex w-full max-w-full flex-col items-center"
              style={{
                gap: PARENT_DASHBOARD_LAYOUT.contentGap,
                paddingTop: PARENT_DASHBOARD_LAYOUT.contentTop,
                paddingInline: PARENT_DASHBOARD_LAYOUT.gutter,
              }}
            >
              {completedDealsOpen ? (
                <DashboardEnter index={1} className="w-full">
                  <DashboardCompletedDealsView
                    childName={displayChildName}
                    challenges={completedChallenges}
                    onBack={() => setCompletedDealsOpen(false)}
                  />
                </DashboardEnter>
              ) : (
                <>
                  <div
                    className="flex w-full flex-col items-center"
                    style={{ gap: PARENT_DASHBOARD_LAYOUT.frame1Gap }}
                  >
                    <DashboardEnter index={1} className="w-full">
                      <DashboardDailyAverageCard
                        childName={displayChildName}
                        week={displayWeek}
                        averageMinutes={metrics.averageMinutes}
                        weekOverWeekPercent={metrics.weekOverWeekPercent}
                        withDori={showActiveDealCard}
                      />
                    </DashboardEnter>

                    {!challengeEnabled ? (
                      <DashboardEnter index={2} className="w-full">
                        <DashboardChallengeBanner
                          childName={displayChildName}
                          reductionPercent={reductionPercent}
                          onClick={handleBannerClick}
                          dealActive={false}
                        />
                      </DashboardEnter>
                    ) : null}

                    {showFirstDealHero ? (
                      <DashboardEnter index={2} className="w-full">
                        <DashboardChallengeBanner
                          childName={displayChildName}
                          reductionPercent={reductionPercent}
                          headline={`להתחלת הדיל הראשון עם ${displayChildName} >>`}
                          onClick={handleBannerClick}
                        />
                      </DashboardEnter>
                    ) : null}

                    {showActiveDealCard || showEmptyActiveDeals ? (
                      <DashboardEnter index={2} className="w-full">
                        <DashboardDealsSection
                          childName={displayChildName}
                          reductionPercent={reductionPercent}
                          activeChallenge={
                            showActiveDealCard
                              ? {
                                  startDate: dashboardData.challenge.startDate,
                                  challengeDays: dashboardData.challenge.challengeDays,
                                  weeklyBudget,
                                  hourlyRate,
                                }
                              : null
                          }
                          completedChallenges={completedChallenges}
                          showEmptyActiveCta={showEmptyActiveDeals}
                          onCreateDeal={handleCreateDeal}
                          onOpenCompleted={() => setCompletedDealsOpen(true)}
                        />
                      </DashboardEnter>
                    ) : null}

                    {summaryMode ? (
                      <DashboardEnter index={2} className="w-full">
                        <DashboardChallengeBanner
                          childName={displayChildName}
                          reductionPercent={reductionPercent}
                          onClick={handleBannerClick}
                          dealActive
                          countdownTarget={countdownTarget}
                          countdownStart={countdownStart}
                          summaryMode
                        />
                      </DashboardEnter>
                    ) : null}
                  </div>

                  {showQuickActions ? (
                    <DashboardEnter index={3} className="w-full">
                      {/* TODO: יצירת דיל מסך חדש duplicates the deal banner, which already opens setup or the paywall. */}
                      <DashboardQuickActions
                        childName={displayChildName}
                        showCreateDeal
                        onCreateDeal={handleCreateDeal}
                        onCopyWalletLink={handleCopyChildUrl}
                        onShareContract={() => void handleShareContract()}
                        onViewContract={() => void handleViewContract()}
                        onViewDealBadge={
                          dealSet ? () => setDealBadgeOpen(true) : undefined
                        }
                        onAddToHome={handleAddToHome}
                      />
                    </DashboardEnter>
                  ) : null}

                </>
              )}
            </div>
          </DashboardEnter>
        </div>
      </div>

      {previewHostOpen ? (
        <div
          ref={setupHostRef}
          data-v03-funnel
          className={`absolute inset-0 z-[70] h-full overflow-hidden bg-[#05161A] ${
            setupExiting ? 'deal-setup-host-out' : 'deal-setup-host-in'
          }`}
          onAnimationEnd={finishParentSetupExit}
        >
          {setupMetrics ? (
            <FunnelViewportProvider
              isDesktop={false}
              metrics={setupMetrics}
              layoutReady
            >
              <div data-v03-funnel-canvas className="relative h-full w-full min-h-0">
                {adminRedeem === 'parent' ? (
                  <TempDealRedeemFunnel
                    parentId={dashboardData.parent.id || null}
                    childName={displayChildName}
                    savingsGoal={storedSavingsGoal(dashboardData.challenge).name}
                    savingsGoalAmount={storedSavingsGoal(dashboardData.challenge).amount}
                    startAtInvite
                    skipGame={skipGame}
                    onDismiss={dismissPreviewHost}
                  />
                ) : (
                  <TempDealSetupReviewFunnel
                    childName={displayChildName}
                    initialBaselineHours={estimatedDailyHours}
                    onDismiss={dismissParentSetup}
                    onCreateDeal={setupPreview ? undefined : handleDealSetupCreate}
                  />
                )}
              </div>
            </FunnelViewportProvider>
          ) : null}
        </div>
      ) : null}

      {showChallengeConfetti ? (
        <div
          className="pointer-events-none absolute inset-0 z-[65] flex items-start justify-center pt-[72px]"
          aria-hidden
        >
          <div
            style={{
              width: V03_CHALLENGE_SETUP_LAYOUT.confettiSize,
              height: V03_CHALLENGE_SETUP_LAYOUT.confettiSize,
            }}
          >
            <ChildCastleConfetti
              src={V03_CHALLENGE_SETUP_ASSETS.confetti}
              className="size-full"
            />
          </div>
        </div>
      ) : null}

      {subscriptionOpen ? (
        <DashboardSubscriptionOverlay visible onClose={closeSubscription} />
      ) : null}

      <DashboardContractImageCard
        visible={contractImageOpen}
        imageUrl={contractImageUrl}
        childName={displayChildName}
        onClose={() => setContractImageOpen(false)}
      />

      <DashboardDealBadgeCard
        visible={dealBadgeOpen}
        childName={displayChildName}
        weeklyBudget={weeklyBudget}
        targetHours={
          dashboardData.challenge.targetDailyHours ??
          dashboardData.challenge.dailyScreenTimeGoal ??
          estimatedDailyHours
        }
        hourlyRate={hourlyRate}
        onClose={() => setDealBadgeOpen(false)}
      />
    </div>
  );
}
