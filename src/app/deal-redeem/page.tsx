'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { TempDealRedeemFunnel } from '@/components/temp/TempDealRedeemFunnel';
import { FunnelRouteLoading } from '@/components/onboarding/FunnelRouteLoading';
import { persistParentRedeemApproval, storedSavingsGoal } from '@/lib/challenge/v03ChallengeFirestore';
import { getChildrenByParent } from '@/lib/api/children';
import { getActiveChallenge } from '@/lib/api/challenges';
import { getAuthInstance } from '@/lib/firebase';
import { getCurrentUserId } from '@/utils/auth';
import { clearStalePreviewState } from '@/lib/onboarding/finishParentOnboarding';

export default function DealRedeemPage() {
  const router = useRouter();
  const [parentId, setParentId] = useState<string | null>(null);
  const [childName, setChildName] = useState('');
  const [savingsGoal, setSavingsGoal] = useState('');
  const [savingsGoalAmount, setSavingsGoalAmount] = useState<number | null>(null);

  useEffect(() => {
    clearStalePreviewState();
  }, []);

  useEffect(() => {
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
  }, [router]);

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
    <TempDealRedeemFunnel
      parentId={parentId}
      childName={childName}
      savingsGoal={savingsGoal}
      savingsGoalAmount={savingsGoalAmount}
      onApprove={async () => {
        const uid = await getCurrentUserId();
        if (!uid) return;
        await persistParentRedeemApproval(uid);
      }}
    />
  );
}
