'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChildDealRedeemFunnel } from '@/components/deals/ChildDealRedeemFunnel';
import { FunnelRouteLoading } from '@/components/onboarding/FunnelRouteLoading';
import { loadChildRedeemSavings, persistChildRedeemChoice } from '@/lib/challenge/v03ChallengeFirestore';
import {
  CHILD_DEAL_REDEEM_AMOUNT,
  CHILD_DEAL_REDEEM_CHILD_NAME,
  REDEEM_PREVIEW_GOAL_AMOUNT,
  REDEEM_PREVIEW_GOAL_NAME,
} from '@/constants/child-deal-redeem';
import { ensureAdminPreview, normalizeAdminPreviewPath } from '@/lib/auth/adminPreview';
import { clearStalePreviewState } from '@/lib/onboarding/finishParentOnboarding';
import { validateChildDashboardToken } from '@/lib/auth/childDashboardToken';
import { ensureAnonymousChildAuth } from '@/lib/game/anonymousChildAuth';
import { getAuthInstance } from '@/lib/firebase';
import { getCurrentUserId } from '@/utils/auth';
import { readChildDashboardTokenFromLocation } from '@/utils/url-encoding';

function ChildDealRedeemPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = readChildDashboardTokenFromLocation(searchParams);
  const preview = searchParams?.get('preview') === '1';
  const zero = searchParams?.get('zero') === '1';
  const skipGame = searchParams?.get('skipGame') === '1';
  const [parentId, setParentId] = useState<string | null>(null);
  const [previewUnlocked, setPreviewUnlocked] = useState(false);
  const [childName, setChildName] = useState('');
  const [savingsGoal, setSavingsGoal] = useState('');
  const [savingsGoalAmount, setSavingsGoalAmount] = useState<number | null>(null);
  const [savedTotal, setSavedTotal] = useState<number | null>(null);
  const [redeemedDealNumber, setRedeemedDealNumber] = useState(1);
  const [weekPocket, setWeekPocket] = useState<number | null>(null);
  const [weekHours, setWeekHours] = useState<number | null>(null);
  const [savingsReady, setSavingsReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!preview) clearStalePreviewState();
  }, [preview]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (preview) {
        const returnPath =
          normalizeAdminPreviewPath(`/child/deal-redeem?${searchParams?.toString() ?? ''}`) ??
          '/child/deal-redeem?preview=1';
        const allowed = await ensureAdminPreview(router, returnPath);
        if (cancelled || !allowed) return;
        const uid = await getCurrentUserId();
        if (cancelled || !uid) return;
        setPreviewUnlocked(true);
        setChildName(CHILD_DEAL_REDEEM_CHILD_NAME);
        setSavingsGoal(REDEEM_PREVIEW_GOAL_NAME);
        setSavingsGoalAmount(REDEEM_PREVIEW_GOAL_AMOUNT);
        setSavedTotal(zero ? 0 : CHILD_DEAL_REDEEM_AMOUNT);
        setRedeemedDealNumber(1);
        return;
      }
      setPreviewUnlocked(false);
      if (token) {
        const auth = await getAuthInstance();
        if (!auth.currentUser || auth.currentUser.isAnonymous) {
          await ensureAnonymousChildAuth();
        }
        const access = await validateChildDashboardToken(token);
        if (cancelled) return;
        if (!access.isValid || !access.parentId) {
          router.replace('/login');
          return;
        }
        setParentId(access.parentId);
        return;
      }
      const uid = await getCurrentUserId();
      if (cancelled) return;
      if (!uid) {
        router.replace('/login');
        return;
      }
      setParentId(uid);
    })();
    return () => {
      cancelled = true;
    };
  }, [preview, router, searchParams, token, zero]);

  useEffect(() => {
    if (!parentId || preview) return;
    let cancelled = false;
    setSavingsReady(false);
    setLoadError(null);
    void loadChildRedeemSavings(parentId)
      .then((savings) => {
        if (cancelled) return;
        setChildName(savings.childName);
        setSavingsGoal(savings.goalName);
        setSavingsGoalAmount(savings.goalAmount);
        setSavedTotal(savings.savedTotal);
        setRedeemedDealNumber(savings.redeemedDealNumber);
        setWeekPocket(savings.weekPocket);
        setWeekHours(savings.weekHours);
        setSavingsReady(true);
      })
      .catch(() => {
        if (!cancelled) setLoadError('לא הצלחנו לטעון את דמי הכיס.');
      });
    return () => {
      cancelled = true;
    };
  }, [parentId, preview]);

  if (!parentId && !previewUnlocked) {
    return <FunnelRouteLoading headline="מתחברים" surface="dark" cover="funnel" />;
  }

  if (parentId && !savingsReady) {
    return loadError ? (
      <FunnelRouteLoading headline={loadError} surface="dark" cover="funnel" />
    ) : (
      <FunnelRouteLoading headline="מתחברים" surface="dark" cover="funnel" />
    );
  }

  return (
    <ChildDealRedeemFunnel
      parentId={previewUnlocked ? null : parentId}
      preview={previewUnlocked}
      childName={childName}
      savingsGoal={savingsGoal}
      savingsGoalAmount={savingsGoalAmount}
      savedTotal={savedTotal}
      redeemedDealNumber={redeemedDealNumber}
      weekPocket={weekPocket}
      weekHours={weekHours}
      zeroSavings={previewUnlocked && zero}
      sameAccountChild={false}
      skipGame={previewUnlocked && skipGame}
      onPayoutChoice={
        previewUnlocked || !parentId
          ? undefined
          : async (choice) => {
              await persistChildRedeemChoice(parentId, choice === 'cash' ? 'cash' : 'earn');
            }
      }
    />
  );
}

export default function ChildDealRedeemPage() {
  return (
    <Suspense fallback={<FunnelRouteLoading headline="מתחברים" surface="dark" cover="funnel" />}>
      <ChildDealRedeemPageContent />
    </Suspense>
  );
}
