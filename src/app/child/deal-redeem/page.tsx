'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { TempChildDealRedeemFunnel } from '@/components/temp/TempChildDealRedeemFunnel';
import { FunnelRouteLoading } from '@/components/onboarding/FunnelRouteLoading';
import { persistChildRedeemChoice } from '@/lib/challenge/v03ChallengeFirestore';
import { validateChildDashboardToken } from '@/lib/auth/childDashboardToken';
import { ensureAnonymousChildAuth } from '@/lib/game/anonymousChildAuth';
import { getAuthInstance } from '@/lib/firebase';
import { getCurrentUserId } from '@/utils/auth';
import { readChildDashboardTokenFromLocation } from '@/utils/url-encoding';

function ChildDealRedeemPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = readChildDashboardTokenFromLocation(searchParams);
  const [parentId, setParentId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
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
  }, [router, token]);

  if (!parentId) {
    return <FunnelRouteLoading headline="רגע" surface="dark" cover="funnel" />;
  }

  return (
    <TempChildDealRedeemFunnel
      parentId={parentId}
      onPayoutChoice={async (choice) => {
        await persistChildRedeemChoice(parentId, choice === 'cash' ? 'cash' : 'earn');
      }}
    />
  );
}

export default function ChildDealRedeemPage() {
  return (
    <Suspense fallback={<FunnelRouteLoading headline="רגע" surface="dark" cover="funnel" />}>
      <ChildDealRedeemPageContent />
    </Suspense>
  );
}
