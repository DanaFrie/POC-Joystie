'use client';

import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { LANDING_ASSETS } from '@/constants/landing-marketing';
import { getLandingUi } from '@/constants/landing-i18n';
import { MarketingCtaButton } from '@/components/landing/MarketingCtaButton';
import { useLandingLocale } from '@/components/landing/LandingLocaleContext';

/**
 * Scale EN title to the content column width, centered (no right-crop).
 * Uses flex-center + scale — avoids absolute/LTR asymmetry.
 */
function useFitScaleX(localeKey: string) {
  const ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const parent = el.parentElement;
    if (!parent) return;
    const apply = () => {
      el.style.transform = '';
      el.style.overflow = 'visible';
      parent.style.height = '';
      parent.style.overflow = 'visible';
      const maxW = parent.clientWidth;
      const need = el.scrollWidth;
      if (need > maxW && maxW > 0) {
        const s = maxW / need;
        el.style.transformOrigin = 'top center';
        el.style.transform = `scale(${s})`;
        parent.style.height = `${el.offsetHeight * s}px`;
      }
    };
    apply();
    void document.fonts?.ready?.then(apply);
    const ro = new ResizeObserver(apply);
    ro.observe(parent);
    ro.observe(el);
    return () => ro.disconnect();
  }, [localeKey]);
  return ref;
}

/**
 * Scale CTA row to content width, centered in both LTR and RTL.
 * Uses `zoom` (not transform) so Learn more / ספרו לי עוד backdrop-blur
 * can still sample the hero. Leaves a few px inset so the outline isn’t clipped.
 */
function useFitCtaRow(localeKey: string) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const parent = el.parentElement;
    if (!parent) return;
    const SAFETY_PX = 8; /* keeps outlined CTA border fully visible */
    const apply = () => {
      el.style.transform = '';
      el.style.marginInline = '';
      el.style.removeProperty('zoom');
      const cs = getComputedStyle(parent);
      const padX =
        (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      const available = Math.max(0, parent.clientWidth - padX - SAFETY_PX);
      const need = el.scrollWidth;
      if (need > available && available > 0) {
        /* zoom avoids a transform containing block that kills backdrop-filter */
        el.style.setProperty('zoom', String(available / need));
      }
    };
    apply();
    void document.fonts?.ready?.then(apply);
    const ro = new ResizeObserver(apply);
    ro.observe(parent);
    ro.observe(el);
    return () => ro.disconnect();
  }, [localeKey]);
  return ref;
}

/** EN desktop — sit text higher in the sky above phone/coins */
const DESKTOP_HERO_TOP_EN = 120;
/** HE desktop — main text frame top */
const DESKTOP_HERO_TOP_HE = 165;
/** Skip top of hero art so the viewport starts at this image Y (desktop). */
const DESKTOP_HERO_IMAGE_TOP_CROP_PX = 73;

/**
 * Turquoise underline — absolute under the marked word (Figma),
 * inside the same title fade (preloaded SVG, no late pop-in).
 */
function HeroTitleMark({
  children,
  variant,
}: {
  children: ReactNode;
  variant: 'mobile-en' | 'mobile-he' | 'desktop-en' | 'desktop-he';
}) {
  const mobile = variant.startsWith('mobile');
  /* Desktop stroke art spans “screen time” better when stretched on mobile EN */
  const src =
    variant === 'mobile-en' || variant === 'desktop-en' || variant === 'desktop-he'
      ? LANDING_ASSETS.heroUnderline
      : LANDING_ASSETS.heroUnderlineMobile;

  if (variant === 'mobile-en') {
    return (
      <span className="relative inline-block overflow-visible">
        {children}
        {/*
          Stretch full stroke (incl. tapered ends) under “screen time”.
          No bg-size zoom — that was clipping the marker edges.
        */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={LANDING_ASSETS.heroUnderline}
          alt=""
          width={320}
          height={28}
          decoding="async"
          fetchPriority="high"
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-[calc(100%+2px)] z-[1] h-[16px] w-[108%] max-w-none -translate-x-1/2"
          style={{ objectFit: 'fill' }}
        />
      </span>
    );
  }

  const markClass =
    variant === 'mobile-he'
      ? 'absolute left-1/2 top-[calc(100%-2px)] z-[1] h-[14px] w-[135px] max-w-none -translate-x-1/2'
      : variant === 'desktop-en'
        ? 'absolute left-1/2 top-[calc(100%+6px)] z-[1] h-[22px] w-[108%] max-w-none -translate-x-1/2'
        : 'absolute left-1/2 top-[calc(100%-6px)] z-[1] h-7 w-[215px] max-w-none -translate-x-1/2';

  return (
    <span className="relative inline-block">
      {children}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        width={mobile ? 144 : 320}
        height={mobile ? 20 : 28}
        decoding="async"
        fetchPriority="high"
        className={`pointer-events-none ${markClass}`}
        aria-hidden
      />
    </span>
  );
}

/** Figma “גוללים למטה” / “Scroll to explore” — decorative cue only (not tappable). */
function HeroScrollCue({
  label,
  size,
}: {
  label: string;
  size: 'mobile' | 'desktop';
}) {
  const mobile = size === 'mobile';
  return (
    <div
      className="pointer-events-none inline-flex flex-col items-center"
      aria-hidden
    >
      <span
        className={`text-center font-rubik font-normal text-white/60 ${
          mobile ? 'text-sm leading-[17.5px]' : 'text-lg leading-[22.5px]'
        }`}
      >
        {label}
      </span>
      <span className="landing-scroll-cue-bob relative mt-0.5 flex h-6 w-6 items-center justify-center">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          className="h-6 w-6"
        >
          <path
            d="M8 10L12 14L16 10"
            stroke="#00FFB3"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </div>
  );
}

export function MarketingHero() {
  const locale = useLandingLocale();
  const ui = getLandingUi(locale);
  const isEn = locale === 'en';
  const mobileTitleRef = useFitScaleX(locale);
  const mobileCtaRef = useFitCtaRow(locale);
  const [heroReady, setHeroReady] = useState(false);
  const heroReadyRef = useRef(false);

  const markHeroReady = useCallback(() => {
    if (heroReadyRef.current) return;
    heroReadyRef.current = true;
    setHeroReady(true);
  }, []);

  /* Desktop (and mobile) — start the shared fade only once the visible hero img is decoded */
  useLayoutEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const src = mq.matches
      ? LANDING_ASSETS.heroDesktop
      : LANDING_ASSETS.heroMobile;
    const probe = new window.Image();
    const onDone = () => markHeroReady();
    probe.addEventListener('load', onDone);
    probe.addEventListener('error', onDone);
    probe.src = src;
    if (probe.complete) onDone();
    return () => {
      probe.removeEventListener('load', onDone);
      probe.removeEventListener('error', onDone);
    };
  }, [markHeroReady]);

  return (
    // Mobile: no overflow lock (main) — min-h fills viewport, height grows with content.
    // Desktop: one viewport tall so scroll cue stays visible.
    <section
      className={`relative lg:h-[100dvh] lg:min-h-[100dvh] lg:max-h-[100dvh] lg:overflow-hidden${
        heroReady ? ' landing-hero--ready' : ''
      }`}
      dir={isEn ? 'ltr' : 'rtl'}
    >
      <div className="landing-hero-bg pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        {/* Separate imgs — desktop gets its own high-priority fetch (not picture/source). */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={LANDING_ASSETS.heroMobile}
          alt=""
          decoding="async"
          fetchPriority="high"
          className="h-full w-full object-cover object-[center_40%] lg:hidden"
          sizes="100vw"
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={LANDING_ASSETS.heroDesktop}
          alt=""
          decoding="async"
          fetchPriority="high"
          className="absolute left-0 hidden w-full object-cover object-top lg:block lg:top-[calc(var(--desktop-hero-crop)*-1)] lg:h-[calc(100%+var(--desktop-hero-crop))]"
          style={
            {
              ['--desktop-hero-crop']: `${DESKTOP_HERO_IMAGE_TOP_CROP_PX}px`,
            } as CSSProperties
          }
          sizes="100vw"
        />
        <div className="absolute inset-x-0 bottom-0 h-[30%] bg-gradient-to-b from-transparent to-[#05161a] lg:hidden" />
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-[314px] lg:block"
          style={{
            background:
              'linear-gradient(180deg, rgba(5,22,26,0) 0%, rgba(5,22,26,0.55) 45%, #05161a 100%)',
          }}
          aria-hidden
        />
      </div>

      {/*
        Mobile — 100vw with 24px side gutters (never flush on iPhone mini).
        Same entrance stagger as desktop (`landing-hero-item--*`).
      */}
      {/* No overflow-x-clip here — it prevents glass CTA backdrop-blur from sampling the hero bg */}
      <div className="relative z-10 mx-auto flex min-h-[100svh] w-[100vw] max-w-[100vw] flex-col items-center gap-10 px-6 pb-10 pt-[calc(93px+env(safe-area-inset-top))] text-center lg:hidden">
        <div className="relative mx-auto flex w-full max-w-[327px] flex-col items-center gap-[39px]">
          <div className="flex w-full min-w-0 flex-col items-center gap-[30px]">
            {isEn ? (
              <>
                <div className="flex w-full min-w-0 flex-col items-center gap-3">
                  <p className="landing-hero-item landing-hero-item--1 w-full font-rubik text-[13px] font-normal leading-[1.25] tracking-[3.9px] text-[rgba(237,239,239,0.45)]">
                    {ui.heroEyebrow}
                  </p>
                  <div className="landing-hero-item landing-hero-item--2 flex w-full min-w-0 justify-center overflow-visible px-2">
                    <h1
                      ref={mobileTitleRef}
                      className="w-max origin-top overflow-visible text-center font-rubik text-[40px] font-extrabold leading-[1.05] tracking-[-2.4px] text-white [text-shadow:2px_2px_6px_rgba(1,18,38,0.2)]"
                    >
                      <span className="block whitespace-nowrap">{ui.heroTitleLine1}</span>
                      <span className="block whitespace-nowrap">
                        {ui.heroTitleLine2Before ? <>{ui.heroTitleLine2Before} </> : null}
                        <HeroTitleMark variant="mobile-en">
                          {ui.heroTitleMobileUnderline}
                        </HeroTitleMark>
                        {ui.heroTitleMobileLine2After ? <> {ui.heroTitleMobileLine2After}</> : null}
                      </span>
                    </h1>
                  </div>
                </div>
                <p className="landing-hero-item landing-hero-item--3 w-full font-sf text-[16px] font-normal leading-[1.39] tracking-[-0.48px] text-[#d1edf4]">
                  {ui.heroBodyMobile}
                </p>
              </>
            ) : (
              <>
                <div className="flex w-full min-w-0 flex-col items-center gap-3">
                  <p className="landing-hero-item landing-hero-item--1 font-rubik text-[14px] tracking-[5.32px] text-[rgba(237,239,239,0.45)]">
                    {ui.heroEyebrow}
                  </p>
                  {/* Same 2-line + scale-to-fit as EN — no wrap to 3–4 lines on mini */}
                  <div className="landing-hero-item landing-hero-item--2 flex w-full min-w-0 justify-center overflow-x-clip">
                    <h1
                      ref={mobileTitleRef}
                      className="w-max origin-top text-center font-rubik text-[50px] font-bold leading-[1.1] tracking-[-1.5px] text-white [text-shadow:2px_2px_10px_rgba(0,0,0,0.1)]"
                    >
                      <span className="block whitespace-nowrap">{ui.heroTitleLine1}</span>
                      <span className="block whitespace-nowrap">
                        {ui.heroTitleLine2Before ? <>{ui.heroTitleLine2Before} </> : null}
                        <HeroTitleMark variant="mobile-he">
                          {ui.heroTitleUnderline}
                        </HeroTitleMark>
                        {ui.heroTitleLine2After ? <> {ui.heroTitleLine2After}</> : null}
                      </span>
                    </h1>
                  </div>
                </div>
                <p className="landing-hero-item landing-hero-item--3 font-rubik text-[18px] leading-[1.25] tracking-[-0.36px] text-[#d1edf4]">
                  {ui.heroBodyMobile}
                </p>
              </>
            )}
          </div>
          {/*
            Animate glass CTA on the <a> itself (not a parent) so backdrop-blur
            is present for the whole fade — no late glass pop-in.
          */}
          <div className="flex w-full min-w-0 justify-center self-stretch px-0.5">
            <div
              ref={mobileCtaRef}
              className="flex w-max flex-row items-center justify-center gap-[7px]"
            >
              {isEn ? (
                <a
                  href="#what-is-joystie"
                  className="landing-hero-item landing-hero-item--4 box-border inline-flex h-[46px] shrink items-center justify-center whitespace-nowrap rounded-[16px] border border-solid border-white bg-white/10 px-4 py-[9px] font-rubik text-[16px] font-semibold leading-[1.28] tracking-[-0.64px] text-white shadow-[2px_2px_20px_rgba(0,0,0,0.05)] backdrop-blur-[10px] transition-[filter,transform,background-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-white/20"
                >
                  {ui.heroLearnMore}
                </a>
              ) : null}
              <MarketingCtaButton
                href="/onboarding"
                label={ui.joinJoystie}
                size="mobile"
                className="landing-hero-item landing-hero-item--4 shrink"
              />
              {isEn ? null : (
                <a
                  href="#what-is-joystie"
                  className="landing-hero-item landing-hero-item--4 box-border inline-flex h-[46px] shrink items-center justify-center whitespace-nowrap rounded-[16px] border border-solid border-white bg-transparent px-[22px] py-[11px] font-rubik text-[16px] font-bold leading-[1.28] tracking-[-0.32px] text-white transition-[filter,transform,background-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-white/10"
                >
                  {ui.heroLearnMore}
                </a>
              )}
            </div>
          </div>
        </div>

        <div className="landing-hero-item landing-hero-item--5 mt-auto flex justify-center pt-6">
          <HeroScrollCue label={ui.scrollExplore} size="mobile" />
        </div>
      </div>

      {/* Desktop — one viewport tall so scroll cue stays visible */}
      <div
        className="relative z-10 mx-auto hidden h-full min-h-0 w-full max-w-[1200px] flex-col items-center landing-gutter pb-12 text-center lg:flex"
        style={{ paddingTop: isEn ? DESKTOP_HERO_TOP_EN : DESKTOP_HERO_TOP_HE }}
      >
        <div className="flex w-full max-w-[900px] flex-col items-center gap-8">
          {isEn ? (
            <div className="mx-auto flex w-full max-w-[900px] flex-col items-center gap-8 text-center">
              <div className="flex h-[194px] w-[638px] max-w-full flex-col items-center justify-center gap-[13px]">
                <div className="landing-hero-item landing-hero-item--1 inline-flex items-center justify-center gap-2.5 px-[13px] py-[3px]">
                  <p className="text-center font-rubik text-[16px] font-normal leading-[1.05] tracking-[4.96px] text-[#e6e6e6]">
                    {ui.heroEyebrow}
                  </p>
                </div>
                <div className="landing-hero-item landing-hero-item--2 flex w-full justify-center overflow-visible">
                  <h1 className="inline-flex max-w-[577px] flex-col items-center overflow-visible text-center font-rubik text-[70px] font-extrabold leading-[1.05] tracking-[-4.2px] text-white [text-shadow:2px_2px_8px_rgba(0,0,0,0.1)]">
                    <span className="whitespace-nowrap">{ui.heroTitleLine1}</span>
                    <span className="whitespace-nowrap">
                      {ui.heroTitleLine2Before ? <>{ui.heroTitleLine2Before} </> : null}
                      <HeroTitleMark variant="desktop-en">
                        {ui.heroTitleUnderline}
                      </HeroTitleMark>
                      {ui.heroTitleLine2After ? <> {ui.heroTitleLine2After}</> : null}
                    </span>
                  </h1>
                </div>
              </div>
              <p className="landing-hero-item landing-hero-item--3 max-w-[638px] text-center font-rubik text-[22px] font-normal leading-[1.15] tracking-[-0.88px] text-white">
                {ui.heroBodyDesktop}
              </p>
            </div>
          ) : (
            <>
              <div className="flex w-full flex-col items-center gap-[13px]">
                <p className="landing-hero-item landing-hero-item--1 font-rubik text-[18px] leading-[1.05] tracking-[5.58px] text-[#b1d5e8]">
                  {ui.heroEyebrow}
                </p>
                <h1 className="landing-hero-item landing-hero-item--2 relative text-center font-rubik text-[75px] font-bold leading-[1.05] tracking-[-3px] text-white [text-shadow:2px_2px_10px_rgba(0,0,0,0.1)]">
                  {ui.heroTitleLine1}
                  <br />
                  {ui.heroTitleLine2Before ? <>{ui.heroTitleLine2Before} </> : null}
                  <HeroTitleMark variant="desktop-he">
                    {ui.heroTitleUnderline}
                  </HeroTitleMark>
                  {ui.heroTitleLine2After ? <> {ui.heroTitleLine2After}</> : null}
                </h1>
              </div>
              <p className="landing-hero-item landing-hero-item--3 max-w-[490px] font-rubik text-[24px] leading-[1.35] tracking-[-0.72px] text-white">
                {ui.heroBodyDesktop}
              </p>
            </>
          )}

          <div className="landing-hero-item landing-hero-item--4 flex flex-row items-center justify-center gap-[35px]">
            <MarketingCtaButton href="/onboarding" label={ui.joinJoystie} />
            <a
              href="#what-is-joystie"
              className={`inline-flex flex-row items-center gap-3 font-rubik font-bold text-white transition-opacity duration-500 ease-out hover:opacity-70 ${
                isEn ? 'text-[18px] leading-[1.33] tracking-[-0.72px]' : 'text-[18px] leading-[1.2] tracking-[-0.36px]'
              }`}
            >
              {ui.heroLearnMore}
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="6"
                height="11"
                viewBox="0 0 6 11"
                fill="none"
                className={`h-[9px] w-[4.5px] shrink-0 ${isEn ? 'rotate-180' : ''}`}
                aria-hidden
              >
                <path
                  d="M5.25037 9.7506L0.750067 5.2503L5.25037 0.75"
                  stroke="white"
                  strokeWidth="1.5001"
                  strokeMiterlimit="10"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </a>
          </div>
        </div>

        <div className="pointer-events-none absolute bottom-10 left-1/2 z-20 flex -translate-x-1/2 justify-center">
          <div className="landing-hero-item landing-hero-item--5">
            <HeroScrollCue label={ui.scrollExplore} size="desktop" />
          </div>
        </div>
      </div>
    </section>
  );
}
