'use client';

import { useLayoutEffect, useRef } from 'react';
import { formatHebrewHoursLabel, formatNumber } from '@/utils/formatting';

type DealBadgeCardProps = {
  childName: string;
  weeklyBudget: number;
  targetHours: number;
  hourlyRate: number;
  jarSrc: string;
  doriSrc: string;
  timerSrc: string;
};

/** Keeps a label on one line, shrinking only when the row is too narrow. */
function OneLineLabel({ text, className }: { text: string; className: string }) {
  const ref = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const parent = el?.parentElement;
    if (!el || !parent) return undefined;
    const fit = () => {
      let size = 11;
      el.style.fontSize = `${size}px`;
      const available = el.clientWidth;
      if (available <= 0) return;
      while (size > 7 && el.scrollWidth > available + 0.5) {
        size -= 0.5;
        el.style.fontSize = `${size}px`;
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(parent);
    return () => ro.disconnect();
  }, [text]);

  return (
    <p ref={ref} className={className} dir="rtl">
      {text}
    </p>
  );
}

/** Figma trending-down on the ₪ פחות chip (15121:50613). */
function TrendingDownIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      aria-hidden
      className="shrink-0"
    >
      <path
        d="M1.41943 3.3125L3.31287 5.20593C3.73063 5.62372 3.93952 5.83256 4.19588 5.85566C4.23826 5.8595 4.2809 5.8595 4.32328 5.85566C4.57964 5.83256 4.78851 5.62372 5.2063 5.20593C5.62408 4.78815 5.83293 4.57928 6.0893 4.55619C6.13171 4.55237 6.17432 4.55237 6.21673 4.55619C6.4731 4.57928 6.68195 4.78815 7.09973 5.20593L9.46652 7.57272"
        strokeWidth="0.710037"
        strokeLinecap="round"
        strokeLinejoin="round"
        stroke="white"
      />
      <path
        d="M9.8091 5.67969C9.8091 5.67969 10.1037 7.62093 9.8091 7.91555C9.51448 8.21017 7.57324 7.91555 7.57324 7.91555"
        strokeWidth="0.710037"
        strokeLinecap="round"
        strokeLinejoin="round"
        stroke="white"
      />
    </svg>
  );
}

/**
 * Figma deal badge (Screen 809 in 15121:50613) — 241×412 artboard.
 * Absolute positions match the exported HTML / design frame.
 */
export function DealBadgeCard({
  childName,
  weeklyBudget,
  targetHours,
  hourlyRate,
  jarSrc,
  doriSrc,
  timerSrc,
}: DealBadgeCardProps) {
  const targetLabel = formatHebrewHoursLabel(targetHours);
  const rateLabel = formatNumber(hourlyRate, hourlyRate % 1 === 0 ? 0 : 1);
  const timerFaceLabel =
    targetHours % 1 === 0
      ? formatNumber(targetHours, 0)
      : formatNumber(targetHours, 1);

  return (
    <div className="relative h-[412px] w-[252px] shrink-0 overflow-hidden rounded-[40px] bg-[#05161A] shadow-[0_5px_5px_rgba(0,0,0,0.25)]">
      {/* Soft mint glows — Figma ellipses */}
      <div
        className="pointer-events-none absolute left-[-82px] top-[-159px] h-[170px] w-[170px] rounded-full"
        style={{
          background: 'rgba(0, 255, 179, 0.9)',
          filter: 'blur(96px)',
        }}
        aria-hidden
      />
      <div
        className="pointer-events-none absolute left-[134px] top-[379px] h-[170px] w-[170px] rounded-full"
        style={{
          background: 'rgba(0, 255, 179, 0.9)',
          filter: 'blur(96px)',
        }}
        aria-hidden
      />

      {/* Title — left 27 / top 30.5 / w 189 */}
      <p className="absolute left-[12px] right-[12px] top-[30px] z-[2] truncate text-center font-rubik text-[23px] font-bold leading-[26.5px] text-white">
        {`הדיל של ${childName} לשבוע`}
      </p>

      {/* Dori behind jar — absolute to artboard, right of jar */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={doriSrc}
        alt=""
        width={109}
        height={109}
        className="absolute left-[142px] top-[127px] z-[1] h-[109px] w-[109px] object-cover"
        draggable={false}
      />

      {/* Jar group — tight-cropped deal-jar in front of Dori */}
      <div className="absolute left-[56px] top-[56px] z-[3] h-[200px] w-[130px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={jarSrc}
          alt=""
          className="absolute left-0 top-0 h-[200px] w-[130px] object-contain"
          draggable={false}
        />
        {/* Pocket-money chip — overlaps jar on the left */}
        <div
          className="absolute left-[-32px] top-[58px] z-[4] flex h-[71px] w-[90px] flex-col items-center justify-center rounded-[23px] px-2 pb-[10px] pt-[13px]"
          style={{
            background: 'rgba(0, 0, 0, 0.05)',
            outline: '0.9px solid rgba(255, 255, 255, 0.3)',
            outlineOffset: '-0.9px',
            backdropFilter: 'blur(13px)',
            WebkitBackdropFilter: 'blur(13px)',
          }}
        >
          <p className="whitespace-nowrap text-center font-rubik text-[10px] font-normal leading-[13px] text-white/70">
            דמי הכיס שלך
          </p>
          <p className="text-center font-rubik leading-none text-white">
            <span className="text-[13px] font-normal leading-[17px]">₪</span>
            <span className="text-[26px] font-extrabold leading-[33px]">
              {formatNumber(weeklyBudget, 0)}
            </span>
          </p>
        </div>
      </div>

      {/* Summary panel — left 18 / top 237 / w 208 (above jar bottom) */}
      <div
        className="absolute left-[18px] top-[237px] z-[5] flex w-[208px] flex-col items-center gap-4 rounded-[22px] px-[9px] py-[14px]"
        style={{
          background: 'rgba(255, 255, 255, 0.05)',
          outline: '0.55px solid rgba(255, 255, 255, 0.3)',
          outlineOffset: '-0.55px',
          backdropFilter: 'blur(5.5px)',
          WebkitBackdropFilter: 'blur(5.5px)',
        }}
      >
        <div className="flex w-full flex-col gap-[14px]">
          {/* dir=ltr: phone/timer on physical left, Hebrew copy on the right */}
          <div className="flex w-full items-center justify-between gap-2" dir="ltr">
            <div className="relative h-[62px] w-[61px] shrink-0">
              <div className="absolute left-0 top-0 h-[62px] w-[61px] overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={timerSrc}
                  alt=""
                  className="pointer-events-none absolute left-[-31.49%] top-0 h-full w-[152.52%] max-w-none"
                  draggable={false}
                />
                <span
                  className="absolute left-[34px] top-[32px] font-rubik text-[11px] font-semibold leading-[14px] text-[#071E23]"
                  style={{ transform: 'rotate(13deg)', transformOrigin: 'top left' }}
                >
                  {timerFaceLabel}
                </span>
              </div>
            </div>
            <div className="flex min-w-0 flex-1 flex-col items-stretch gap-0.5 text-right" dir="rtl">
              <p className="break-words font-rubik text-[15px] font-bold leading-[19px] text-white">
                {`עד ${targetLabel} ביום`}
              </p>
              <p className="break-words font-rubik text-[12px] font-normal leading-[15px] text-white">
                דמי הכיס נשמרים במלואם!
              </p>
            </div>
          </div>
          <div
            className="w-full border-t border-dashed border-white/30"
            aria-hidden
          />
        </div>

        <div className="flex w-full items-center justify-between gap-2" dir="ltr">
          <span
            className="inline-flex h-4 shrink-0 items-center justify-center gap-1 rounded-[5px] px-1"
            style={{ background: 'rgba(255, 255, 255, 0.3)' }}
          >
            <TrendingDownIcon />
            <span className="whitespace-nowrap font-rubik text-[9px] font-bold leading-[9.5px] text-white">
              {`₪${rateLabel} פחות`}
            </span>
          </span>
          <OneLineLabel
            text="כל שעה מעבר לזמן הזה ="
            className="min-w-0 flex-1 whitespace-nowrap text-right font-rubik text-[11px] font-semibold leading-[14px] text-white"
          />
        </div>
      </div>
    </div>
  );
}
