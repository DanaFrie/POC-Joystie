'use client';

import { useState, type ReactNode } from 'react';
import { OnboardingLazyImage } from '@/components/onboarding/OnboardingLazyImage';

type ParentRoleCardProps = {
  label: string;
  /** Optional second line under the label (e.g. savings goal). */
  subtitle?: ReactNode;
  imageSrc: string;
  imageAlt: string;
  selected: boolean;
  onSelect: () => void;
  /** Dim sibling when another card is selected. */
  dimmed?: boolean;
  imageClassName?: string;
  /** Shrink the 135px frame on short viewports; mascot bleed stays proportional. */
  fluid?: boolean;
};

/** Role picker card — Figma 327×135; Selected state with inner mint glow. */
export function ParentRoleCard({
  label,
  subtitle,
  imageSrc,
  imageAlt,
  selected,
  onSelect,
  dimmed = false,
  imageClassName,
  fluid = false,
}: ParentRoleCardProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const frame = fluid ? 'clamp(108px, 19.5dvh, 135px)' : '135px';

  return (
    <button
      type="button"
      dir="rtl"
      onClick={onSelect}
      className={`relative flex w-full items-center justify-between overflow-hidden rounded-[24px] bg-white/5 py-[14px] pe-[10px] ps-[40px] transition [overflow-anchor:none] ${
        fluid ? '' : 'h-[135px]'
      } ${
        selected
          ? 'shadow-[2px_2px_20px_rgba(255,255,255,0.4)] outline outline-[0.7px] outline-offset-[-0.7px] outline-white'
          : 'outline outline-[1.5px] outline-offset-[-1.5px] outline-white/25 hover:outline-white/40'
      }`}
      style={fluid ? { height: frame } : undefined}
    >
      <div
        className={`pointer-events-none absolute left-[28px] top-[82px] h-[111.5px] w-[111.5px] rounded-full transition-opacity duration-[220ms] ${
          selected ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background: 'rgba(0, 255, 179, 0.90)',
          filter: 'blur(61.49px)',
        }}
        aria-hidden
      />

      <div
        className={`relative z-[1] flex min-w-[93px] shrink-0 flex-col items-center justify-center gap-1.5 self-stretch ${
          subtitle ? 'items-end' : 'items-center'
        }`}
      >
        <span className="relative inline-block whitespace-nowrap">
          <span
            className={`invisible font-normal font-simpler text-[24px] leading-[30px] ${
              subtitle ? 'text-right' : 'text-center'
            }`}
            aria-hidden
          >
            {label}
          </span>
          <span
            className={`absolute inset-0 whitespace-nowrap font-simpler text-[24px] leading-[30px] ${
              subtitle ? 'text-right' : 'text-center'
            } ${selected ? 'font-bold text-white' : 'font-normal text-v03-green-400'}`}
          >
            {label}
          </span>
        </span>
        {subtitle != null && subtitle !== '' && (
          <div className="w-full text-right font-simpler text-[18px] font-normal leading-[1.25] tracking-[-0.36px] text-v03-green-400">
            {subtitle}
          </div>
        )}
      </div>

      <div
        className={`relative z-[1] flex items-center justify-start ${
          dimmed ? 'opacity-60' : 'opacity-90'
        }`}
        style={{ paddingTop: `calc(${frame} * 29 / 135)` }}
      >
        <div
          className="relative shrink-0"
          style={{
            height: `calc(${frame} * 147 / 135)`,
            width: `calc(${frame} * 147 / 135)`,
          }}
        >
          {!imageFailed ? (
            <OnboardingLazyImage
              src={imageSrc}
              alt={imageAlt}
              width={147}
              height={147}
              className={imageClassName ?? 'h-full w-full object-contain object-bottom'}
              priority={selected}
              onError={() => setImageFailed(true)}
            />
          ) : (
            <div
              className="h-full w-full rounded-full bg-gradient-to-b from-white/15 to-transparent"
              aria-hidden
            />
          )}
        </div>
      </div>
    </button>
  );
}
