'use client';

import { useId } from 'react';
import Link from 'next/link';
import { TermsCheckboxIcon } from '@/components/onboarding/signup/TermsCheckboxIcon';

type SignupTermsConsentProps = {
  accepted: boolean;
  onAcceptedChange: (accepted: boolean) => void;
  error?: string;
  disabled?: boolean;
};

/** Terms divider + copy + consent toggle — Figma signup screen. */
export function SignupTermsConsent({
  accepted,
  onAcceptedChange,
  error,
  disabled = false,
}: SignupTermsConsentProps) {
  const labelId = useId();
  return (
    <div className="flex w-full flex-col items-stretch gap-2">
      <div
        className="h-px w-full shrink-0 bg-[#586D66]"
        style={{ transform: 'scaleY(0.7)' }}
        aria-hidden
      />

      <div className="flex w-full flex-col items-stretch gap-5">
        <p className="px-2.5 text-right font-simpler text-[14px] font-normal leading-[17.5px] text-v03-green-100">
          כדי שנוכל ליצור עבורך חוויה אישית, בטוחה ומותאמת, נבקש לאשר את תנאי
          השימוש ומדיניות הפרטיות שלנו.
        </p>

        <div
          className={`flex w-full cursor-pointer items-center gap-5 overflow-hidden rounded-[18px] bg-white/5 px-5 py-[15px] text-right outline outline-[1.5px] outline-offset-[-1.5px] outline-white transition ${
            disabled ? 'pointer-events-none opacity-50' : 'hover:bg-white/[0.07]'
          }`}
          onClick={(e) => {
            if (disabled || (e.target as HTMLElement).closest('a, button')) return;
            onAcceptedChange(!accepted);
          }}
        >
          <button
            type="button"
            role="checkbox"
            aria-checked={accepted}
            aria-labelledby={labelId}
            disabled={disabled}
            onClick={() => onAcceptedChange(!accepted)}
            className="-m-2.5 flex h-11 w-11 shrink-0 items-center justify-center"
          >
            <TermsCheckboxIcon checked={accepted} />
          </button>

          <span
            id={labelId}
            className="flex-1 font-simpler text-[16px] font-normal leading-[21.6px] text-[#E3EDEA]"
          >
            קראתי ואני מאשר/ת את{' '}
            <Link href="/terms" className="py-[17px] underline decoration-solid underline-offset-2">
              תנאי השימוש
            </Link>
            ,{' '}
            <Link href="/privacy" className="py-[17px] underline decoration-solid underline-offset-2">
              מדיניות הפרטיות
            </Link>
          </span>
        </div>

        <div className="min-h-[21px] px-2.5" aria-live="polite">
          {error ? (
            <p className="text-right font-simpler text-sm leading-[21px] text-red-300">
              {error}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
