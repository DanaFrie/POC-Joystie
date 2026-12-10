'use client';

import { Suspense, useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  DashboardLoadingState,
  ParentDashboardScreen,
} from '@/components/dashboard/ParentDashboardScreen';
import type { DashboardState, WeekDay } from '@/types/dashboard';
import type { WeeklyUpload } from '@/types/firestore';
import { useDashboardSubscribeMode } from '@/hooks/useDashboardSubscribeMode';
import { isLoggedIn, updateLastActivity, getSession } from '@/utils/session';
import { getDashboardData, loadDashboardDataShared, mergeWeekWithWeeklyUpload, readPrefetchedDashboard, clearPrefetchedDashboard } from '@/lib/api/dashboard';
import { getActiveChallenge } from '@/lib/api/challenges';
import type { FirestoreChallenge } from '@/types/firestore';
import {
  isRedemptionOpen,
  redemptionOpenDateFromStart,
} from '@/lib/challenge/v03ChallengeMath';
import { clearStalePreviewState } from '@/lib/onboarding/finishParentOnboarding';
import { createContextLogger } from '@/utils/logger';
import { getFirestoreInstance } from '@/lib/firebase';
import { getCurrentUserId as getCurrentUserIdAsync, onAuthStateChange } from '@/utils/auth';
import {
  getSessionWaiterMode,
  hideSessionWaiter,
} from '@/lib/auth/sessionRouteWaiter';
import {
  adminLoginPath,
  isAdminEmail,
  normalizeAdminPreviewPath,
  rememberAdminPreviewReturn,
} from '@/lib/auth/adminPreview';
import {
  isParentDashboardStatePreview,
  parentDashboardPreview,
} from '@/lib/dashboard/parentDashboardPreview';

const logger = createContextLogger('Dashboard');

const emptyDashboardState: DashboardState = {
  parent: {
    name: '',
    id: '',
  },
  child: {
    name: '',
    id: '',
    gender: 'boy',
  },
  challenge: {
    selectedBudget: 0,
    weeklyBudget: 0,
    weekNumber: 0,
    startDate: '',
    isActive: false,
    challengeDays: 6,
  },
  today: {
    date: '',
    screenshotStatus: 'pending',
    screenTimeUsed: 0,
    screenTimeGoal: 0,
    coinsEarned: 0,
    coinsMaxPossible: 0,
    requiresApproval: false,
    uploadedAt: '',
    apps: [],
  },
  week: [],
  weeklyTotals: {
    coinsEarned: 0,
    coinsMaxPossible: 0,
    redemptionDate: '',
    redemptionDay: '',
  },
};

function calculateWeeklyScreenTime(week: WeekDay[]): number {
  return week.reduce((total, day) => total + day.screenTimeUsed, 0);
}

export default function DashboardPage() {
  return (
    <Suspense fallback={null}>
      <DashboardPageContent />
    </Suspense>
  );
}

function DashboardPageContent() {
  const [dashboardData, setDashboardData] = useState<DashboardState | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();
  const [openSubscription] = useState(() => searchParams?.get('subscription') === '1');
  const [openChallengeSetup] = useState(() => searchParams?.get('openChallenge') === '1');
  const { challengeEnabled } = useDashboardSubscribeMode();
  const hasLoadedRef = useRef(false);

  useEffect(() => {
    if (searchParams?.get('preview')) return;
    clearStalePreviewState();
  }, [searchParams]);

  useEffect(() => {
    if (searchParams?.get('subscription') !== '1' && searchParams?.get('openChallenge') !== '1') {
      return;
    }
    router.replace('/dashboard', { scroll: false });
  }, [searchParams, router]);

  const [childShareUrl, setChildShareUrl] = useState('');
  const [noChallengeExists, setNoChallengeExists] = useState(false);
  const [weeklyUpload, setWeeklyUpload] = useState<WeeklyUpload | null>(null);
  const [activeChallengeData, setActiveChallengeData] = useState<FirestoreChallenge | null>(null);
  const [adminPreviewReady, setAdminPreviewReady] = useState(false);

  useEffect(() => {
    let unsubscribe: (() => void) | null = null;

    const checkAuth = async () => {
      try {
        unsubscribe = await onAuthStateChange(async (user) => {
          const preview = searchParams?.get('preview');
          const previewReturn = preview
            ? normalizeAdminPreviewPath(`/dashboard?${searchParams?.toString() ?? ''}`)
            : null;
          if (!user) {
            logger.warn('User not authenticated, redirecting to login');
            setAdminPreviewReady(false);
            if (previewReturn) {
              rememberAdminPreviewReturn(previewReturn);
              router.replace(adminLoginPath());
              return;
            }
            router.push('/login');
            return;
          }
          if (previewReturn && !isAdminEmail(user.email)) {
            setAdminPreviewReady(false);
            rememberAdminPreviewReturn(previewReturn);
            router.replace(adminLoginPath());
            return;
          }
          setAdminPreviewReady(Boolean(previewReturn) && isAdminEmail(user.email));
          if (
            previewReturn &&
            previewReturn.startsWith('/child/deal-redeem')
          ) {
            router.replace(previewReturn);
            return;
          }
          updateLastActivity();
        });
      } catch (authError) {
        logger.error('Error checking auth state:', authError);
        if (!isLoggedIn()) {
          router.push('/login');
        }
      }
    };

    checkAuth();

    const handleActivity = () => updateLastActivity();
    window.addEventListener('mousedown', handleActivity);
    window.addEventListener('keydown', handleActivity);
    window.addEventListener('scroll', handleActivity);

    return () => {
      if (unsubscribe) unsubscribe();
      window.removeEventListener('mousedown', handleActivity);
      window.removeEventListener('keydown', handleActivity);
      window.removeEventListener('scroll', handleActivity);
    };
  }, [router, searchParams]);

  const previewQuery = searchParams?.get('preview') ?? null;
  const recognizedPreview = useMemo(() => {
    if (!previewQuery) return null;
    return normalizeAdminPreviewPath(`/dashboard?${searchParams?.toString() ?? ''}`);
  }, [previewQuery, searchParams]);
  const statePreview = useMemo(() => {
    if (!adminPreviewReady || !isParentDashboardStatePreview(previewQuery)) return null;
    return parentDashboardPreview(previewQuery);
  }, [adminPreviewReady, previewQuery]);

  useLayoutEffect(() => {
    if (recognizedPreview) return;
    const uid = getSession()?.userId;
    if (!uid || hasLoadedRef.current) return;
    const snap = readPrefetchedDashboard(uid);
    if (!snap) return;
    hasLoadedRef.current = true;
    setDashboardData(snap);
    setNoChallengeExists(!snap.challenge.isActive);
    setIsLoading(false);
    hideSessionWaiter();
  }, [recognizedPreview]);

  useEffect(() => {
    if (recognizedPreview && !adminPreviewReady) return;
    if (isParentDashboardStatePreview(previewQuery)) return;
    if (hasLoadedRef.current) return;

    const loadDashboardData = async () => {
      try {
        setIsLoading(true);
        setError(null);
        hasLoadedRef.current = true;

        const userId = await getCurrentUserIdAsync();
        if (!userId) {
          logger.warn('User ID not found, redirecting to login');
          router.push('/login');
          return;
        }

        const { getUser } = await import('@/lib/api/users');
        const dataPromise = loadDashboardDataShared(userId);
        const profile = await getUser(userId, true);
        if (!profile || profile.onboarding !== true) {
          logger.warn('Onboarding incomplete — redirecting to onboarding');
          router.replace('/onboarding');
          return;
        }

        const data = await dataPromise;

        if (data) {
          setDashboardData(data);
          setNoChallengeExists(!data.challenge.isActive);

          if (typeof window !== 'undefined') {
            localStorage.removeItem('challengeData');
          }

          void import('@/utils/analytics').then(({ logEventOnce, AnalyticsEvents }) => {
            void logEventOnce(
              `dashboard_reached:${userId}`,
              AnalyticsEvents.DASHBOARD_REACHED
            );
          });
        } else {
          setDashboardData({
            ...emptyDashboardState,
            parent: {
              name: profile.firstName || 'הורה',
              id: profile.id,
              gender: profile.gender,
            },
            child: {
              name: '',
              id: '',
              gender: 'boy',
            },
          });
          setNoChallengeExists(true);

          void import('@/utils/analytics').then(({ logEventOnce, AnalyticsEvents }) => {
            void logEventOnce(
              `dashboard_reached:${userId}`,
              AnalyticsEvents.DASHBOARD_REACHED
            );
          });
        }
      } catch (err: unknown) {
        logger.error('Error loading dashboard data:', err);
        const message = err instanceof Error ? err.message : String(err);
        if (message.includes('User ID not found') || message.includes('not authenticated')) {
          hideSessionWaiter();
          router.push('/login');
          return;
        }
        setError(message || 'שגיאה בטעינת נתוני הדשבורד. אנא רענן את הדף.');
        hasLoadedRef.current = false;
      } finally {
        setIsLoading(false);
        hideSessionWaiter();
      }
    };

    loadDashboardData();
  }, [router, recognizedPreview, adminPreviewReady, previewQuery]);

  useEffect(() => {
    if (recognizedPreview && !adminPreviewReady) return;
    if (statePreview) {
      setChildShareUrl('');
      return;
    }
    const generateUrls = async () => {
      try {
        const userId = await getCurrentUserIdAsync();
        if (!userId) {
          const base = typeof window !== 'undefined' ? window.location.origin : '';
          setChildShareUrl(`${base}/wallet`);
          return;
        }

        const { getUser } = await import('@/lib/api/users');
        const { resolveDashboardChildShareUrl } = await import('@/lib/api/bondingInvites');
        const profile = await getUser(userId, true);
        const url = await resolveDashboardChildShareUrl({
          parentId: userId,
          childId: dashboardData?.child.id || profile?.primaryChildId || null,
        });
        setChildShareUrl(url);
      } catch (urlError) {
        logger.error('Error generating URLs:', urlError);
        const base = typeof window !== 'undefined' ? window.location.origin : '';
        setChildShareUrl(`${base}/wallet`);
      }
    };

    if (isLoggedIn()) {
      void generateUrls();
    }
  }, [dashboardData?.child.id, statePreview, recognizedPreview, adminPreviewReady]);

  useEffect(() => {
    if (!statePreview || !adminPreviewReady) return;
    setDashboardData(statePreview.dashboard);
    setNoChallengeExists(statePreview.noChallengeExists);
    setWeeklyUpload(null);
    setActiveChallengeData(null);
    setIsLoading(false);
    setError(null);
    hasLoadedRef.current = true;
    hideSessionWaiter();
  }, [adminPreviewReady, statePreview]);

  useEffect(() => {
    if (statePreview) return;
    if (!dashboardData?.challenge?.startDate || !challengeEnabled) return;

    const startDate = new Date(dashboardData.challenge.startDate);
    let unsubscribe: (() => void) | null = null;
    let cancelled = false;
    let openTimer: number | null = null;

    const tearDown = () => {
      if (unsubscribe) {
        unsubscribe();
        unsubscribe = null;
      }
    };

    const setupWeeklyUploadListener = async () => {
      if (cancelled || document.visibilityState !== 'visible') return;
      if (!isRedemptionOpen(startDate)) return;

      try {
        const userId = await getCurrentUserIdAsync();
        if (!userId || cancelled) return;

        const challenge = await getActiveChallenge(userId);
        if (!challenge || cancelled) return;

        setActiveChallengeData(challenge);
        if (challenge.weeklyUpload) {
          setWeeklyUpload(challenge.weeklyUpload);
        }

        // Already subscribed to this challenge.
        if (unsubscribe) return;

        const { doc, onSnapshot } = await import('firebase/firestore');
        const db = await getFirestoreInstance();
        const challengeRef = doc(db, 'challenges', challenge.id);

        unsubscribe = onSnapshot(challengeRef, (snapshot) => {
          if (!snapshot.exists()) return;
          const data = snapshot.data() as FirestoreChallenge;
          setActiveChallengeData(data);
          setWeeklyUpload(data.weeklyUpload ?? null);
        });
      } catch (listenerError) {
        logger.error('Error setting up weekly upload listener:', listenerError);
      }
    };

    const scheduleUntilRedemptionOpen = () => {
      if (openTimer != null) {
        window.clearTimeout(openTimer);
        openTimer = null;
      }
      if (isRedemptionOpen(startDate)) {
        void setupWeeklyUploadListener();
        return;
      }
      const openAt = redemptionOpenDateFromStart(startDate).getTime();
      const wait = Math.max(50, openAt - Date.now() + 50);
      openTimer = window.setTimeout(() => {
        openTimer = null;
        void setupWeeklyUploadListener();
      }, wait);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        scheduleUntilRedemptionOpen();
      } else {
        tearDown();
        if (openTimer != null) {
          window.clearTimeout(openTimer);
          openTimer = null;
        }
      }
    };

    if (document.visibilityState === 'visible') {
      scheduleUntilRedemptionOpen();
    }
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      tearDown();
      if (openTimer != null) window.clearTimeout(openTimer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [dashboardData?.challenge?.startDate, challengeEnabled, statePreview]);

  const refreshDashboard = useCallback(async () => {
    if (statePreview) return;
    try {
      const userId = await getCurrentUserIdAsync();
      if (!userId) return;
      const { dataCache, cacheKeys } = await import('@/utils/data-cache');
      dataCache.invalidate(cacheKeys.dashboard(userId));
      clearPrefetchedDashboard();
      const updatedData = await getDashboardData(userId, false);
      if (updatedData) {
        setDashboardData(updatedData);
        setNoChallengeExists(!updatedData.challenge.isActive);
      }
      const challenge = await getActiveChallenge(userId, false);
      if (challenge) {
        setActiveChallengeData(challenge);
        if (challenge.weeklyUpload) setWeeklyUpload(challenge.weeklyUpload);
      }
    } catch (refreshError) {
      logger.error('Error refreshing dashboard:', refreshError);
    }
  }, [statePreview]);

  if (recognizedPreview && !adminPreviewReady) {
    return <DashboardLoadingState />;
  }

  if (isLoading || !dashboardData) {
    if (getSessionWaiterMode() === 'show') return null;
    return <DashboardLoadingState />;
  }

  if (error) {
    return (
      <div
        className="absolute inset-0 flex items-center justify-center px-v03-gutter"
        style={{ background: '#061C1E' }}
      >
        <div className="w-full max-w-sm rounded-[18px] border border-white/15 bg-white/5 p-6 text-center backdrop-blur-sm">
          <h2 className="mb-4 font-simpler text-[20px] font-black text-white">
            שגיאה בטעינת הנתונים
          </h2>
          <p className="mb-6 font-simpler text-[14px] text-v03-green-100">{error}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full rounded-[18px] bg-white px-6 py-3 font-simpler text-[16px] font-bold text-v03-green-900"
          >
            רענן דף
          </button>
        </div>
      </div>
    );
  }

  const displayWeek =
    dashboardData.week?.length && weeklyUpload?.processedData?.minutesPerDay && activeChallengeData
      ? mergeWeekWithWeeklyUpload(dashboardData.week, weeklyUpload, activeChallengeData)
      : dashboardData.week;

  return (
    <ParentDashboardScreen
      dashboardData={dashboardData}
      displayWeek={displayWeek}
      totalWeeklyHours={calculateWeeklyScreenTime(displayWeek)}
      weeklyUpload={weeklyUpload}
      activeChallengeData={activeChallengeData}
      childShareUrl={childShareUrl}
      noChallengeExists={statePreview ? statePreview.noChallengeExists : noChallengeExists}
      initialSubscriptionOpen={openSubscription || Boolean(statePreview?.subscriptionOpen)}
      initialChallengeSetupOpen={openChallengeSetup}
      adminPreview={adminPreviewReady ? (searchParams?.get('preview') ?? null) : null}
      previewChallenges={statePreview?.challenges ?? null}
      challengeEnabled={statePreview ? statePreview.challengeEnabled : challengeEnabled}
      skipGame={adminPreviewReady && searchParams?.get('skipGame') === '1'}
      onRefresh={refreshDashboard}
    />
  );
}
