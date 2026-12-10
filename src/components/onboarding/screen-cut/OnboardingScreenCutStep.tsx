'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import {
  GoodNewsPercentArrow,
  GoodNewsPercentSideLine,
} from '@/components/onboarding/good-news/GoodNewsPercentArrow';
import { GoodNewsPhoneMockup } from '@/components/onboarding/good-news/GoodNewsPhoneMockup';

const PHONE_NATURAL_HEIGHT_PX = 237.5;
const PHONE_SCALE_FLOOR = 0.55;
/** Figma Screen 901 — stat block top 382, phone top 188. */
const STAT_TOP_IN_PHONE_PX = 194;
/** Space under the eyebrow before the phone (phone 188, copy ends ~148). */
const PHONE_GAP_BELOW_EYEBROW_PX = 40;

/** Figma Screen 901 — real-user screen-time cut, then «איך מתחילים?». */
export function OnboardingScreenCutStep() {
  const sectionRef = useRef<HTMLElement>(null);
  const eyebrowRef = useRef<HTMLParagraphElement>(null);
  const statRef = useRef<HTMLDivElement>(null);
  const [phoneScale, setPhoneScale] = useState(1);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    const eyebrow = eyebrowRef.current;
    const stat = statRef.current;
    if (!section || !eyebrow || !stat) return undefined;

    const measure = () => {
      const available =
        section.clientHeight - eyebrow.offsetHeight - PHONE_GAP_BELOW_EYEBROW_PX;
      const statHeight = stat.offsetHeight;
      if (available <= 0 || statHeight <= 0) return;
      const next = Math.max(
        PHONE_SCALE_FLOOR,
        Math.min(1, (available - statHeight) / STAT_TOP_IN_PHONE_PX)
      );
      setPhoneScale((current) => (Math.abs(current - next) < 0.005 ? current : next));
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  const statOverlapPx = (PHONE_NATURAL_HEIGHT_PX - STAT_TOP_IN_PHONE_PX) * phoneScale;

  return (
    <section
      ref={sectionRef}
      className="flex h-full min-h-0 w-full flex-col items-center"
      aria-label="צמצום זמן מסך"
    >
      <p
        ref={eyebrowRef}
        className="v03-reveal-seq-0 w-full max-w-v03-content shrink-0 pt-[clamp(48px,9dvh,72px)] text-center font-simpler text-[24px] font-normal leading-[1.2] tracking-[-0.72px] text-v03-text-on-light"
      >
        לא נעים לנו להשוויץ,
        <br />
        אבל לפי נתוני משתמשים אמיתיים
      </p>

      <div className="flex min-h-0 w-full flex-1 flex-col items-center">
        <div
          className="v03-reveal-seq-1 relative w-full shrink-0"
          style={{
            height: PHONE_NATURAL_HEIGHT_PX * phoneScale,
            marginTop: PHONE_GAP_BELOW_EYEBROW_PX,
          }}
        >
          <div className="absolute inset-x-0 top-0 flex justify-center" style={{ zoom: phoneScale }}>
            <GoodNewsPhoneMockup />
          </div>
        </div>

        <div
          ref={statRef}
          className="relative z-10 flex w-full max-w-v03-content shrink-0 flex-col items-center gap-[clamp(12px,4.15dvh,35px)] pb-2"
          style={{ marginTop: -statOverlapPx }}
        >
          <h1 className="v03-reveal-seq-2 w-full text-center font-simpler text-[30px] font-extrabold leading-[1.1] tracking-[-0.9px] text-v03-text-on-light">
            שימוש בג׳ויסטי מצמצם זמן מסך ב:
          </h1>
          <div className="v03-reveal-seq-3 flex w-full items-center gap-3 overflow-visible">
            <GoodNewsPercentSideLine />
            <div className="relative flex shrink-0 items-center gap-3" dir="ltr">
              <GoodNewsPercentArrow className="shrink-0" />
              <p className="text-center font-simpler leading-none text-[#8C00FF]">
                <span className="text-[clamp(60px,11dvh,80px)] font-bold leading-[0.5475]">55</span>
                <span className="align-top text-[clamp(26.25px,4.8125dvh,35px)] font-medium">%</span>
              </p>
            </div>
            <GoodNewsPercentSideLine />
          </div>
        </div>
      </div>
    </section>
  );
}
