'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { OnboardingLazyImage } from '@/components/onboarding/OnboardingLazyImage';
import { SelectableOptionCard } from '@/components/onboarding/parent/SelectableOptionCard';
import { SubscriptionJoyLogo } from '@/components/onboarding/parent/SubscriptionJoyLogo';
import { FunnelStepRoot } from '@/components/ui/funnel-layout';
import {
  useFunnelFullBleed,
  useFunnelHeroBleed,
  useFunnelHeroBleedInsets,
  useFunnelViewportMetrics,
} from '@/components/ui/FunnelViewportContext';
import { ONBOARDING_SELECTABLE_OPTION } from '@/constants/onboarding-selectable-option';
import {
  ONBOARDING_SUBSCRIPTION,
  ONBOARDING_SUBSCRIPTION_FEATURES,
  ONBOARDING_SUBSCRIPTION_FEATURE_CHECK,
  ONBOARDING_SUBSCRIPTION_PLANS,
  SUBSCRIPTION_SCREEN_BG,
  type OnboardingSubscriptionPlan,
} from '@/constants/onboarding-subscription-layout';
import { FUNNEL_CTA_HEIGHT_PX } from '@/constants/funnel-vertical-layout';
import { V03_SCREEN_HEIGHT } from '@/constants/v03-screen';
import { preloadSubscriptionHero } from '@/lib/onboarding/preloadSubscriptionHero';

const SUBSCRIPTION_HEADLINE_LINES = [
  '3 חודשים של ליווי צמוד,',
  'ואז ממשיכים בקצב שלכם',
] as const;

type ParentSubscriptionStepProps = {
  selectedPlan: OnboardingSubscriptionPlan | null;
  onPlanChange: (plan: OnboardingSubscriptionPlan) => void;
  onContinue?: () => void;
  onClose?: () => void;
  preview?: boolean;
  promoError?: string | null;
  onRedeemPromo?: (code: string) => Promise<void> | void;
  /**
   * Dashboard gate: lay the stack out in the real 100dvh viewport.
   * Onboarding keeps the scaled 812 canvas.
   */
  fitScreen?: boolean;
};

/** Scale a Figma px value to the current canvas height (≤1 on short phones). */
function sx(figmaPx: number, heightScale: number, minPx = 0): number {
  return Math.max(minPx, Math.round(figmaPx * heightScale));
}

/**
 * Figma 13277:11554 — 100vh (`fillViewport`).
 * Short viewports (SE): shrink spacing + component sizes by fillH/812 so the
 * stack lays out inside the main frame without clipping.
 */
export function ParentSubscriptionStep({
  selectedPlan,
  onPlanChange,
  onContinue,
  onClose,
  preview = false,
  promoError = null,
  onRedeemPromo,
  fitScreen = false,
}: ParentSubscriptionStepProps) {
  const layout = ONBOARDING_SUBSCRIPTION;
  const { hero, logo, topBar, copy, features, plans, planCard, cta } = layout;
  const { viewportHeight, scale } = useFunnelViewportMetrics();
  const bleedStyle = useFunnelFullBleed();
  const headlineRef = useRef<HTMLHeadingElement>(null);
  const [fittedHeadlinePx, setFittedHeadlinePx] = useState<number | null>(null);
  const [promoCode, setPromoCode] = useState('');
  const [promoBusy, setPromoBusy] = useState(false);

  useLayoutEffect(() => {
    preloadSubscriptionHero();
  }, []);

  const fillH = Math.max(
    1,
    Math.round(viewportHeight / Math.max(scale, 0.0001))
  );
  /** 1 @ iPhone 12 / 812 canvas; ~0.82 on SE — drives layout shrink. >1 on tall (Pixel). */
  const heightScaleRaw = fillH / V03_SCREEN_HEIGHT;
  const heightScale = Math.min(1, heightScaleRaw);
  const isShort = heightScale < 0.98;
  /** Extra canvas px on tall phones — stretch the hero so the stack fills 100vh. */
  const tallExtraPx = Math.max(0, fillH - V03_SCREEN_HEIGHT);

  /** Shared column for headline → CTA (same edges as plans / green button). */
  const contentWidthPx = plans.width;

  const heroH = sx(hero.height, heightScale, 280) + Math.round(tallExtraPx * 0.5);
  const heroBleedStyle = useFunnelHeroBleed(heroH);
  const { bleedX, width: bleedWidth } = useFunnelHeroBleedInsets();

  const logoTopPx = sx(logo.top, heightScale, 18);
  const logoW = sx(logo.width, heightScale, 36);
  const logoH = sx(logo.height, heightScale, 34);
  const closeTopPx = sx(topBar.closeTop, heightScale, 10);
  const closeSizePx = sx(topBar.closeSize, heightScale, 20);

  // Headline starts below scaled logo (+ small air).
  const padTopPx = Math.max(
    logoTopPx + logoH + sx(12, heightScale, 8),
    sx(copy.padTop, heightScale, 72)
  );
  const copyGapPx = sx(copy.gap, heightScale, 6);
  const headlineGapPx = sx(copy.headlineGap, heightScale, 3);
  /**
   * Do NOT height-scale headline font — below ~729px that shrinks the glyphs so
   * the 2 lines no longer span the 327 column (looks wider/narrower than plans).
   * Width-fit below always sizes to `contentWidthPx`.
   */
  const headlineSizeMaxPx: number = copy.headlineSize;
  const subtitleSizePx = sx(copy.subtitleSize, heightScale, 13);
  const headlineSizePx = fittedHeadlinePx ?? headlineSizeMaxPx;

  // Size 2-line headline so the longest nowrap line spans the shared column.
  useLayoutEffect(() => {
    const el = headlineRef.current;
    if (!el || fitScreen) return;

    const maxW = contentWidthPx;
    const lineEls = () =>
      Array.from(el.querySelectorAll<HTMLElement>('[data-headline-line]'));

    const fits = (sizePx: number) => {
      el.style.fontSize = `${sizePx}px`;
      return lineEls().every((line) => line.scrollWidth <= maxW + 0.5);
    };

    // Binary search the largest size ≤ max that fits the column (stable across heights).
    let lo = 16;
    let hi = headlineSizeMaxPx;
    let best = 16;
    while (hi - lo > 0.25) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) {
        best = mid;
        lo = mid;
      } else {
        hi = mid;
      }
    }
    if (fits(headlineSizeMaxPx)) best = headlineSizeMaxPx;
    else fits(best);
    setFittedHeadlinePx(Math.round(best * 10) / 10);
  }, [contentWidthPx, headlineSizeMaxPx, fillH, fitScreen]);

  const featuresPadPx = sx(features.padding, heightScale, 10);
  const featuresGapPx = sx(features.gap, heightScale, 8);
  const featuresFontPx = sx(features.fontSize, heightScale, 14);
  const checkSizePx = sx(features.checkSize, heightScale, 14);
  const iconSizePx = sx(features.iconSize, heightScale, 14);
  const chartIconSizePx = sx(features.chartIconSize, heightScale, 13);

  const featuresToPlansPx = sx(copy.featuresToPlansGap, heightScale, 16);
  const plansGapPx = sx(plans.gap, heightScale, 6);
  const planPadXPx = sx(planCard.paddingX, heightScale, 16);
  const planPadYPx = sx(planCard.paddingY, heightScale, 12);
  const planTitlePx = sx(plans.titleSize, heightScale, 16);
  const planPricePx = sx(plans.priceSize, heightScale, 13);
  const planRadiusPx = sx(planCard.radius, heightScale, 16);

  const plansToCtaPx = sx(cta.plansToCtaGap, heightScale, 16);
  const bottomSpacerPx = sx(cta.bottomSpacer, heightScale, 8);
  const ctaGapPx = sx(cta.gap, heightScale, 4);
  const disclaimerPx = sx(cta.disclaimerSize, heightScale, 13);
  const ctaMinH = sx(FUNNEL_CTA_HEIGHT_PX, heightScale, 48);

  const heroImgStyle =
    tallExtraPx > 0
      ? {
          left: 0,
          top: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover' as const,
          objectPosition: 'center top',
        }
      : {
          left: hero.imagePositionX,
          top: hero.imagePositionY,
          width: hero.imageWidth,
          height: hero.imageHeight,
          objectFit: 'cover' as const,
        };

  return (
    <FunnelStepRoot
      fillViewport={!fitScreen}
      className={
        fitScreen
          ? 'flex h-full min-h-0 w-full flex-col overflow-hidden'
          : 'relative overflow-hidden'
      }
      style={{
        background: SUBSCRIPTION_SCREEN_BG,
        ...(fitScreen ? { overflow: 'hidden' as const } : {}),
      }}
      aria-label="מנוי Joystie"
    >
      <div className="pointer-events-none absolute inset-0 z-0 overflow-visible" aria-hidden>
        <div
          style={{
            ...bleedStyle,
            background: SUBSCRIPTION_SCREEN_BG,
          }}
        />
      </div>

      <div
        className="pointer-events-none absolute z-[1] overflow-hidden"
        style={
          fitScreen
            ? { top: 0, left: 0, width: '100%', height: 'min(414px, 52dvh)' }
            : heroBleedStyle
        }
        aria-hidden
      >
        <div
          className="absolute inset-0 z-[1] overflow-hidden"
          style={{ backgroundColor: SUBSCRIPTION_SCREEN_BG }}
        >
          <OnboardingLazyImage
            src={hero.image}
            alt=""
            priority
            decoding="sync"
            className="pointer-events-none absolute max-w-none"
            style={{
              ...heroImgStyle,
              filter: hero.imageFilter,
            }}
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{ background: hero.gradient }}
            aria-hidden
          />
        </div>

        <div
          className="pointer-events-none absolute z-[2] rounded-full"
          style={{
            top: sx(hero.logoGlow.top, heightScale),
            left: hero.logoGlow.left,
            width: sx(hero.logoGlow.width, heightScale, 100),
            height: sx(hero.logoGlow.height, heightScale, 60),
            background: hero.logoGlow.color,
            filter: `blur(${hero.logoGlow.blur}px)`,
          }}
        />
      </div>

      <div
        className="pointer-events-none absolute z-[2]"
        style={{
          top: sx(hero.ellipse.top, heightScale, 240),
          left: -bleedX + hero.ellipse.left,
          width: Math.max(hero.ellipse.width, bleedWidth),
          height: sx(hero.ellipse.height, heightScale, 50),
          borderRadius: hero.ellipse.borderRadius,
          background: hero.ellipse.color,
          filter: `blur(${hero.ellipse.blur}px)`,
        }}
        aria-hidden
      />

      <div
        className="pointer-events-none absolute left-1/2 z-[15] -translate-x-1/2"
        style={
          fitScreen
            ? {
                top: 'clamp(4px, calc(11dvh - 48px), 46px)',
                width: 'clamp(32px, 5.5dvh, 49.5px)',
                height: 'clamp(30px, 5.2dvh, 47px)',
              }
            : {
                top: logoTopPx,
                width: logoW,
                height: logoH,
              }
        }
      >
        <SubscriptionJoyLogo className="h-full w-full" />
      </div>

      {onClose ? (
        fitScreen ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="סגירה"
            className="absolute z-[60] flex h-11 w-11 min-h-11 min-w-11 items-center justify-center"
            style={{
              top: 'calc(env(safe-area-inset-top) + clamp(12px, 2.5dvh, 21px))',
              left: topBar.paddingInline,
            }}
          >
            <span
              className="flex items-center justify-center rounded-full bg-white/30 backdrop-blur-[10px]"
              style={{
                width: closeSizePx + topBar.closePad * 2,
                height: closeSizePx + topBar.closePad * 2,
              }}
            >
              <svg
                width={closeSizePx}
                height={closeSizePx}
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden
              >
                <path
                  d="M7 7l10 10M17 7L7 17"
                  stroke="#092125"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onClose}
            aria-label="סגירה"
            className="absolute z-[60] flex items-center rounded-full bg-white/30 backdrop-blur-[10px]"
            style={{
              top: closeTopPx,
              left: topBar.paddingInline,
              padding: topBar.closePad,
            }}
          >
            <svg
              width={closeSizePx}
              height={closeSizePx}
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden
            >
              <path
                d="M7 7l10 10M17 7L7 17"
                stroke="#092125"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
        )
      ) : null}

      <div className="relative z-[10] flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden">
        {fitScreen ? (
          <>
            <div
              className="mx-auto flex min-h-0 min-w-0 w-[min(327px,calc(100%-24px))] flex-1 flex-col overflow-x-hidden overflow-y-hidden box-border"
            >
              <div
                className="w-full shrink"
                style={{
                  flex: '1 1 auto',
                  height: 'clamp(40px, 11dvh, 109px)',
                  minHeight: 40,
                  maxHeight: 109,
                }}
                aria-hidden
              />
              <div className="flex min-w-0 w-full shrink-0 flex-col">
                <div
                  className="flex min-w-0 w-full flex-col"
                  style={{ gap: 'clamp(6px, 1.2dvh, 10px)' }}
                >
                <h1
                  id="subscription-gate-title"
                  className="box-border min-w-0 w-full text-center font-rubik font-extrabold leading-[1.05] tracking-[-0.9px] text-white"
                  style={{
                    fontSize: 'clamp(26px, 4.6dvh, 30px)',
                    textShadow: '0px 0px 10px rgba(0, 0, 0, 0.30)',
                  }}
                >
                  {SUBSCRIPTION_HEADLINE_LINES.map((line) => (
                    <span key={line} className="block w-full">
                      {line}
                    </span>
                  ))}
                </h1>
                <p
                  className="min-w-0 w-full text-center font-simpler font-normal leading-[1.2] tracking-[-0.5px] text-[#cadcd6]"
                  style={{ fontSize: 'clamp(13px, 2dvh, 16px)' }}
                >
                  יחד נייצר הרגלים דיגיטליים בריאים - ללא מאבקים
                </p>
                </div>
                <div
                  className="flex min-w-0 w-full flex-col items-stretch bg-white/[0.08]"
                  style={{
                    marginTop: 'clamp(6px, 1.2dvh, 10px)',
                    padding: 'clamp(10px, 2dvh, 16px)',
                    gap: 'clamp(8px, 1.8dvh, 16px)',
                    borderRadius: features.radius,
                    backdropFilter: `blur(${features.blur}px)`,
                    WebkitBackdropFilter: `blur(${features.blur}px)`,
                  }}
                >
                  {ONBOARDING_SUBSCRIPTION_FEATURES.map((feature) => (
                    <div
                      key={feature.label}
                      dir="ltr"
                      className="flex w-full items-center justify-between"
                    >
                      <OnboardingLazyImage
                        src={ONBOARDING_SUBSCRIPTION_FEATURE_CHECK}
                        alt=""
                        className="shrink-0 object-contain"
                        style={{ width: 'clamp(14px, 2.2dvh, 18px)', height: 'clamp(14px, 2.2dvh, 18px)' }}
                      />
                      <div className="flex min-w-0 flex-1 items-center" style={{ gap: features.rowGap }}>
                        <p
                          className="min-w-0 flex-1 text-right font-simpler font-normal leading-[1.15] tracking-[-0.36px] text-v03-green-100"
                          style={{ fontSize: 'clamp(13px, 2.2dvh, 18px)' }}
                        >
                          {feature.label}
                        </p>
                        <OnboardingLazyImage
                          src={feature.icon}
                          alt=""
                          className="shrink-0 object-contain"
                          style={{ width: 'clamp(14px, 2.2dvh, 20px)', height: 'clamp(14px, 2.2dvh, 20px)' }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div
                className="w-full shrink-0"
                style={{ height: 'clamp(8px, 1dvh, 31px)' }}
                aria-hidden
              />

              <div
                className="flex w-full shrink-0 flex-col"
                style={{ gap: 'clamp(6px, 1.2dvh, 10px)' }}
                role="radiogroup"
                aria-label="בחירת מנוי"
              >
                {ONBOARDING_SUBSCRIPTION_PLANS.map((option) => {
                  const selected = selectedPlan === option.id;
                  return (
                    <SelectableOptionCard
                      key={option.id}
                      selected={selected}
                      onSelect={() => onPlanChange(option.id)}
                      textLayout="flex"
                      borderTone="accent"
                      borderRadius={planRadiusPx}
                      paddingX={planPadXPx}
                      paddingYCss="clamp(12px, calc(4.5dvh - 11px), 27px)"
                      minHeightPx={56}
                      animateRadio
                      contentGap={planCard.titlePriceGap}
                    >
                      <p
                        className="w-full text-right font-simpler font-bold leading-[1.2] tracking-[-0.4px] text-white"
                        style={{ fontSize: 'clamp(15px, 2.4dvh, 20px)' }}
                      >
                        {option.title}
                      </p>
                      <p
                        className="w-full text-right font-simpler font-normal leading-[1.28] tracking-[-0.32px] text-v03-green-200"
                        style={{ fontSize: 'clamp(13px, 1.9dvh, 16px)' }}
                      >
                        {option.price}
                      </p>
                    </SelectableOptionCard>
                  );
                })}
              </div>

              <form
                className="flex w-full shrink-0 flex-col"
                style={{
                  marginTop: 'clamp(8px, 1.6dvh, 12px)',
                  gap: 'clamp(4px, 1dvh, 8px)',
                }}
                onSubmit={(event) => {
                  event.preventDefault();
                  if (preview || promoBusy || !onRedeemPromo || !promoCode.trim()) return;
                  setPromoBusy(true);
                  void Promise.resolve(onRedeemPromo(promoCode.trim())).finally(() => setPromoBusy(false));
                }}
              >
                <label
                  className="text-right font-simpler leading-none text-v03-green-200"
                  style={{ fontSize: 'clamp(13px, 2dvh, 14px)' }}
                  htmlFor="promo-code"
                >
                  קוד הטבה
                </label>
                <div className="flex w-full items-center gap-2">
                  <input
                    id="promo-code"
                    value={promoCode}
                    disabled={preview || promoBusy}
                    onChange={(event) => setPromoCode(event.target.value)}
                    autoComplete="off"
                    className="min-w-0 flex-1 rounded-2xl border border-white/20 bg-white/10 px-3 font-simpler text-[16px] text-white outline-none"
                    style={{ minHeight: 44 }}
                  />
                  <button
                    type="submit"
                    disabled={preview || promoBusy || !promoCode.trim()}
                    className="shrink-0 rounded-2xl bg-white/15 px-3 font-simpler text-[14px] font-bold text-white disabled:opacity-50"
                    style={{ minHeight: 44 }}
                  >
                    הפעלה
                  </button>
                </div>
                {promoError ? (
                  <p className="text-right font-simpler text-[13px] text-red-300" role="alert">
                    {promoError}
                  </p>
                ) : null}
              </form>

              <div
                className="w-full shrink-0"
                style={{ height: 'clamp(8px, 1dvh, 31px)' }}
                aria-hidden
              />
            </div>

            <div
              className="mx-auto flex w-[min(327px,calc(100%-24px))] shrink-0 flex-col items-center"
              style={{
                gap: 'clamp(4px, 0.8dvh, 6px)',
                paddingBottom: 'calc(clamp(12px, 3dvh, 32px) + env(safe-area-inset-bottom))',
              }}
            >
              {preview ? (
                <p className="w-full text-center font-simpler text-[16px] font-bold text-white">
                  תצוגת בדיקה
                </p>
              ) : null}
              <button
                type="button"
                disabled={preview || selectedPlan === null}
                onClick={onContinue}
                className={`${ONBOARDING_SELECTABLE_OPTION.primaryCtaClass} w-full`}
                style={{ height: FUNNEL_CTA_HEIGHT_PX, minHeight: FUNNEL_CTA_HEIGHT_PX }}
              >
                המשך לתשלום
              </button>
              <p
                className="w-full text-center font-simpler font-normal leading-[1.28] tracking-[-0.32px] text-v03-green-200"
                style={{
                  fontSize: 'clamp(13px, 2dvh, 16px)',
                  minHeight: 'clamp(1.28em, 4.9dvh, 2.56em)',
                }}
              >
                אפשר לבטל בכל חודש וללא דמי ביטול
              </p>
            </div>
          </>
        ) : null}
        {/*
          One content column — headline, features, plans, CTA share the same
          left/right edges. min-w-0 prevents nowrap headline from expanding the flex box.
        */}
        {!fitScreen ? (
        <div
          className="mx-auto flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden box-border"
          style={{
            width: contentWidthPx,
            maxWidth: contentWidthPx,
            paddingTop: padTopPx,
            paddingBottom: bottomSpacerPx,
          }}
        >
          <div
            className="flex min-w-0 w-full shrink-0 flex-col"
            style={{ gap: copyGapPx }}
          >
            <div
              className="flex min-w-0 w-full flex-col"
              style={{ gap: headlineGapPx }}
            >
              <h1
                ref={headlineRef}
                className="box-border min-w-0 w-full max-w-full overflow-hidden text-center font-rubik font-extrabold leading-[1.1] tracking-[-0.9px] text-white"
                style={{
                  width: '100%',
                  maxWidth: contentWidthPx,
                  fontSize: headlineSizePx,
                  textShadow: '0px 0px 10px rgba(0, 0, 0, 0.30)',
                }}
              >
                {SUBSCRIPTION_HEADLINE_LINES.map((line) => (
                  <span
                    key={line}
                    data-headline-line
                    className="box-border block w-full max-w-full overflow-hidden whitespace-nowrap"
                  >
                    {line}
                  </span>
                ))}
              </h1>
              <p
                className="min-w-0 w-full max-w-full overflow-hidden text-center font-simpler font-normal leading-[1.28] tracking-[-0.32px] text-[#cadcd6]"
                style={{ fontSize: subtitleSizePx }}
              >
                יחד נייצר הרגלים דיגיטליים בריאים - ללא מאבקים
              </p>
            </div>

            <div
              className="flex min-w-0 w-full flex-col items-stretch bg-white/[0.08]"
              style={{
                padding: featuresPadPx,
                gap: featuresGapPx,
                borderRadius: features.radius,
                backdropFilter: `blur(${features.blur}px)`,
                WebkitBackdropFilter: `blur(${features.blur}px)`,
              }}
            >
              {ONBOARDING_SUBSCRIPTION_FEATURES.map((feature) => {
                const rowIcon = feature.icon.includes('chart')
                  ? chartIconSizePx
                  : iconSizePx;
                return (
                  <div
                    key={feature.label}
                    dir="ltr"
                    className="flex w-full items-center justify-between"
                  >
                    <OnboardingLazyImage
                      src={ONBOARDING_SUBSCRIPTION_FEATURE_CHECK}
                      alt=""
                      className="shrink-0 object-contain"
                      style={{
                        width: checkSizePx,
                        height: checkSizePx,
                      }}
                    />
                    <div
                      className="flex min-w-0 flex-1 items-center"
                      style={{ gap: features.rowGap }}
                    >
                      <p
                        className="min-w-0 flex-1 text-right font-simpler font-normal leading-[1.25] tracking-[-0.36px] text-v03-green-100"
                        style={{ fontSize: featuresFontPx }}
                      >
                        {feature.label}
                      </p>
                      <OnboardingLazyImage
                        src={feature.icon}
                        alt=""
                        className="shrink-0 object-contain"
                        style={{ width: rowIcon, height: rowIcon }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div
            className="w-full shrink-0"
            style={{ height: featuresToPlansPx }}
            aria-hidden
          />

          <div
            className="flex w-full shrink-0 flex-col"
            style={{ gap: plansGapPx }}
            role="radiogroup"
            aria-label="בחירת מנוי"
          >
            {ONBOARDING_SUBSCRIPTION_PLANS.map((option) => {
              const selected = selectedPlan === option.id;
              return (
                <SelectableOptionCard
                  key={option.id}
                  selected={selected}
                  onSelect={() => onPlanChange(option.id)}
                  textLayout="flex"
                  borderTone="accent"
                  borderRadius={planRadiusPx}
                  paddingX={planPadXPx}
                  paddingY={planPadYPx}
                  contentGap={planCard.titlePriceGap}
                >
                  <p
                    className="w-full text-right font-simpler font-bold leading-[1.2] tracking-[-0.4px] text-white"
                    style={{ fontSize: planTitlePx }}
                  >
                    {option.title}
                  </p>
                  <p
                    className="w-full text-right font-simpler font-normal leading-[1.28] tracking-[-0.32px] text-v03-green-200"
                    style={{ fontSize: planPricePx }}
                  >
                    {option.price}
                  </p>
                </SelectableOptionCard>
              );
            })}
          </div>

          <form
            className="mt-3 flex w-full shrink-0 flex-col gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (preview || promoBusy || !onRedeemPromo || !promoCode.trim()) return;
              setPromoBusy(true);
              void Promise.resolve(onRedeemPromo(promoCode.trim())).finally(() => setPromoBusy(false));
            }}
          >
            <label className="text-right font-simpler text-[14px] text-v03-green-200" htmlFor="promo-code">
              קוד הטבה
            </label>
            <div className="flex w-full gap-2">
              <input
                id="promo-code"
                value={promoCode}
                disabled={preview || promoBusy}
                onChange={(event) => setPromoCode(event.target.value)}
                autoComplete="off"
                className="min-w-0 flex-1 rounded-2xl border border-white/20 bg-white/10 px-3 py-2 text-right font-simpler text-[16px] text-white outline-none"
              />
              <button
                type="submit"
                disabled={preview || promoBusy || !promoCode.trim()}
                className="shrink-0 rounded-2xl bg-white/15 px-3 font-simpler text-[14px] font-bold text-white disabled:opacity-40"
              >
                הפעלה
              </button>
            </div>
            {promoError ? (
              <p className="text-right font-simpler text-[13px] text-red-300" role="alert">
                {promoError}
              </p>
            ) : null}
          </form>

          {/* Tall: rubber-band to bottom. Short: scaled gap only. */}
          <div
            className={`w-full ${isShort ? 'shrink-0' : 'min-h-0 flex-1'}`}
            style={{
              height: isShort ? plansToCtaPx : undefined,
              minHeight: plansToCtaPx,
            }}
            aria-hidden
          />

          <div
            className="flex w-full shrink-0 flex-col items-center"
            style={{ gap: ctaGapPx }}
          >
            {preview ? (
              <p className="w-full text-center font-simpler text-[16px] font-bold text-white">
                תצוגת בדיקה
              </p>
            ) : null}
            <button
              type="button"
              disabled={preview || selectedPlan === null}
              onClick={onContinue}
              className={`${ONBOARDING_SELECTABLE_OPTION.primaryCtaClass} w-full`}
              style={{ minHeight: ctaMinH, height: ctaMinH }}
            >
              המשך לתשלום
            </button>
            <p
              className="w-full text-center font-simpler font-normal leading-[1.28] tracking-[-0.32px] text-v03-green-200"
              style={{ fontSize: disclaimerPx }}
            >
              אפשר לבטל בכל חודש בלי דמי ביטול.
            </p>
          </div>
        </div>
        ) : null}
      </div>
    </FunnelStepRoot>
  );
}
