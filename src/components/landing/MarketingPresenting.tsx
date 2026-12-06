'use client';

import Image from 'next/image';
import { LANDING_ASSETS } from '@/constants/landing-marketing';
import { getLandingFeatures, getLandingUi } from '@/constants/landing-i18n';
import { useLandingLocale } from '@/components/landing/LandingLocaleContext';
import { LandingReveal } from '@/components/landing/LandingReveal';
import { LandingMockupFade } from '@/components/landing/LandingMockupFade';
import {
  LandingFeatureEllipse,
  LandingFeatureWave,
} from '@/components/landing/LandingDecor';
import { LandingFeatureDonex } from '@/components/landing/LandingFeatureDonex';
import { LandingFeatureDonexConvert } from '@/components/landing/LandingFeatureDonexConvert';
import { LandingFeatureDonexCelebrate } from '@/components/landing/LandingFeatureDonexCelebrate';

/** CSS Ellipse 208 — above wave dots; coords vs 870 feature frame */
function FeatureEllipse({
  left,
  top,
  borderRadius = 310.57,
}: {
  left: number;
  top: number;
  borderRadius?: number;
}) {
  return (
    <div
      className="pointer-events-none absolute z-[1] hidden bg-[rgba(0,231,162,0.4)] blur-[93.171px] lg:block"
      style={{
        width: 309.328,
        height: 310.57,
        borderRadius,
        left,
        top,
      }}
      aria-hidden
    />
  );
}

/** Figma mobile mockup frame — 327 content × 435 phone footprint. */
const MOBILE_MOCKUP_FRAME_W = 327;
const MOBILE_MOCKUP_FRAME_H = 435;
/** Phone x inside the 327 frame — (327 − 210) / 2 ≈ 58. */
const MOBILE_PHONE_LEFT = 58;
const MOBILE_PHONE_W = 210;
/** Visible phone image — matches main (smaller than 210 slot → space above badge). */
const MOBILE_IMAGE_MAX_PX = Math.round(149.9 * 1.15 * 10) / 10; // 172.4

export function MarketingPresenting() {
  const locale = useLandingLocale();
  const ui = getLandingUi(locale);
  const features = getLandingFeatures(locale);
  const isEn = locale === 'en';

  return (
    <section
      className="landing-section landing-gutter relative pt-10 pb-12 md:py-24 lg:pt-0"
      dir={isEn ? 'ltr' : 'rtl'}
    >
      {/* Soft seam from stats — mobile only */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-20 bg-gradient-to-b from-[#05161a] via-[#05161a]/85 to-transparent md:hidden"
        aria-hidden
      />
      <div className="landing-section-fg relative mx-auto flex max-w-[870px] flex-col items-center gap-10 pt-2 md:gap-[60px] md:pt-0 lg:gap-[104px]">
        {/* Menu "מה זה ג׳ויסטי?" lands here — presenting prefix */}
        <LandingReveal
          id="what-is-joystie"
          className="flex w-full scroll-mt-[102px] items-center justify-center gap-3 px-2 md:max-w-none md:scroll-mt-32 md:gap-9 md:px-0 md:pt-10 lg:scroll-mt-36 lg:pt-14"
        >
          <div
            className="h-px flex-1 bg-gradient-to-r from-transparent via-white/25 to-white/10"
            aria-hidden
          />
          <div className="flex flex-col items-center gap-1 text-center">
            <p className="font-rubik text-[15px] font-light tracking-[-0.4px] text-white md:text-[30px] md:tracking-[-0.75px]">
              {ui.presentingPrefix}
            </p>
            <Image
              src={LANDING_ASSETS.presentingLogo}
              alt="Joystie"
              width={172}
              height={85}
              className="h-[50px] w-auto md:h-[85px]"
              unoptimized
            />
          </div>
          <div
            className="h-px flex-1 bg-gradient-to-l from-transparent via-white/25 to-white/10"
            aria-hidden
          />
        </LandingReveal>

        <div className="flex w-full flex-col items-center gap-[100px] md:gap-[100px] lg:gap-[160px]">
        {features.map((feature, index) => {
          const isSection1 = index === 0;
          const isSection2 = index === 1;
          const isSection3 = index === 2;
          const useArticleEllipse = isSection1 || isSection2 || isSection3;
          const useAbsoluteDesktop = isSection2 || isSection3;

          return (
            <article
              key={feature.badge}
              className={`relative grid w-full max-w-[327px] items-start gap-2.5 overflow-visible md:max-w-none md:gap-12 ${
                /* gap-2.5 = 10px mobile — matches main mockup→badge gap */
                useAbsoluteDesktop
                  ? `lg:block ${isSection2 ? 'lg:min-h-[657px]' : 'lg:min-h-[654px]'}`
                  : feature.reverse
                    ? 'lg:grid-cols-[minmax(0,1fr)_320px] lg:items-center'
                    : 'lg:grid-cols-[320px_minmax(0,1fr)]'
              } ${isSection1 ? 'lg:min-h-[665px]' : ''}`}
            >
              {isSection1 ? (
                <FeatureEllipse left={isEn ? 112 : 423} top={249} borderRadius={453.257} />
              ) : null}
              {isSection2 ? <FeatureEllipse left={isEn ? 463 : 60} top={150} /> : null}
              {isSection3 ? <FeatureEllipse left={isEn ? 112 : 431} top={256} /> : null}

              {/* Desktop dots — 1917×~652 (asset aspect; keeps dots round) */}
              <LandingFeatureWave
                src={feature.wave}
                showMobile={false}
                showDesktop
                desktopWidth={1917.444}
                desktopHeight={651.74}
                desktopFlip={isSection3}
              />

              {/*
                Phone column — relative wrapper WITHOUT LandingReveal transform
                so mobile rotated dots (2174 tall) are not clipped.
                Mobile: slot keeps Figma 210×435 footprint; image is smaller inside.
              */}
              <div
                className={`relative z-10 order-1 mx-auto w-full max-w-[327px] overflow-visible md:w-[320px] md:max-w-[320px] md:shrink-0 ${
                  isSection2
                    ? isEn
                      ? 'lg:absolute lg:right-0 lg:top-[19px] lg:mx-0'
                      : 'lg:absolute lg:left-0 lg:top-0 lg:mx-0'
                    : isSection3
                      ? isEn
                        ? 'lg:absolute lg:left-0 lg:top-[-34px] lg:mx-0'
                        : 'lg:absolute lg:right-0 lg:top-[-34px] lg:mx-0'
                      : feature.reverse
                        ? 'lg:order-2'
                        : 'lg:order-1'
                }`}
              >
                {/* Mobile dots — Figma 1597882674, first feature only; z-0 under phone */}
                {isSection1 ? (
                  <LandingFeatureWave src={feature.wave} showMobile showDesktop={false} />
                ) : null}

                <LandingReveal delayMs={180 + index * 40} className="relative z-[1] overflow-visible">
                  <LandingFeatureEllipse showDesktop={!useArticleEllipse} />
                  <LandingMockupFade className="relative mx-auto w-full overflow-visible md:h-[663px] md:w-[320px] md:overflow-hidden">
                    {/*
                      Mobile mockup frame — Figma 327×435, gap-5 (20px) to badge below.
                      Phone @ left 58 / width 210; fade @ top 268 × full 327 width.
                    */}
                    <div
                      className="relative mx-auto w-full max-w-[327px] overflow-visible md:hidden"
                      style={{ height: MOBILE_MOCKUP_FRAME_H }}
                    >
                      <div
                        className="absolute top-0 flex items-center justify-center overflow-hidden"
                        style={{
                          left: `${(MOBILE_PHONE_LEFT / MOBILE_MOCKUP_FRAME_W) * 100}%`,
                          width: `${(MOBILE_PHONE_W / MOBILE_MOCKUP_FRAME_W) * 100}%`,
                          height: MOBILE_MOCKUP_FRAME_H,
                        }}
                      >
                        <div
                          className="relative overflow-hidden"
                          style={{
                            width: MOBILE_IMAGE_MAX_PX,
                            aspectRatio: '210 / 435',
                          }}
                        >
                          <Image
                            src={feature.image}
                            alt={feature.imageAlt}
                            fill
                            loading={index === 0 ? 'eager' : 'lazy'}
                            priority={index === 0}
                            decoding="async"
                            className="object-contain object-center"
                            sizes="172px"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Desktop phone — fixed 320×663 for every feature (never shrink with grid) */}
                    <div className="relative mx-auto hidden h-[663px] w-[320px] overflow-hidden md:block">
                      <Image
                        src={feature.image}
                        alt={feature.imageAlt}
                        fill
                        loading="lazy"
                        decoding="async"
                        className="object-contain object-center"
                        sizes="320px"
                      />
                    </div>
                  </LandingMockupFade>
                  {isSection1 ? <LandingFeatureDonex /> : null}
                  {isSection2 ? <LandingFeatureDonexConvert /> : null}
                  {isSection3 && !isEn ? <LandingFeatureDonexCelebrate /> : null}
                </LandingReveal>
              </div>

              {isSection3 && isEn ? <LandingFeatureDonexCelebrate /> : null}

              <LandingReveal
                delayMs={80}
                className={`relative z-10 order-2 flex w-full flex-col gap-3 lg:gap-6 ${
                  isEn
                    ? 'items-center text-center lg:items-start lg:text-left'
                    : 'items-center text-center lg:items-start lg:text-right'
                } ${
                  isSection1
                    ? isEn
                      ? 'lg:min-w-0 lg:max-w-[560px] lg:w-full lg:items-start lg:justify-center lg:gap-6 lg:pt-[120px]'
                      : 'lg:mr-0 lg:ml-auto lg:w-[431px] lg:items-start lg:justify-center lg:gap-6 lg:pt-[120px]'
                    : isSection2
                      ? isEn
                        ? 'lg:absolute lg:left-0 lg:top-[236px] lg:order-none lg:w-[431px] lg:items-start lg:justify-center lg:gap-6'
                        : 'lg:absolute lg:left-[439px] lg:top-[279px] lg:order-none lg:w-[431px] lg:items-start lg:justify-center lg:gap-6'
                      : isSection3
                        ? isEn
                          ? 'lg:absolute lg:left-[439px] lg:top-[25px] lg:order-none lg:w-[431px] lg:items-start lg:justify-center lg:gap-6'
                          : 'lg:absolute lg:left-0 lg:top-[89px] lg:order-none lg:w-[431px] lg:items-start lg:justify-center lg:gap-6'
                        : feature.reverse
                          ? 'lg:order-1 lg:gap-[30px]'
                          : 'lg:order-2 lg:gap-[30px]'
                }`}
              >
                <div className="flex w-full justify-center lg:justify-start">
                  <div
                    className={`inline-flex items-center justify-center rounded-full bg-white/20 ${
                      isEn ? 'px-3 py-1.5' : 'px-3 py-1.5 lg:px-4 lg:py-2'
                    }`}
                  >
                    <span
                      className={`font-rubik text-white ${
                        isEn
                          ? 'text-[12px] leading-[1.33] tracking-[-0.48px] lg:text-[14px] lg:tracking-[-0.56px]'
                          : 'text-[13px] leading-[1.33] tracking-[-0.195px] lg:text-[16px] lg:tracking-[-0.24px]'
                      }`}
                    >
                      <span className="lg:hidden">{feature.badge}</span>
                      <span className="hidden lg:inline">
                        {'badgeDesktop' in feature && feature.badgeDesktop
                          ? feature.badgeDesktop
                          : feature.badge}
                      </span>
                    </span>
                  </div>
                </div>
                <h2
                  className={`w-full font-rubik font-bold leading-[1.15] text-white ${
                    isEn
                      ? isSection1
                        ? 'font-extrabold text-[30px] tracking-[-1.2px] lg:text-[40px] lg:tracking-[-1.6px]'
                        : 'text-[32px] tracking-[-1.28px] lg:text-[42px] lg:tracking-[-1.68px]'
                      : 'text-[30px] tracking-[-0.9px] lg:text-[45px] lg:tracking-[-1.35px]'
                  }`}
                >
                  {'breakBeforeAccent' in feature && feature.breakBeforeAccent ? (
                    <>
                      <span className="block">{feature.titleBefore.trimEnd()}</span>
                      <span className="block text-[#00ffb3]">{feature.titleAccent}</span>
                    </>
                  ) : (
                    <>
                      {feature.titleBefore}
                      <span className="text-[#00ffb3]">{feature.titleAccent}</span>
                    </>
                  )}
                </h2>
                {feature.lead ? (
                  <p
                    className={`w-full font-rubik font-semibold text-white ${
                      isEn
                        ? 'text-[18px] leading-[1.33] tracking-[-0.72px] lg:text-[20px] lg:tracking-[-0.8px]'
                        : 'text-[16px] leading-[1.33] tracking-[-0.24px] lg:text-[20px] lg:font-bold lg:leading-[1.2] lg:tracking-[-0.4px]'
                    }`}
                  >
                    <span className="lg:hidden">{feature.lead}</span>
                    <span className="hidden lg:inline">
                      {'leadDesktop' in feature && feature.leadDesktop
                        ? feature.leadDesktop
                        : feature.lead}
                    </span>
                  </p>
                ) : null}
                {/* Figma spacer — 7×72 rotated into a horizontal pill. Desktop HE has no pill. */}
                <div
                  className={`flex h-[7px] w-[72px] shrink-0 items-center justify-center ${
                    isEn ? 'mx-auto lg:mx-0 lg:self-start' : 'mx-auto lg:hidden'
                  }`}
                  aria-hidden
                >
                  <div
                    className="h-[72px] w-[7px] shrink-0 rounded-[28px] bg-[#223F46]"
                    style={{ transform: 'rotate(-90deg)' }}
                  />
                </div>
                <p
                  className={`w-full font-rubik font-normal ${
                    isEn
                      ? 'text-[16px] leading-[1.28] tracking-[-0.64px] text-[#abbec3] lg:text-[18px] lg:leading-[1.33] lg:tracking-[-0.72px]'
                      : 'text-[16px] leading-[1.28] tracking-[-0.32px] text-[#abbec3] lg:text-[20px] lg:leading-[1.2] lg:tracking-[-0.4px] lg:text-white/70'
                  }`}
                >
                  <span className="lg:hidden">{feature.body}</span>
                  <span className="hidden lg:inline">
                    {'bodyDesktop' in feature && feature.bodyDesktop
                      ? feature.bodyDesktop
                      : feature.body}
                  </span>
                </p>
              </LandingReveal>
            </article>
          );
        })}
        </div>
      </div>
    </section>
  );
}
