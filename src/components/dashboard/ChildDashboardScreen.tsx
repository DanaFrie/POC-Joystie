'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { DashboardFigmaBackground } from '@/components/dashboard/DashboardFigmaBackground';
import { DashboardTopBar } from '@/components/dashboard/DashboardTopBar';
import { DashboardHeaderMenu } from '@/components/dashboard/DashboardHeaderMenu';
import { DashboardEnter } from '@/components/dashboard/DashboardEnter';
import { formatCountdown } from '@/components/dashboard/DashboardScreenTimeRing';
import { DashboardSavingsCard } from '@/components/dashboard/DashboardSavingsCard';
import { DashboardQuickActions } from '@/components/dashboard/DashboardQuickActions';
import {
  DashboardContractImageCard,
} from '@/components/dashboard/DashboardQuickActionCards';
import { ChildDashboardNonPaidOverlay } from '@/components/dashboard/ChildDashboardNonPaidOverlay';
import { ChildRedeemWaitingOverlay } from '@/components/dashboard/ChildRedeemWaitingOverlay';

import {
  DashboardChildDealCountdown,
  DashboardChildDealEndedBanner,
  DashboardChildGreeting,
  DashboardChildStartCta,
  DashboardChildWeeklyScreenTimeCard,
} from '@/components/dashboard/DashboardChildSections';
import { CHILD_DASHBOARD_LAYOUT } from '@/constants/child-dashboard-layout';
import { PARENT_DASHBOARD_COLORS } from '@/constants/parent-dashboard-layout';
import {
  canOpenChildRedemption,
  deriveHourlyRate,
  deriveWeeklyBudget,
  getRedemptionCountdownTarget,
  isV03DealLive,
  parentLabelFromGender,
  parentWalletGateHeadline,
} from '@/lib/challenge/v03DashboardChallenge';
import { remainingAfterDayMinutes } from '@/lib/challenge/v03ChallengeMath';
import type { DashboardState, WeekDay } from '@/types/dashboard';
import { getChildShareCardAccess } from '@/lib/api/shareCard';
import {
  canSignOutAndroidApp,
  isJoystieAndroidApp,
  openAndroidAppSync,
  signOutAndroidApp,
} from '@/lib/app/joystieAndroidApp';
import { createContextLogger } from '@/utils/logger';
import { PLACEHOLDER_CHILD } from '@/constants/placeholder-child';

const logger = createContextLogger('ChildDashboard');

const WEEKLY_DEAL_CLOSE_LABEL = 'סגירת הדיל השבועי';

type ChildDashPhase = 'beforePayment' | 'running' | 'redeem' | 'betweenDeals';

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

type ChildDashboardScreenProps = {
  dashboardData: DashboardState;
  noChallengeExists: boolean;
  challengeEnabled: boolean;
  onRefresh: () => Promise<void>;
  /** Present when opened via ?token= or parent session (optional UI hint). */
  accessMode?: 'token' | 'parent';
  /** Child dashboard URL token — required for private share-card access without parent Auth. */
  dashboardToken?: string | null;
};

function resolveParentGender(
  gender: DashboardState['parent']['gender']
): 'male' | 'female' {
  return gender === 'female' ? 'female' : 'male';
}

function sundayIndexFromDayName(name: string): number | null {
  const letter = name.replace(/[׳'"]/g, '').charAt(0);
  const idx = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'].indexOf(letter);
  return idx >= 0 ? idx : null;
}

function minutesBySundayIndexFromWeek(week: WeekDay[]): number[] {
  const out = [0, 0, 0, 0, 0, 0, 0];
  for (const day of week) {
    const idx = sundayIndexFromDayName(day.dayName);
    if (idx == null) continue;
    out[idx] = Math.round(day.screenTimeMinutes ?? day.screenTimeUsed * 60);
  }
  return out;
}

export function ChildDashboardScreen({
  dashboardData,
  noChallengeExists,
  challengeEnabled,
  onRefresh: _onRefresh,
  accessMode: _accessMode,
  dashboardToken = null,
}: ChildDashboardScreenProps) {
  const router = useRouter();
  const childName = dashboardData.child.name || PLACEHOLDER_CHILD.name;
  const comeBackVerb = dashboardData.child.gender === 'girl' ? 'חזרי' : 'חזור';
  const parentGender = resolveParentGender(dashboardData.parent.gender);
  const parentLabel = parentLabelFromGender(parentGender);
  const gateHeadline = parentWalletGateHeadline(parentGender);
  const weeklyEarned = dashboardData.weeklyTotals?.coinsEarned ?? 0;

  const { challenge, challengeNotStarted } = dashboardData;
  const [gateVisible, setGateVisible] = useState(false);
  const [redeemWaitOpen, setRedeemWaitOpen] = useState(false);
  const [redeemChecking, setRedeemChecking] = useState(false);
  const redeemCheckingRef = useRef(false);
  const [now, setNow] = useState(() => Date.now());
  const [contractImageOpen, setContractImageOpen] = useState(false);
  const [contractImageUrl, setContractImageUrl] = useState<string | null>(null);

  const beforePayment = !challengeEnabled;

  const weeklyBudget = deriveWeeklyBudget(challenge);
  const hourlyRate = deriveHourlyRate(challenge);
  const dealLive = isV03DealLive(challengeEnabled, challenge, challengeNotStarted);
  const parentDealPending = false;
  const redemptionOpen =
    dashboardData.weeklyUpload?.status !== 'approved' &&
    canOpenChildRedemption(challengeEnabled, challenge, null, new Date(now));

  const phase: ChildDashPhase = beforePayment
    ? 'beforePayment'
    : parentDealPending
      ? 'betweenDeals'
      : redemptionOpen
        ? 'redeem'
        : dealLive
          ? 'running'
          : 'betweenDeals';

  const ctaEnabled = phase === 'redeem';

  const countdownStart = challenge.startDate ? new Date(challenge.startDate) : null;
  const countdownTarget = getRedemptionCountdownTarget(challenge.startDate);
  const showCountdown = phase === 'running' && Boolean(countdownTarget && countdownStart);
  const countdown = formatCountdown(
    countdownTarget ? countdownTarget.getTime() - now : 0
  );

  const weekMinutes = useMemo(
    () => minutesBySundayIndexFromWeek(dashboardData.week ?? []),
    [dashboardData.week]
  );
  const targetHours = challenge.targetDailyHours ?? challenge.dailyScreenTimeGoal ?? 0;
  const lastEarned = weekMinutes.some((minutes) => minutes > 0)
    ? remainingAfterDayMinutes(weeklyBudget, hourlyRate, targetHours, weekMinutes)
    : weeklyEarned;
  const showLastWeekCard =
    phase === 'betweenDeals' &&
    !parentDealPending &&
    (lastEarned > 0 || weekMinutes.some((minutes) => minutes > 0));

  const keptMoney =
    (dashboardData.child.cashBalance ?? 0) + (dashboardData.child.earnsBalance ?? 0);
  const cardBalance = keptMoney;

  useEffect(() => {
    if (!showCountdown) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [showCountdown]);

  const [inAndroidApp, setInAndroidApp] = useState(false);
  const [appCanSignOut, setAppCanSignOut] = useState(false);

  useEffect(() => {
    ensurePwaInstallListener();
    setInAndroidApp(isJoystieAndroidApp());
    setAppCanSignOut(canSignOutAndroidApp());
  }, []);

  const handleStartCta = async () => {
    if (!challengeEnabled) {
      setGateVisible(true);
      return;
    }
    if (!ctaEnabled || !redemptionOpen || redeemCheckingRef.current) return;

    const challengeId = dashboardData.activeChallengeId;
    redeemCheckingRef.current = true;
    setRedeemChecking(true);
    try {
      if (!challengeId) {
        setRedeemWaitOpen(true);
        return;
      }
      const { getChallenge } = await import('@/lib/api/challenges');
      const deal = await getChallenge(challengeId, false);
      const minutes = deal?.weeklyUpload?.processedData?.screenTimeMinutes;
      const perDay = deal?.weeklyUpload?.processedData?.minutesPerDay;
      const hasTotal = typeof minutes === 'number' && Number.isFinite(minutes);
      const hasDays =
        perDay != null &&
        Object.values(perDay).some((value) => typeof value === 'number' && Number.isFinite(value));
      if (!hasTotal && !hasDays) {
        setRedeemWaitOpen(true);
        return;
      }
      const query = dashboardToken ? `?token=${encodeURIComponent(dashboardToken)}` : '';
      router.push(`/child/deal-redeem${query}`);
    } catch (error) {
      logger.warn('Could not read weekly screen time:', error);
      setRedeemWaitOpen(true);
    } finally {
      redeemCheckingRef.current = false;
      setRedeemChecking(false);
    }
  };

  const handleCardClick = () => {
    if (beforePayment) setGateVisible(true);
  };

  const resolveContractImageUrl = useCallback(async (): Promise<string | null> => {
    const parentId = dashboardData.parent.id;
    if (!parentId) return dashboardData.child.shareCardUrl || null;
    try {
      let imageUrl = dashboardData.child.shareCardUrl || '';
      if (dashboardData.child.shareCardStored) {
        const access = await getChildShareCardAccess({
          parentId,
          childId: dashboardData.child.id || undefined,
          dashboardToken,
        });
        imageUrl = access?.url || imageUrl;
      }
      return imageUrl || null;
    } catch (error) {
      logger.warn('Could not resolve contract image:', error);
      return dashboardData.child.shareCardUrl || null;
    }
  }, [
    dashboardData.parent.id,
    dashboardData.child.id,
    dashboardData.child.shareCardUrl,
    dashboardData.child.shareCardStored,
    dashboardToken,
  ]);

  const handleViewContract = useCallback(async () => {
    const imageUrl = await resolveContractImageUrl();
    setContractImageUrl(imageUrl);
    setContractImageOpen(true);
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

  const greetingVariant =
    phase === 'running'
      ? 'running'
      : phase === 'redeem'
        ? 'redeem'
        : showLastWeekCard
          ? 'earned'
          : 'beforePayment';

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
            balance={dealLive ? weeklyBudget : 0}
            walletSide="end"
            menuSlot={
              <DashboardHeaderMenu
                variant="child"
                onSignOut={appCanSignOut ? signOutAndroidApp : undefined}
              />
            }
          />
        </div>
      </DashboardEnter>

      <div
        data-dashboard-scroll
        className="absolute inset-0 overflow-x-hidden overflow-y-auto overscroll-y-none v03-scroll-hidden"
      >
        <div
          className="relative min-h-full w-full max-w-[100vw]"
          style={{ paddingBottom: 'calc(40px + env(safe-area-inset-bottom, 0px))' }}
        >
          <DashboardFigmaBackground mode="embedded" />

          <DashboardEnter
            variant="frame"
            index={0}
            className="relative z-[2] mx-auto flex h-auto w-full max-w-full flex-col items-center"
          >
            <div
              className="flex w-full max-w-full flex-col items-center"
              style={{
                width: '100%',
                maxWidth: '100%',
                gap: CHILD_DASHBOARD_LAYOUT.contentGap,
                paddingTop: CHILD_DASHBOARD_LAYOUT.contentTop,
                paddingInline: 24,
              }}
            >
              <DashboardEnter index={1} className="w-full">
                <DashboardSavingsCard
                  balance={cardBalance}
                  dimmed={false}
                  variant="child"
                  onClick={beforePayment ? handleCardClick : undefined}
                />
              </DashboardEnter>

              {phase === 'beforePayment' ? (
                <DashboardEnter index={2} className="w-full">
                  {/* TODO: Disabled, so it never opens the gate. The savings card is the control that does. */}
                  <DashboardChildStartCta
                    onClick={handleStartCta}
                    label="התחלת דיל"
                    disabled
                    waitingCaption={gateHeadline}
                  />
                </DashboardEnter>
              ) : null}

              {phase === 'running' ? (
                <DashboardEnter index={2} className="flex w-full flex-col items-center gap-[15px]">
                  <DashboardChildDealCountdown
                    days={countdown.days}
                    hours={countdown.hours}
                    minutes={countdown.minutes}
                    seconds={countdown.seconds}
                  />
                  {/* TODO: Disabled on purpose while the deal is running. Redeem window is the live path. */}
                  <DashboardChildStartCta
                    label={WEEKLY_DEAL_CLOSE_LABEL}
                    disabled
                    waitingIcon={false}
                    waitingCaption={`${childName}, ${comeBackVerb} הנה בסוף השבוע לתעד את זמן המסך!`}
                  />
                </DashboardEnter>
              ) : null}

              {phase === 'redeem' ? (
                <DashboardEnter index={2} className="flex w-full flex-col items-center gap-[15px]">
                  <DashboardChildDealEndedBanner />
                  <DashboardChildStartCta
                    onClick={handleStartCta}
                    label={redeemChecking ? 'בבדיקה...' : WEEKLY_DEAL_CLOSE_LABEL}
                    disabled={redeemChecking}
                    waitingIcon={false}
                    waitingCaption={`${childName}, הגיע הזמן לתעד את זמן המסך!`}
                  />
                </DashboardEnter>
              ) : null}

              {showLastWeekCard ? (
                <DashboardEnter index={2} className="w-full">
                  <DashboardChildWeeklyScreenTimeCard
                    minutesBySundayIndex={weekMinutes}
                    remaining={lastEarned}
                    weeklyBudget={weeklyBudget}
                  />
                </DashboardEnter>
              ) : null}

              <DashboardEnter index={4} className="w-full overflow-visible">
                <DashboardChildGreeting
                  childName={childName}
                  variant={greetingVariant}
                  daysRemaining={countdown.days}
                  earnedAmount={lastEarned}
                />
              </DashboardEnter>

              <DashboardEnter index={5} className="w-full">
                <DashboardQuickActions
                  variant="child"
                  childName={childName}
                  parentLabel={parentLabel}
                  onViewContract={() => void handleViewContract()}
                  onAddToHome={handleAddToHome}
                  onSyncScreenTime={inAndroidApp ? openAndroidAppSync : undefined}
                />
              </DashboardEnter>
            </div>
          </DashboardEnter>
        </div>
      </div>

      <ChildDashboardNonPaidOverlay
        visible={gateVisible}
        headline={gateHeadline}
        onDismiss={() => setGateVisible(false)}
      />

      <ChildRedeemWaitingOverlay
        visible={redeemWaitOpen}
        parentLabel={parentLabel}
        onDismiss={() => setRedeemWaitOpen(false)}
      />

      <DashboardContractImageCard
        visible={contractImageOpen}
        imageUrl={contractImageUrl}
        childName={parentLabel}
        onClose={() => setContractImageOpen(false)}
      />
    </div>
  );
}
