'use client';

import Image from 'next/image';
import { PARENT_DASHBOARD_ASSETS } from '@/constants/parent-dashboard-layout';
import { formatNumber } from '@/utils/formatting';

type DashboardSavingsProgressProps = {
  childName: string;
  childGender?: 'boy' | 'girl';
  savedAmount: number;
  goalName?: string;
  goalAmount?: number | null;
};

function shekel(amount: number): string {
  const digits = amount % 1 === 0 ? 0 : 1;
  return `₪${formatNumber(amount, digits)}`;
}

/** Savings row. The jar Dori stays in every state until goal heroes exist. */
export function DashboardSavingsProgress({
  childName,
  childGender,
  savedAmount,
  goalName,
  goalAmount,
}: DashboardSavingsProgressProps) {
  const name = childName || 'הילד';
  const savedVerb = childGender === 'girl' ? 'חסכה' : 'חסך';
  const hasGoal = Boolean(goalName?.trim()) && typeof goalAmount === 'number' && goalAmount > 0;
  const progress = hasGoal ? Math.min(1, Math.max(0, savedAmount / (goalAmount as number))) : 0;

  return (
    <section className="flex w-full flex-col gap-3" dir="rtl">
      <div className="flex w-full items-center justify-start px-2.5">
        <p className="w-full text-right font-simpler text-[16px] font-normal leading-[1.28] tracking-[-0.32px] text-white">
          {`החסכון של ${name}`}
        </p>
      </div>

      <div className="flex w-full items-center gap-1.5">
        <div className="relative size-[87px] shrink-0">
          <Image
            src={PARENT_DASHBOARD_ASSETS.savingsJar}
            alt=""
            width={87}
            height={87}
            className="size-[87px] object-contain"
          />
        </div>

        <div className="flex min-w-0 flex-1 flex-col items-start justify-center gap-1.5">
          <div className="flex max-w-full items-center justify-center rounded-[29px] bg-[#14353C] px-2.5 pb-1 pt-0.5">
            <p className="truncate text-right font-simpler text-[12px] font-normal leading-[1.25] tracking-[-0.18px] text-[#ABBEC3]">
              {hasGoal ? goalName : `כאן תופיע מטרת החסכון של ${name}`}
            </p>
          </div>

          <div className="flex w-full flex-col gap-1.5 px-[9px]">
            <div className="flex w-full items-start justify-between font-simpler text-[14px] font-normal leading-[1.25] tracking-[-0.28px] text-[#00E7A2]">
              <p>{`${name} ${savedVerb}`}</p>
              <p>מתוך</p>
            </div>
            <div className="relative h-[5px] w-full overflow-hidden rounded-[300px] bg-[#2C4B51]">
              <div
                className="absolute inset-y-0 start-0 rounded-[300px] bg-[#00FFB3]"
                style={{ width: `${progress * 100}%` }}
              />
            </div>
            <div className="flex w-full items-start justify-between font-simpler text-[16px] font-bold leading-[1.28] tracking-[-0.32px] text-white">
              <p>{shekel(savedAmount)}</p>
              <p>{hasGoal ? shekel(goalAmount as number) : '-'}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
