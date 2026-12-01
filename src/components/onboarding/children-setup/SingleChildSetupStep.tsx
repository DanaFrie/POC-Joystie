'use client';

import { useState } from 'react';
import { ChildDetailsFormBlock } from '@/components/onboarding/children-details/ChildDetailsFormBlock';
import { OnboardingLazyImage } from '@/components/onboarding/OnboardingLazyImage';
import { FunnelInlineActions } from '@/components/ui/funnel-layout';
import { ONBOARDING_CHILDREN_PHONE_IMAGE } from '@/constants/onboarding-figma';
import { FUNNEL_FOOTER_HOME_INDICATOR_SPACER_PX } from '@/constants/funnel-vertical-layout';
import type { OnboardingChildDraft } from '@/lib/onboarding/childrenDetails';
import type { OnboardingChildDeviceType } from '@/lib/onboarding/childDeviceType';

type SingleChildSetupStepProps = {
  child: OnboardingChildDraft;
  deviceType: OnboardingChildDeviceType;
  nameError?: string;
  continueDisabled?: boolean;
  onChildChange: (child: OnboardingChildDraft) => void;
  onDeviceTypeChange: (deviceType: OnboardingChildDeviceType) => void;
  onContinue: () => void;
};

const DEVICE_OPTIONS: { id: OnboardingChildDeviceType; label: string }[] = [
  { id: 'ios', label: 'אייפון' },
  { id: 'android', label: 'אנדרואיד' },
];

/**
 * Figma 14663:27416 — single child setup.
 * Content + CTA are one column: scrolls together on short screens;
 * on tall screens sits top-aligned on the bg (no stretch margins).
 */
export function SingleChildSetupStep({
  child,
  deviceType,
  nameError,
  continueDisabled = false,
  onChildChange,
  onDeviceTypeChange,
  onContinue,
}: SingleChildSetupStepProps) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <section
      className="pointer-events-auto flex h-full min-h-0 w-full flex-col items-center px-v03-gutter pt-[26px]"
      style={{
        paddingBottom: `max(16px, env(safe-area-inset-bottom, 0px))`,
      }}
      aria-label="פרטי הילד"
    >
      <div className="flex min-h-0 w-v03-content flex-1 flex-col items-center gap-[clamp(8px,2.26dvh,19px)]">
        <div className="v03-funnel-enter-0 flex w-full min-h-[48px] max-h-[180px] flex-1 items-center justify-center">
          {!imageFailed ? (
            <OnboardingLazyImage
              src={ONBOARDING_CHILDREN_PHONE_IMAGE}
              alt=""
              priority
              className="pointer-events-none h-full w-auto object-contain"
              onError={() => setImageFailed(true)}
            />
          ) : null}
        </div>

        <div className="flex w-full shrink-0 flex-col items-center gap-[clamp(8px,3.56dvh,30px)]">
          <header className="v03-funnel-enter-1 flex w-full min-w-0 flex-col items-stretch gap-1.5">
            <h1 className="w-full text-center font-simpler text-[clamp(28px,9.6vw,36px)] font-bold leading-[1.1] tracking-[-1.08px] text-white">
              אז... עם מי מתחילים?
            </h1>
            <p className="w-full text-center font-simpler text-[clamp(18px,6.4vw,24px)] font-normal leading-[1.35] tracking-[-0.72px] text-white/80">
              האפליקציה מתאימה לגילאים 6-12
            </p>
          </header>

          <div className="v03-funnel-enter-2 flex w-full min-w-0 flex-col items-stretch gap-[clamp(8px,2.85dvh,24px)]">
            <ChildDetailsFormBlock
              nameLabel="שם הילד/ה"
              child={child}
              onChange={onChildChange}
              nameError={nameError}
              showDivider={false}
              blockGapPx={24}
              rowGapPx={12}
            />

            <div className="flex w-full min-w-0 flex-col items-stretch gap-0.5">
              <div className="w-full px-2.5 text-center">
                <span className="font-simpler text-[16px] font-normal leading-[1.28] tracking-[-0.32px] text-white">
                  סוג הנייד של הילד/ה{' '}
                </span>
                <span className="font-simpler text-[16px] font-normal leading-[1.28] tracking-[-0.32px] text-[#97abb1]">
                  (לטובת התאמת החוויה)
                </span>
              </div>
              <div
                dir="ltr"
                className="flex w-full items-center gap-1.5 rounded-[68px] bg-white/5 p-1.5 outline outline-1 outline-white/20 outline-offset-[-1px]"
                role="radiogroup"
                aria-label="סוג הנייד של הילד/ה"
              >
                {DEVICE_OPTIONS.map((option) => {
                  const selected = deviceType === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => onDeviceTypeChange(option.id)}
                      className={`relative flex min-h-[44px] -my-[5.5px] min-w-0 flex-1 items-center justify-center rounded-[31px] px-3 text-center font-simpler text-[14px] tracking-[-0.28px] ${
                        selected ? 'font-bold text-v03-green-900' : 'font-normal text-[#88A49D]'
                      }`}
                    >
                      <span
                        aria-hidden
                        className={`pointer-events-none absolute inset-x-0 top-1/2 h-[33px] -translate-y-1/2 rounded-[31px] ${
                          selected ? 'bg-v03-green-100' : ''
                        }`}
                      />
                      <span className="relative">{option.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* CTA attached to frame — scrolls with content on short screens */}
        <FunnelInlineActions
          className="v03-funnel-enter-3 w-full shrink-0 pt-1"
          variant="secondary"
          disabled={continueDisabled}
          onClick={onContinue}
        >
          המשך
        </FunnelInlineActions>
        <div
          className="w-full shrink-0"
          style={{ height: FUNNEL_FOOTER_HOME_INDICATOR_SPACER_PX }}
          aria-hidden
        />
      </div>
    </section>
  );
}
