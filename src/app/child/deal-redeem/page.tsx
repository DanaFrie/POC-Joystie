'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { TempChildDealRedeemFunnel } from '@/components/temp/TempChildDealRedeemFunnel';
import { FunnelRouteLoading } from '@/components/onboarding/FunnelRouteLoading';
import { persistChildRedeemChoice, storedSavingsGoal } from '@/lib/challenge/v03ChallengeFirestore';
import { getChildrenByParent } from '@/lib/api/children';
import { getActiveChallenge } from '@/lib/api/challenges';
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
        setParentId(uid);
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
    if (!parentId) return;
    let cancelled = false;
    void getChildrenByParent(parentId)
      .then((kids) => {
        if (cancelled) return;
        setChildName(kids.find((kid) => kid.name.trim())?.name.trim() ?? '');
      })
      .catch(() => {});
    void getActiveChallenge(parentId, false)
      .then((challenge) => {
        if (cancelled) return;
        const goal = storedSavingsGoal(challenge);
        setSavingsGoal(goal.name);
        setSavingsGoalAmount(goal.amount);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [parentId]);

  if (!parentId) {
    return <FunnelRouteLoading headline="מתחברים" surface="dark" cover="funnel" />;
  }

  return (
    <TempChildDealRedeemFunnel
      parentId={parentId}
      childName={childName}
      savingsGoal={savingsGoal}
      savingsGoalAmount={savingsGoalAmount}
      zeroSavings={previewUnlocked && zero}
      sameAccountChild={previewUnlocked}
      startAtInvite={previewUnlocked}
      skipGame={previewUnlocked && skipGame}
      onPayoutChoice={
        previewUnlocked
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
