'use client';

import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ParentSubscriptionStep } from '@/components/onboarding/parent/ParentSubscriptionStep';
import { OnboardingMintGridBackdrop } from '@/components/onboarding/OnboardingMintGridBackdrop';
import { OnboardingWaitingScreenShell } from '@/components/onboarding/OnboardingWaitingScreenShell';
import { OnboardingWaitingCenterContent } from '@/components/onboarding/signup/OnboardingWaitingCenterContent';
import type { OnboardingSubscriptionPlan } from '@/constants/onboarding-subscription-layout';
import { createCardcomSubscriptionCheckout, redeemPromoCode } from '@/lib/api/billing';
import { billingCallableErrorMessage } from '@/lib/api/billingErrors';
import { preloadSubscriptionHero } from '@/lib/onboarding/preloadSubscriptionHero';
import { createContextLogger } from '@/utils/logger';

const logger = createContextLogger('DashboardSubscription');

const CHECKOUT_WAITING_COPY = 'עוברים לתשלום מאובטח';

const MOTION_ENTER = '280ms cubic-bezier(0.22, 1, 0.36, 1)';
const MOTION_EXIT = '200ms cubic-bezier(0.4, 0, 1, 1)';
const MOTION_REDUCED = '150ms linear';

type DashboardSubscriptionOverlayProps = {
  visible: boolean;
  onClose: () => void;
};

/** Full-screen subscription gate over the parent dashboard. Plan and promo code live only here. */
export function DashboardSubscriptionOverlay({
  visible,
  onClose,
}: DashboardSubscriptionOverlayProps) {
  const [selectedPlan, setSelectedPlan] = useState<OnboardingSubscriptionPlan | null>(null);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<'from' | 'in' | 'out'>('from');
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    setMounted(true);
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(media.matches);
    const onChange = () => setReducedMotion(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!visible) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setPhase('in'));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [visible]);

  const requestClose = useCallback(() => {
    if (phase === 'out') return;
    setPhase('out');
    window.setTimeout(() => onClose(), reducedMotion ? 150 : 200);
  }, [onClose, phase, reducedMotion]);

  useEffect(() => {
    if (!visible) return;
    preloadSubscriptionHero();
  }, [visible]);

  const handleStartCheckout = useCallback(
    async (plan?: OnboardingSubscriptionPlan) => {
      const chosen = plan ?? selectedPlan;
      if (!chosen || checkoutBusy) return;
      setCheckoutBusy(true);
      setCheckoutError(null);
      try {
        const { checkoutUrl } = await createCardcomSubscriptionCheckout({ plan: chosen });
        window.location.href = checkoutUrl;
      } catch (err) {
        logger.error('createCardcomSubscriptionCheckout failed', err);
        setCheckoutError(billingCallableErrorMessage(err));
        setCheckoutBusy(false);
      }
    },
    [selectedPlan, checkoutBusy]
  );

  const handleRedeemPromo = useCallback(async (code: string) => {
    setCheckoutError(null);
    try {
      await redeemPromoCode(code);
      window.location.href = '/dashboard';
    } catch (err) {
      setCheckoutError(billingCallableErrorMessage(err));
    }
  }, []);

  if ((!visible && !checkoutBusy) || !mounted) return null;

  const shown = phase === 'in';
  const motion = reducedMotion ? MOTION_REDUCED : phase === 'out' ? MOTION_EXIT : MOTION_ENTER;

  const overlay = (
    <div
      className="fixed inset-0 z-[70] flex h-dvh flex-col overflow-hidden overscroll-none font-simpler text-v03-text-on-dark"
      style={{
        width: '100vw',
        height: '100dvh',
        background: '#092125',
        opacity: shown ? 1 : 0,
        transition: reducedMotion ? `opacity ${motion}` : `opacity ${motion}`,
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="subscription-gate-title"
    >
      <div
        className="flex h-full min-h-0 flex-1 flex-col overflow-hidden"
        style={{
          opacity: shown ? 1 : 0,
          transform: reducedMotion ? undefined : shown ? 'translateY(0)' : 'translateY(12px)',
          transition: reducedMotion
            ? `opacity ${motion}`
            : `opacity ${motion}, transform ${motion}`,
        }}
      >
        {checkoutBusy ? (
          <>
            <OnboardingMintGridBackdrop showGrid />
            <OnboardingWaitingScreenShell skipMintGlow zIndex={20} ariaBusy staticLayout>
              <OnboardingWaitingCenterContent
                headline={CHECKOUT_WAITING_COPY}
                ariaLabel={CHECKOUT_WAITING_COPY}
              />
            </OnboardingWaitingScreenShell>
          </>
        ) : (
          <>
            {checkoutError ? (
              <div className="pointer-events-none absolute left-0 right-0 top-0 z-[80] px-v03-gutter pt-[max(12px,env(safe-area-inset-top))]">
                <p className="mt-2 text-center font-simpler text-[14px] text-red-300" role="alert">
                  {checkoutError}
                </p>
              </div>
            ) : null}
            <ParentSubscriptionStep
              fitScreen
              selectedPlan={selectedPlan}
              onPlanChange={setSelectedPlan}
              onClose={requestClose}
              onContinue={(plan) => void handleStartCheckout(plan)}
              promoError={checkoutError}
              onRedeemPromo={handleRedeemPromo}
            />
          </>
        )}
      </div>
    </div>
  );

  return createPortal(overlay, document.body);
}
