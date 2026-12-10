'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { DealRedeemFunnel } from '@/components/deals/DealRedeemFunnel';
import { FunnelRouteLoading } from '@/components/onboarding/FunnelRouteLoading';
import { persistParentRedeemApproval, storedSavingsGoal } from '@/lib/challenge/v03ChallengeFirestore';
import { weekPocketShekels, weekSavedHours } from '@/lib/challenge/redeemSettlement';
import { getChildrenByParent } from '@/lib/api/children';
import { getActiveChallenge } from '@/lib/api/challenges';
import { ensureAdminPreview, normalizeAdminPreviewPath } from '@/lib/auth/adminPreview';
import { getAuthInstance } from '@/lib/firebase';
import { getCurrentUserId } from '@/utils/auth';
import { clearStalePreviewState } from '@/lib/onboarding/finishParentOnboarding';
import {
  CHILD_DEAL_REDEEM_CHILD_NAME,
  REDEEM_PREVIEW_GOAL_AMOUNT,
  REDEEM_PREVIEW_GOAL_NAME,
} from '@/constants/child-deal-redeem';

function DealRedeemPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preview = searchParams?.get('preview') === '1';
  const skipGame = searchParams?.get('skipGame') === '1';
  const cashPath = searchParams?.get('cash') === '1';
  const [previewReady, setPreviewReady] = useState(false);
  const [parentId, setParentId] = useState<string | null>(null);
  const [childName, setChildName] = useState('');
  const [savingsGoal, setSavingsGoal] = useState('');
  const [savingsGoalAmount, setSavingsGoalAmount] = useState<number | null>(null);
  const [weekPocket, setWeekPocket] = useState(0);
  const [weekHours, setWeekHours] = useState(0);

  useEffect(() => {
    if (!preview) clearStalePreviewState();
  }, [preview]);

  useEffect(() => {
    if (!preview) return undefined;
    let cancelled = false;
    void (async () => {
      const returnPath =
        normalizeAdminPreviewPath(`/deal-redeem?${searchParams?.toString() ?? ''}`) ??
        '/deal-redeem?preview=1';
      const allowed = await ensureAdminPreview(router, returnPath);
      if (cancelled || !allowed) return;
      setPreviewReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [preview, router, searchParams]);

  useEffect(() => {
    if (preview) return undefined;
    let cancelled = false;
    void (async () => {
      const auth = await getAuthInstance();
      const user = auth.currentUser;
      const uid = await getCurrentUserId();
      if (cancelled) return;
      if (!user || user.isAnonymous || !uid) {
        router.replace('/login');
        return;
      }
      setParentId(uid);
    })();
    return () => {
      cancelled = true;
    };
  }, [preview, router]);

  useEffect(() => {
    if (preview || !parentId) return undefined;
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
        setWeekPocket(
          weekPocketShekels(
            challenge?.selectedBudget ?? 0,
            challenge?.hourlyRate ?? 0,
            challenge?.targetDailyHours ?? challenge?.dailyScreenTimeGoal ?? challenge?.baselineDailyHours ?? 0,
            challenge?.weeklyUpload?.processedData
          )
        );
        setWeekHours(weekSavedHours(challenge?.weeklyUpload?.processedData));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [parentId, preview]);

  if (preview) {
    if (!previewReady) {
      return <FunnelRouteLoading headline="מתחברים" surface="dark" cover="funnel" />;
    }
    return (
      <DealRedeemFunnel
        preview
        cashPath={cashPath}
        startAtInvite
        skipGame={skipGame}
        parentId={null}
        childName={CHILD_DEAL_REDEEM_CHILD_NAME}
        savingsGoal={REDEEM_PREVIEW_GOAL_NAME}
        savingsGoalAmount={REDEEM_PREVIEW_GOAL_AMOUNT}
      />
    );
  }

  if (!parentId) {
    return <FunnelRouteLoading headline="מתחברים" surface="dark" cover="funnel" />;
  }

  return (
    <DealRedeemFunnel
      parentId={parentId}
      childName={childName}
      savingsGoal={savingsGoal}
      savingsGoalAmount={savingsGoalAmount}
      weekPocket={weekPocket}
      weekHours={weekHours}
      onApprove={async () => {
        const uid = await getCurrentUserId();
        if (!uid) throw new Error('צריך להתחבר מחדש.');
        await persistParentRedeemApproval(uid);
      }}
    />
  );
}

export default function DealRedeemPage() {
  return (
    <Suspense fallback={<FunnelRouteLoading headline="מתחברים" surface="dark" cover="funnel" />}>
      <DealRedeemPageContent />
    </Suspense>
  );
}
