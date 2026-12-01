'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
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
import { useFunnelViewportMetrics } from '@/components/ui/FunnelViewportContext';
import { ONBOARDING_INTRO_PHONE_IMAGES } from '@/constants/onboarding-figma';

const INTRO_SUBTITLE = 'הילדים שלכם לומדים לבחור, לחסוך ולהוביל';

/** Phone + fade, shifted up by the preview status bar (44px) that we do not render. */
const INTRO_PHONE = { top: 65, width: 213, height: 434 } as const;
const INTRO_FADE_ELLIPSE = {
  top: 307,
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
}: {
  active: number;
  dir: 'forward' | 'back';
  render: (index: number) => ReactNode;
  className?: string;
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
    <div className={`grid ${className}`} data-slide-dir={dir}>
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
  const [heroHeight, setHeroHeight] = useState<number>(INTRO_PHONE.height);
  const dragStartX = useRef<number | null>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const dotsRef = useRef<HTMLDivElement>(null);
  const { scale } = useFunnelViewportMetrics();
  const slide = INTRO_SLIDES[index];

  useLayoutEffect(() => {
    const hero = heroRef.current;
    const dots = dotsRef.current;
    if (!hero || !dots) return undefined;

    const measure = () => {
      const canvasScale = Math.max(scale, 0.0001);
      const distance = (dots.getBoundingClientRect().top - hero.getBoundingClientRect().top) / canvasScale;
      if (distance <= 0) return;
      const next = Math.min(INTRO_PHONE.height, distance / 0.5);
      const settled = next >= INTRO_PHONE.height - 1 ? INTRO_PHONE.height : next;
      setHeroHeight((current) => (Math.abs(current - settled) < 0.5 ? current : settled));
    };

    measure();
    const observer = new ResizeObserver(measure);
    const screen = hero.closest('.v03-funnel-screen');
    if (screen) observer.observe(screen);
    return () => observer.disconnect();
  }, [scale, index]);

  const heroWidth = INTRO_PHONE.width * (heroHeight / INTRO_PHONE.height);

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
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[5]" aria-hidden>
        <div
          ref={heroRef}
          className="absolute left-1/2 overflow-hidden"
          style={{
            top: INTRO_PHONE.top,
            width: heroWidth,
            height: heroHeight,
            transform: 'translateX(-50%)',
          }}
        >
          <SlideLayers
            active={index}
            dir={slideDir}
            className="h-full w-full"
            render={(slot) => (
              <OnboardingLazyImage
                src={INTRO_SLIDES[slot].phone}
                alt=""
                priority={slot === index}
                draggable={false}
                className="h-full w-full max-w-none object-cover object-top [mask-image:linear-gradient(to_bottom,black_50%,transparent_74%)]"
              />
            )}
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
            style={{ top: INTRO_FADE_ELLIPSE.top, left }}
          />
        ))}
      </div>
      <FunnelStepForeground distribution="start" padTopPx={0} padBottomPx={0} fitViewport>
        <FunnelStepMain className="relative overflow-hidden">
          <div
            className="flex min-h-full flex-col"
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
            <div className="relative z-[2] mt-auto flex w-full flex-col items-center gap-[18px] pb-2 pt-2">
              <div
                ref={dotsRef}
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
