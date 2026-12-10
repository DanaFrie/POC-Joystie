'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { JoystieWordmarkLogo } from '@/components/brand/JoystieWordmarkLogo';
import { OnboardingKingdomEllipsesBackdrop } from '@/components/onboarding/OnboardingKingdomEllipsesBackdrop';
import { OnboardingLazyImage } from '@/components/onboarding/OnboardingLazyImage';
import {
  FunnelStepFooter,
  FunnelStepForeground,
  FunnelStepMain,
  FunnelStepRoot,
} from '@/components/ui/funnel-layout';
import { GreenBlurEllipse } from '@/components/ui/GreenBlurEllipses387388';
import { ONBOARDING_INTRO_PHONE_IMAGES } from '@/constants/onboarding-figma';

const INTRO_SUBTITLE = 'הילדים שלכם לומדים לבחור, לחסוך ולהוביל';

/** Glass phone — Figma 208×370; sizes from the available height, never above 1:1. */
const INTRO_PHONE = {
  top: 55,
  width: 208,
  height: 370,
  radius: 35.321,
  blurPx: 7.954,
  border: 0.795,
} as const;
/** Inner screen inside the glass frame (Figma 190 wide, 9/10 from the frame edge). */
const INTRO_SCREEN = { left: 9, top: 10, width: 190, radius: 31 } as const;
/** The frame's bottom runs under the dots row, as in Figma (frame 479 vs text 462). */
const INTRO_PHONE_DOTS_OVERLAP_PX = 17;

/** Phone fades out from here to the dots row (Figma frame px, from the frame top). */
const INTRO_PHONE_FADE = { from: 285, to: 362 } as const;

const pct = (part: number, whole: number) => `${(part / whole) * 100}%`;

/** Mask for a layer that starts `offset` px below the frame top and is `height` px tall. */
const phoneFadeMask = (offset: number, height: number): CSSProperties => {
  const image = `linear-gradient(to bottom, #000 ${pct(INTRO_PHONE_FADE.from - offset, height)}, transparent ${pct(
    INTRO_PHONE_FADE.to - offset,
    height
  )})`;
  return { maskImage: image, WebkitMaskImage: image };
};

/** Percentage radius keeps the corner round at any phone size (fixed aspect ratio). */
const roundCorners = (radius: number, width: number, height: number) =>
  `${pct(radius, width)} / ${pct(radius, height)}`;
/** Fade ellipses are centered on the phone's bottom edge. */
const INTRO_FADE_ELLIPSE = {
  width: 371,
  height: 236,
  blurPx: 90,
  fill: 'var(--v03-green-900, #092125)',
} as const;
const INTRO_FADE_LEFTS = [-72, 140] as const;

const INTRO_SLIDES = [
  {
    id: 'wallet',
    phone: ONBOARDING_INTRO_PHONE_IMAGES.wallet,
    title: 'הארנק הדיגיטלי שמשנה הרגלי מסך',
    cta: 'המשך',
    variant: 'secondary',
  },
  {
    id: 'savings',
    phone: ONBOARDING_INTRO_PHONE_IMAGES.savings,
    title: 'חסכון בזמן מסך תוך חינוך פיננסי מעשי',
    cta: 'המשך',
    variant: 'secondary',
  },
  {
    id: 'whatsapp',
    phone: ONBOARDING_INTRO_PHONE_IMAGES.whatsapp,
    title: 'ליווי אישי\nדרך קבוצת וואטסאפ',
    cta: 'קדימה, מתחילים!',
    variant: 'accent',
  },
] as const;

type OnboardingIntroCarouselProps = {
  onStart: () => void;
};

/** Keeps the outgoing slide mounted for its 200ms exit, stacked in one cell. */
function SlideLayers({
  active,
  dir,
  render,
  className = '',
  style,
}: {
  active: number;
  dir: 'forward' | 'back';
  render: (index: number) => ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  const [slots, setSlots] = useState<number[]>([active]);

  if (slots[slots.length - 1] !== active) {
    setSlots((prev) => [prev[prev.length - 1], active]);
  }

  useEffect(() => {
    if (slots.length < 2) return undefined;
    const timer = window.setTimeout(() => {
      setSlots((prev) => (prev.length < 2 ? prev : prev.slice(-1)));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [slots]);

  return (
    <div className={`grid ${className}`} style={style} data-slide-dir={dir}>
      {slots.map((slot, index) => {
        const live = index === slots.length - 1;
        return (
          <div
            key={slot}
            className={`col-start-1 row-start-1 h-full min-h-0 w-full ${
              live ? 'v03-slide-enter' : 'v03-slide-exit pointer-events-none'
            }`}
          >
            {render(slot)}
          </div>
        );
      })}
    </div>
  );
}

/** Updated onboarding intro — three slides, then the parent funnel. */
export function OnboardingIntroCarousel({ onStart }: OnboardingIntroCarouselProps) {
  const [index, setIndex] = useState(0);
  const [slideDir, setSlideDir] = useState<'forward' | 'back'>('forward');
  const dragStartX = useRef<number | null>(null);
  const slide = INTRO_SLIDES[index];

  const goTo = (next: number) => {
    if (next === index) return;
    setSlideDir(next > index ? 'forward' : 'back');
    setIndex(next);
  };

  const goNext = () => {
    if (index < INTRO_SLIDES.length - 1) {
      goTo(index + 1);
      return;
    }
    onStart();
  };

  const goPrev = () => {
    goTo(Math.max(0, index - 1));
  };

  return (
    <FunnelStepRoot fitViewport aria-label="Joystie">
      <OnboardingKingdomEllipsesBackdrop />
      <div className="pointer-events-none absolute left-[13px] top-3 z-20">
        <JoystieWordmarkLogo className="h-[31px] w-16" role="img" aria-label="Joystie" />
      </div>
      <FunnelStepForeground distribution="start" padTopPx={0} padBottomPx={0} fitViewport>
        <FunnelStepMain className="relative -mx-v03-gutter !w-auto overflow-hidden px-v03-gutter">
          <div
            className="flex h-full min-h-0 flex-col"
            onPointerDown={(event) => {
              if (event.pointerType === 'mouse' && event.button !== 0) return;
              dragStartX.current = event.clientX;
            }}
            onPointerUp={(event) => {
              if (dragStartX.current == null) return;
              const delta = event.clientX - dragStartX.current;
              dragStartX.current = null;
              if (delta > 48) goPrev();
              else if (delta < -48 && index < INTRO_SLIDES.length - 1) goTo(index + 1);
            }}
            onPointerCancel={() => {
              dragStartX.current = null;
            }}
          >
            <div
              className="pointer-events-none relative z-[1] -mx-v03-gutter flex min-h-0 flex-1 items-end justify-center"
              style={{ paddingTop: INTRO_PHONE.top, marginBottom: -INTRO_PHONE_DOTS_OVERLAP_PX }}
              aria-hidden
            >
              <div
                className="relative h-full min-h-0"
                style={{
                  maxHeight: INTRO_PHONE.height,
                  aspectRatio: `${INTRO_PHONE.width} / ${INTRO_PHONE.height}`,
                }}
              >
                <div
                  className="absolute inset-0 bg-black/10"
                  style={{
                    borderRadius: roundCorners(INTRO_PHONE.radius, INTRO_PHONE.width, INTRO_PHONE.height),
                    border: `${INTRO_PHONE.border}px solid rgba(255,255,255,0.6)`,
                    backdropFilter: `blur(${INTRO_PHONE.blurPx}px)`,
                    WebkitBackdropFilter: `blur(${INTRO_PHONE.blurPx}px)`,
                    ...phoneFadeMask(0, INTRO_PHONE.height),
                  }}
                />
                <SlideLayers
                  active={index}
                  dir={slideDir}
                  className="absolute"
                  style={{
                    left: pct(INTRO_SCREEN.left, INTRO_PHONE.width),
                    top: pct(INTRO_SCREEN.top, INTRO_PHONE.height),
                    width: pct(INTRO_SCREEN.width, INTRO_PHONE.width),
                  }}
                  render={(slot) => {
                    const screen = INTRO_SLIDES[slot].phone;
                    return (
                      <OnboardingLazyImage
                        src={screen.src}
                        alt=""
                        priority={slot === index}
                        draggable={false}
                        className="block h-auto w-full max-w-none"
                        style={{
                          aspectRatio: `${INTRO_SCREEN.width} / ${screen.height}`,
                          borderRadius: roundCorners(INTRO_SCREEN.radius, INTRO_SCREEN.width, screen.height),
                          ...phoneFadeMask(INTRO_SCREEN.top, screen.height),
                        }}
                      />
                    );
                  }}
                />
              </div>
              {INTRO_FADE_LEFTS.map((left) => (
                <GreenBlurEllipse
                  key={left}
                  width={INTRO_FADE_ELLIPSE.width}
                  height={INTRO_FADE_ELLIPSE.height}
                  blurPx={INTRO_FADE_ELLIPSE.blurPx}
                  fill={INTRO_FADE_ELLIPSE.fill}
                  className="absolute"
                  style={{ top: `calc(100% - ${INTRO_FADE_ELLIPSE.height / 2}px)`, left }}
                />
              ))}
            </div>

            <div className="relative z-[2] flex w-full shrink-0 flex-col items-center gap-[18px] pb-2 pt-2">
              <div
                className="flex h-6 w-[75px] items-center justify-center gap-[13px] rounded-full bg-white/10"
                dir="rtl"
                role="tablist"
                aria-label="שלבים"
              >
                {INTRO_SLIDES.map((item, dotIndex) => {
                  const active = dotIndex === index;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-label={`שלב ${dotIndex + 1}`}
                      onClick={() => goTo(dotIndex)}
                      className="relative flex h-11 w-11 shrink-0 -m-[17px] items-center justify-center border-0 bg-transparent p-0"
                    >
                      <span
                        className={`h-[10px] w-[10px] rounded-full ${
                          active ? 'bg-v03-accent' : 'bg-white/40'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              <SlideLayers
                active={index}
                dir={slideDir}
                className="w-full"
                render={(slot) => (
                  <div className="flex w-full flex-col items-center gap-2">
                    <h1 className="min-h-[88px] w-full whitespace-pre-line text-center font-simpler text-[40px] font-bold leading-[1.1] tracking-[-1.2px] text-white [text-shadow:0_0_15px_rgba(255,255,255,0.2)]">
                      {INTRO_SLIDES[slot].title}
                    </h1>
                    <p className="w-full px-[18px] text-center font-simpler text-[24px] font-normal leading-[1.2] tracking-[-0.72px] text-white/80">
                      {INTRO_SUBTITLE}
                    </p>
                  </div>
                )}
              />
            </div>
          </div>
        </FunnelStepMain>

        <FunnelStepFooter
          variant={slide.variant}
          showLoginLink
          blur={false}
          onClick={goNext}
        >
          {slide.cta}
        </FunnelStepFooter>
      </FunnelStepForeground>
    </FunnelStepRoot>
  );
}
