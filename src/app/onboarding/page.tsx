'use client';

import { useCallback, useLayoutEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FunnelRouteLoading } from '@/components/onboarding/FunnelRouteLoading';
import { OnboardingLanding } from '@/components/onboarding/OnboardingLanding';
import { FlowScreenStage } from '@/components/onboarding/OnboardingFunnelStepSlot';
import { OnboardingParentFlow } from '@/components/onboarding/OnboardingParentFlow';
import {
  consumeLoggedInDestination,
  prefetchDashboardData,
  resolveOnboardingEntryForAuthenticatedUser,
} from '@/lib/auth/postLoginNavigation';
import {
  clearParentFlowSession,
  hasParentFlowStarted,
  resetOnboardingParentFlowStart,
} from '@/lib/onboarding/parentFlowSession';
import { getCurrentUserId as getCurrentUserIdAsync } from '@/utils/auth';
import { ensureAdminPreview } from '@/lib/auth/adminPreview';
import { clearStalePreviewState, setFunnelPreview } from '@/lib/onboarding/finishParentOnboarding';
import { createContextLogger } from '@/utils/logger';
import {
  hideSessionWaiter,
  showSessionWaiter,
} from '@/lib/auth/sessionRouteWaiter';

export const dynamic = 'force-dynamic';

const logger = createContextLogger('OnboardingPage');

/** `/onboarding` — landing; logged-in session routes to dashboard or signupIntro. */
export default function OnboardingPage() {
  const router = useRouter();
  const [phase, setPhase] = useState<'loading' | 'landing' | 'parent'>('loading');
  const [preview, setPreview] = useState(false);
  const [signedIn, setSignedIn] = useState(true);
  /** Landing re-entered from the parent flow — runs the screen enter (first load does not). */
  const [landingReturn, setLandingReturn] = useState(false);

  useLayoutEffect(() => {
    showSessionWaiter();
    let cancelled = false;

    void (async () => {
      try {
        const uid = await getCurrentUserIdAsync();
        if (cancelled) return;

        const previewRequested =
          new URLSearchParams(window.location.search).get('preview') === '1';
        if (!previewRequested) clearStalePreviewState();
        if (previewRequested) {
          const allowed = await ensureAdminPreview(router, '/onboarding?preview=1');
          if (cancelled) return;
          if (!allowed) {
            hideSessionWaiter();
            return;
          }
          setFunnelPreview(true);
          setPreview(true);
          hideSessionWaiter();
          setPhase('parent');
          return;
        }

        if (!uid) {
          setSignedIn(false);
          setFunnelPreview(false);
          hideSessionWaiter();
          setPhase(hasParentFlowStarted() ? 'parent' : 'landing');
          return;
        }

        const pending = consumeLoggedInDestination();
        if (pending === '/onboarding') {
          hideSessionWaiter();
          setPhase('parent');
          return;
        }
        if (pending === '/dashboard') {
          await prefetchDashboardData(uid);
          if (cancelled) return;
          router.replace('/dashboard');
          return;
        }

        const entry = await resolveOnboardingEntryForAuthenticatedUser(uid);
        if (cancelled) return;

        if (entry.path === '/dashboard') {
          await prefetchDashboardData(uid);
          if (cancelled) return;
          router.replace('/dashboard');
          return;
        }

        hideSessionWaiter();
        setPhase('parent');
      } catch (error) {
        logger.warn('Onboarding auth gate failed — showing landing', error);
        if (!cancelled) {
          hideSessionWaiter();
          setPhase(hasParentFlowStarted() ? 'parent' : 'landing');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [router]);

  const handleStart = useCallback(() => {
    resetOnboardingParentFlowStart();
    setPhase('parent');
  }, []);

  const handleBackToLanding = useCallback(() => {
    clearParentFlowSession();
    setLandingReturn(true);
    setPhase('landing');
  }, []);

  if (phase === 'loading') {
    return <FunnelRouteLoading />;
  }

  return (
    <FlowScreenStage
      stepKey={phase}
      exitClassName="v03-phase-exit"
      enterClassName="v03-phase-enter"
      exitAfterEnterStarts
    >
      {phase === 'parent' ? (
        <OnboardingParentFlow
          key="parent-flow"
          preview={preview}
          signedIn={signedIn}
          onBackToLanding={handleBackToLanding}
        />
      ) : (
        <OnboardingLanding key="landing" onStart={handleStart} enter={landingReturn} />
      )}
    </FlowScreenStage>
  );
}
