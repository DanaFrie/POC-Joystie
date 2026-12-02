'use client';

import nextDynamic from 'next/dynamic';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { FunnelRouteLoading } from '@/components/onboarding/FunnelRouteLoading';
import { ChildInviteAccessFailure } from '@/components/onboarding/child/ChildInvalidInviteStep';
import { useChildBondingBootstrap } from '@/hooks/useChildBondingBootstrap';
import { useChildInviteAccess } from '@/hooks/useChildInviteAccess';
import { ensureAdminPreview } from '@/lib/auth/adminPreview';
import { setChildBondingContext } from '@/lib/onboarding/childBondingContext';
import { getCurrentUserId } from '@/utils/auth';

export const dynamic = 'force-dynamic';

const OnboardingChildFlow = nextDynamic(
  () =>
    import('@/components/onboarding/OnboardingChildFlow').then((m) => ({
      default: m.OnboardingChildFlow,
    })),
  { loading: () => <FunnelRouteLoading />, ssr: false }
);

function AdminChildOnboardingPreview() {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const allowed = await ensureAdminPreview(router, '/onboarding/child?preview=1');
      if (cancelled || !allowed) return;
      const uid = await getCurrentUserId();
      if (cancelled || !uid) return;
      setChildBondingContext({
        parentId: uid,
        childName: 'הילד',
        parentName: 'הורה',
      });
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  if (!ready) return <FunnelRouteLoading />;
  return <OnboardingChildFlow />;
}

function InviteChildOnboarding() {
  const access = useChildInviteAccess();

  useChildBondingBootstrap(access.status === 'ready' ? access : null);

  if (access.status === 'loading') {
    return <FunnelRouteLoading />;
  }

  if (access.status !== 'ready') {
    return <ChildInviteAccessFailure status={access.status} />;
  }

  return <OnboardingChildFlow />;
}

function OnboardingChildPageInner() {
  const preview = useSearchParams()?.get('preview') === '1';
  if (preview) return <AdminChildOnboardingPreview />;
  return <InviteChildOnboarding />;
}

/** `/onboarding/child` — kid onboarding funnel (bonding invite). */
export default function OnboardingChildPage() {
  return (
    <Suspense fallback={<FunnelRouteLoading />}>
      <OnboardingChildPageInner />
    </Suspense>
  );
}
