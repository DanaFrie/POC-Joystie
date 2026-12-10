'use client';

import { TrackAnalyticsEvent } from '@/components/analytics/TrackAnalyticsEvent';
import { OnboardingIntroCarousel } from '@/components/onboarding/landing/OnboardingIntroCarousel';
import { FunnelRouteEnter } from '@/components/ui/FunnelRouteEnter';
import { resetOnboardingParentFlowStart } from '@/lib/onboarding/parentFlowSession';
import { AnalyticsEvents } from '@/utils/analytics';

type OnboardingLandingProps = {
  onStart: () => void;
  /** Run the screen enter (coming back from the parent flow). */
  enter?: boolean;
};

/**
 * Onboarding entry — three intro slides, then the parent funnel
 * (role → child → welcome → 55% → «איך מתחילים?»).
 */
export function OnboardingLanding({ onStart, enter = false }: OnboardingLandingProps) {
  const handleStart = () => {
    resetOnboardingParentFlowStart();
    onStart();
  };

  return (
    <FunnelRouteEnter stepKey="onboarding-landing" innerClassName={enter ? 'm-screen-enter v03-slide-enter' : ''}>
      <TrackAnalyticsEvent event={AnalyticsEvents.LANDING_ONBOARDING} />
      <OnboardingIntroCarousel onStart={handleStart} />
    </FunnelRouteEnter>
  );
}
