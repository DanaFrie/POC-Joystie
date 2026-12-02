'use client';

import { useLayoutEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { OnboardingLazyImage } from '@/components/onboarding/OnboardingLazyImage';
import {
  BALL_GAME_SLIDER_CTA_CLASS,
  BallGameSliderCard,
} from '@/components/onboarding/game/BallGameSliderCard';
import { useFunnelViewportMetrics } from '@/components/ui/FunnelViewportContext';
import { CHILD_ONBOARDING_ASSETS } from '@/constants/child-onboarding-assets';
import { SIGNUP_CHILD_INVITE_ACTION_BTN_CLASS } from '@/constants/signup-child-invite-layout';
import { V03_SCREEN_HEIGHT } from '@/constants/v03-screen';

type DisappointedDoriNoticeProps = {
  title: string;
  detail?: string;
  primaryLabel: string;
  onPrimary: () => void;
  primaryBusy?: boolean;
  secondaryLabel?: string;
  onSecondary?: () => void;
  secondaryIcon?: ReactNode;
  onClose?: () => void;
};

/** Disappointed Dori slider card over the funnel canvas. */
export function DisappointedDoriNotice({
  title,
  detail,
  primaryLabel,
  onPrimary,
  primaryBusy = false,
  secondaryLabel,
  onSecondary,
  secondaryIcon,
  onClose,
}: DisappointedDoriNoticeProps) {
  const { usableCanvasHeightPx } = useFunnelViewportMetrics();
  const [portalTarget, setPortalTarget] = useState<HTMLElement | 'inline' | null>(null);
  const scale = Math.min(1, usableCanvasHeightPx / V03_SCREEN_HEIGHT + 0.04);
  const heroSize = Math.round((secondaryLabel ? 200 : 240) * scale);
  const titleSize = Math.max(24, Math.round(30 * scale));

  useLayoutEffect(() => {
    const canvas = document.querySelector('[data-v03-funnel-canvas]');
    setPortalTarget(canvas instanceof HTMLElement ? canvas : 'inline');
  }, []);

  if (!portalTarget) return null;

  const card = (
    <div
      dir="rtl"
      className="v03-scroll-hidden absolute inset-0 z-[70] isolate flex items-center justify-center overflow-x-hidden overflow-y-auto px-v03-gutter"
      style={{
        background: 'rgba(0, 0, 0, 0.20)',
        backdropFilter: 'blur(15px)',
        WebkitBackdropFilter: 'blur(15px)',
        paddingTop: 'max(24px, env(safe-area-inset-top))',
        paddingBottom: 'max(24px, env(safe-area-inset-bottom))',
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="disappointed-dori-notice-title"
    >
      <BallGameSliderCard
        compact={usableCanvasHeightPx < 700}
        onClose={primaryBusy ? undefined : onClose}
        footer={
          <div className="flex w-full flex-col gap-[15px]">
            <button
              type="button"
              disabled={primaryBusy}
              onClick={onPrimary}
              className={BALL_GAME_SLIDER_CTA_CLASS}
            >
              {primaryLabel}
            </button>
            {secondaryLabel && onSecondary ? (
              <button
                type="button"
                disabled={primaryBusy}
                onClick={onSecondary}
                className={`${SIGNUP_CHILD_INVITE_ACTION_BTN_CLASS} bg-v03-turquoise-300 text-v03-green-900 hover:brightness-105 disabled:opacity-60`}
              >
                <span className="whitespace-nowrap text-right">{secondaryLabel}</span>
                {secondaryIcon}
              </button>
            ) : null}
          </div>
        }
      >
        <div className="aspect-square shrink-0" style={{ width: heroSize, height: heroSize }}>
          <OnboardingLazyImage
            src={CHILD_ONBOARDING_ASSETS.doriDisappointed}
            alt=""
            className="size-full object-contain"
            priority
          />
        </div>
        <div className="flex w-full shrink-0 flex-col items-center gap-[15px] self-stretch">
          {detail ? (
            <p className="w-full shrink-0 text-center font-simpler text-[16px] font-normal leading-[21.6px] tracking-[-0.24px] text-white">
              {detail}
            </p>
          ) : null}
          <p
            id="disappointed-dori-notice-title"
            className="w-full shrink-0 text-center font-simpler font-black tracking-[-0.6px] text-white"
            style={{ fontSize: titleSize, lineHeight: `${titleSize + 3}px` }}
          >
            {title}
          </p>
        </div>
      </BallGameSliderCard>
    </div>
  );

  return portalTarget === 'inline' ? card : createPortal(card, portalTarget);
}
