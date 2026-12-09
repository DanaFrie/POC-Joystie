'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { DashboardLoadingState } from '@/components/dashboard/ParentDashboardScreen';
import { ChildDashboardScreen } from '@/components/dashboard/ChildDashboardScreen';
import { ChildDashboardErrorState } from '@/components/dashboard/ChildDashboardErrorState';
import type { DashboardState } from '@/types/dashboard';
import { useDashboardSubscribeMode } from '@/hooks/useDashboardSubscribeMode';
import { isLoggedIn, updateLastActivity } from '@/utils/session';
import { getDashboardData } from '@/lib/api/dashboard';
import { validateChildDashboardToken } from '@/lib/auth/childDashboardToken';
import { hideSessionWaiter } from '@/lib/auth/sessionRouteWaiter';
import { readChildDashboardTokenFromLocation } from '@/utils/url-encoding';
import { createContextLogger } from '@/utils/logger';
import { getCurrentUserId as getCurrentUserIdAsync, onAuthStateChange } from '@/utils/auth';
import { ensureAnonymousChildAuth } from '@/lib/game/anonymousChildAuth';
import { clearStalePreviewState } from '@/lib/onboarding/finishParentOnboarding';
import { getAuthInstance } from '@/lib/firebase';
import {
  WALLET_MOCK_LABELS,
  WALLET_MOCK_SCENARIOS,
  parseWalletMock,
  walletMockState,
  type WalletMockScenario,
} from '@/lib/dev/walletMock';

const logger = createContextLogger('Wallet');

const emptyDashboardState: DashboardState = {
  parent: { name: '', id: '', googleAuth: {}, profilePicture: '' },
  child: { name: '', id: '', profilePicture: '', gender: 'boy' },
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
    hebrewDate: '',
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

function DashboardChildPageContent() {
  const [dashboardData, setDashboardData] = useState<DashboardState | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = readChildDashboardTokenFromLocation(searchParams);
  const [noChallengeExists, setNoChallengeExists] = useState(true);
  const [tokenChallengeEnabled, setTokenChallengeEnabled] = useState<boolean | null>(null);
  const [accessMode, setAccessMode] = useState<'token' | 'parent' | null>(null);
  const parentSubscribe = useDashboardSubscribeMode();
  const challengeEnabled =
    tokenChallengeEnabled != null ? tokenChallengeEnabled : parentSubscribe.challengeEnabled;

  useEffect(() => {
    clearStalePreviewState();
    hideSessionWaiter();
  }, []);

  const loadForParentId = useCallback(
    async (
      parentId: string,
      force = false,
      parentGenderHint?: 'male' | 'female'
    ) => {
    if (force) {
      const { dataCache, cacheKeys } = await import('@/utils/data-cache');
      dataCache.invalidate(cacheKeys.dashboard(parentId));
      dataCache.invalidate(cacheKeys.user(parentId));
    }

    const data = await getDashboardData(parentId, !force);
    if (data) {
      const gender =
        data.parent.gender === 'female' || data.parent.gender === 'male'
          ? data.parent.gender
          : parentGenderHint;
      setDashboardData(
        gender && gender !== data.parent.gender
          ? { ...data, parent: { ...data.parent, gender } }
          : data
      );
      setNoChallengeExists(!data.challenge.isActive || !data.activeChallengeId);
      return;
    }

    const { getUser } = await import('@/lib/api/users');
    const user = await getUser(parentId, true);
    if (!user) {
      throw new Error('לא נמצאו נתוני הורה');
    }

    const gender =
      user.gender === 'female' || user.gender === 'male'
        ? user.gender
        : parentGenderHint;

    setDashboardData({
      ...emptyDashboardState,
      parent: {
        name: user.firstName || 'הורה',
        id: user.id || parentId,
        googleAuth: {},
        profilePicture: '',
        gender,
      },
      child: {
        name: '',
        id: user.primaryChildId || '',
        profilePicture: '',
        gender: 'boy',
      },
    });
    setNoChallengeExists(true);
  },
  []
  );

  const loadDashboard = useCallback(
    async (force = false) => {
      if (token) {
        const auth = await getAuthInstance();
        if (!auth.currentUser || auth.currentUser.isAnonymous) {
          await ensureAnonymousChildAuth();
        }
        const access = await validateChildDashboardToken(token);
        if (!access.isValid || !access.parentId) {
          setError(access.error || 'כתובת לא תקינה');
          setDashboardData(null);
          return;
        }
        setAccessMode('token');
        setTokenChallengeEnabled(Boolean(access.challengeEnabled));
        await loadForParentId(access.parentId, force, access.parentGender);
        return;
      }

      const userId = await getCurrentUserIdAsync();
      if (!userId) {
        router.push('/login');
        return;
      }

      setAccessMode('parent');
      setTokenChallengeEnabled(null);
      await loadForParentId(userId, force);
    },
    [token, loadForParentId, router]
  );

  useEffect(() => {
    // Token access — no parent Auth required.
    if (token) return;

    let unsubscribe: (() => void) | null = null;
    const checkAuth = async () => {
      try {
        unsubscribe = await onAuthStateChange(async (user) => {
          if (!user) {
            if (!isLoggedIn()) router.push('/login');
          } else {
            updateLastActivity();
          }
        });
      } catch {
        if (!isLoggedIn()) router.push('/login');
      }
    };
    void checkAuth();
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [token, router]);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    setIsLoading(true);
    loadDashboard()
      .catch((err: unknown) => {
        if (cancelled) return;
        logger.error('Error loading child dashboard:', err);
        setError(err instanceof Error ? err.message : 'שגיאה בטעינת הנתונים');
        setDashboardData(null);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [loadDashboard]);

  const refresh = useCallback(async () => {
    await loadDashboard(true);
  }, [loadDashboard]);

  if (isLoading) {
    return <DashboardLoadingState />;
  }

  if (error || !dashboardData) {
    return <ChildDashboardErrorState detail={error} />;
  }

  return (
    <ChildDashboardScreen
      dashboardData={dashboardData}
      noChallengeExists={noChallengeExists}
      challengeEnabled={challengeEnabled}
      onRefresh={refresh}
      accessMode={accessMode ?? undefined}
      dashboardToken={token || null}
    />
  );
}

function WalletMock({ scenario }: { scenario: WalletMockScenario }) {
  const router = useRouter();
  const [mock, setMock] = useState<ReturnType<typeof walletMockState> | null>(null);
  // Dates come from the clock, so build them on the client only (no hydration mismatch).
  useEffect(() => setMock(walletMockState(scenario)), [scenario]);
  if (!mock) return <DashboardLoadingState />;
  return (
    <>
      <ChildDashboardScreen
        key={scenario}
        dashboardData={mock.dashboardData}
        noChallengeExists={mock.noChallengeExists}
        challengeEnabled={mock.challengeEnabled}
        onRefresh={async () => {}}
        accessMode="token"
        dashboardToken={null}
      />
      <div
        className="fixed inset-x-0 z-[100] flex justify-center gap-1"
        style={{ bottom: 'calc(8px + env(safe-area-inset-bottom, 0px))' }}
        dir="rtl"
      >
        {WALLET_MOCK_SCENARIOS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => router.replace(`/wallet?mock=${item}`)}
            className={`rounded-full px-2.5 py-1 font-simpler text-[11px] ${
              item === scenario ? 'bg-white text-v03-green-900' : 'bg-black/50 text-white'
            }`}
          >
            {WALLET_MOCK_LABELS[item]}
          </button>
        ))}
      </div>
    </>
  );
}

function WalletEntry() {
  const searchParams = useSearchParams();
  const mock = parseWalletMock(searchParams?.get('mock'));
  if (mock) return <WalletMock scenario={mock} />;
  return <DashboardChildPageContent />;
}

export default function DashboardChildPage() {
  return (
    <Suspense fallback={<DashboardLoadingState />}>
      <WalletEntry />
    </Suspense>
  );
}
