'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { TempDealRedeemFunnel } from '@/components/temp/TempDealRedeemFunnel';
import { FunnelRouteLoading } from '@/components/onboarding/FunnelRouteLoading';
import { persistParentRedeemApproval } from '@/lib/challenge/v03ChallengeFirestore';
import { getAuthInstance } from '@/lib/firebase';
import { getCurrentUserId } from '@/utils/auth';

export default function DealRedeemPage() {
  const router = useRouter();
  const [parentId, setParentId] = useState<string | null>(null);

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

  if (!parentId) {
    return <FunnelRouteLoading headline="רגע" surface="dark" cover="funnel" />;
  }

  return (
    <TempDealRedeemFunnel
      parentId={parentId}
      onApprove={async () => {
        const uid = await getCurrentUserId();
        if (!uid) return;
        await persistParentRedeemApproval(uid);
      }}
    />
  );
}
