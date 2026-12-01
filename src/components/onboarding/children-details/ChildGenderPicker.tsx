'use client';

import type { ChildGender } from '@/lib/onboarding/childrenDetails';

type ChildGenderPickerProps = {
  value: ChildGender;
  onChange: (gender: ChildGender) => void;
};

/** בן / בת segmented control — Figma pill; buttons flex to fill remaining row width. */
export function ChildGenderPicker({ value, onChange }: ChildGenderPickerProps) {
  const options: { id: ChildGender; label: string }[] = [
    { id: 'boy', label: 'בן' },
    { id: 'girl', label: 'בת' },
  ];

  return (
    <div
      dir="ltr"
      className="flex w-full min-w-0 flex-row items-center gap-1.5 overflow-visible rounded-[68px] bg-white/5 p-1.5 outline outline-1 outline-white/20 outline-offset-[-1px]"
      role="radiogroup"
      aria-label="מין"
    >
      {options.map((option) => {
        const selected = value === option.id;
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.id)}
            className={`relative flex min-h-[44px] -my-[5.5px] min-w-0 flex-1 basis-0 items-center justify-center rounded-[31px] px-2 text-center font-simpler text-[14px] leading-normal tracking-[-0.28px] ${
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
  );
}
