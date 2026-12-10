'use client';

import { useState } from 'react';
import Image from 'next/image';
import { PARENT_DASHBOARD_ASSETS } from '@/constants/parent-dashboard-layout';
import { formatNumber } from '@/utils/formatting';

type DashboardActiveDealCardProps = {
  hourlyRate: number;
  weeklyBudget: number;
  dailyGoalLabel: string;
  dateLabel: string;
  onEdit?: () => void;
  onOvertimeInfo?: () => void;
};

function DealStat({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: string;
}) {
  return (
    <div className="flex items-center gap-[7px]">
      <Image src={icon} alt="" width={30} height={30} className="size-[30px] shrink-0" unoptimized />
      <div className="flex flex-col items-start justify-center gap-[3px]">
        <p className="whitespace-nowrap text-center font-simpler text-[14px] font-normal leading-[1.25] tracking-[-0.28px] text-[#97ABB1]">
          {label}
        </p>
        <p className="whitespace-nowrap font-simpler text-[16px] font-bold leading-[1.28] tracking-[-0.32px] text-white">
          {value}
        </p>
      </div>
    </div>
  );
}

/** Weekly deal — collapsed goal row, expands to overtime + edit. */
export function DashboardActiveDealCard({
  hourlyRate,
  weeklyBudget,
  dailyGoalLabel,
  dateLabel,
  onEdit,
  onOvertimeInfo,
}: DashboardActiveDealCardProps) {
  const [expanded, setExpanded] = useState(false);
  const money =
    weeklyBudget % 1 === 0 ? formatNumber(weeklyBudget, 0) : formatNumber(weeklyBudget, 1);
  const rate =
    hourlyRate % 1 === 0 ? formatNumber(hourlyRate, 0) : formatNumber(hourlyRate, 1);

  return (
    <div
      className="relative flex w-full flex-col gap-5 rounded-[32px] border border-[#40626A] bg-white/5 py-[25px] pe-5 ps-3"
      dir="rtl"
    >
      <div className="absolute -top-[13px] right-5 flex items-center gap-2">
        {dateLabel ? (
          <div className="flex h-[23px] items-center justify-center rounded-[32px] border border-[#40626A] bg-[#122729] px-3">
            <p className="whitespace-nowrap text-center font-simpler text-[13px] font-normal leading-[1.3] text-white">
              {dateLabel}
            </p>
          </div>
        ) : null}
        <div className="flex h-[23px] items-center justify-center gap-0.5 rounded-[32px] border border-[#40626A] bg-[#122729] px-3">
          <Image
            src={PARENT_DASHBOARD_ASSETS.dealPower}
            alt=""
            width={16}
            height={16}
            className="size-4"
            unoptimized
          />
          <p className="whitespace-nowrap text-center font-simpler text-[13px] font-normal leading-[1.3] text-white">
            פעיל
          </p>
        </div>
      </div>

      <div className="flex w-full items-center justify-between">
        <div className="flex items-center gap-[15px]">
          <DealStat
            label="יעד יומי"
            value={dailyGoalLabel}
            icon={PARENT_DASHBOARD_ASSETS.dealPhone}
          />
          <span className="h-[33px] w-px shrink-0 bg-white/20" aria-hidden />
          <DealStat
            label="דמי כיס"
            value={`₪${money}`}
            icon={PARENT_DASHBOARD_ASSETS.dealCoins}
          />
        </div>
        <button
          type="button"
          onClick={() => setExpanded((open) => !open)}
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white/5"
          aria-expanded={expanded}
          aria-label={expanded ? 'סגירת פרטי הדיל' : 'פתיחת פרטי הדיל'}
        >
          <Image
            src={PARENT_DASHBOARD_ASSETS.dealChevron}
            alt=""
            width={8}
            height={14}
            className={`h-[14px] w-2 ${expanded ? 'rotate-90' : '-rotate-90'}`}
            unoptimized
          />
        </button>
      </div>

      {expanded ? (
        <div className="flex w-full flex-col gap-5 ps-3">
          <div className="h-px w-full bg-white/15" />
          <div className="flex w-full items-center justify-between">
            <div className="flex flex-col items-start justify-center gap-[3px]">
              <div className="flex items-center gap-[3px]">
                <button
                  type="button"
                  onClick={onOvertimeInfo}
                  aria-label="מה זה שעת מסך חורגת?"
                  className="relative flex size-[18px] shrink-0 items-center justify-center before:absolute before:-inset-2 before:content-['']"
                >
                  <Image
                    src={PARENT_DASHBOARD_ASSETS.dealInfo}
                    alt=""
                    width={18}
                    height={18}
                    className="size-[18px]"
                    unoptimized
                  />
                </button>
                <p className="whitespace-nowrap text-center font-simpler text-[14px] font-normal leading-[1.25] tracking-[-0.28px] text-[#97ABB1]">
                  שווי שעה חורגת
                </p>
              </div>
              <p className="whitespace-nowrap font-simpler text-[16px] font-bold leading-[1.28] tracking-[-0.32px] text-white">
                {`₪${rate} לשעה`}
              </p>
            </div>
            <button
              type="button"
              onClick={onEdit}
              className="flex items-center gap-2 rounded-[46px] bg-[#254851] px-2.5 py-1"
            >
              <p className="whitespace-nowrap text-center font-simpler text-[14px] font-normal leading-[1.25] tracking-[-0.28px] text-white">
                עריכת דיל
              </p>
              <Image
                src={PARENT_DASHBOARD_ASSETS.dealEditIcon}
                alt=""
                width={14}
                height={14}
                className="size-3.5"
                unoptimized
              />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

type DashboardCompletedDealCardProps = {
  childName: string;
  dateLabel: string;
  weeklyBudget: number;
  remaining: number;
};

/** Compact completed-deal row used in summary list. */
export function DashboardCompletedDealCard({
  childName,
  dateLabel,
  weeklyBudget,
  remaining,
}: DashboardCompletedDealCardProps) {
  const progress =
    weeklyBudget > 0 ? Math.min(1, Math.max(0, remaining / weeklyBudget)) : 0;

  return (
    <div
      className="relative flex w-full flex-col rounded-[32px] border border-[#40626A] bg-white/5 px-6 pb-5 pt-6"
      dir="rtl"
    >
      {dateLabel ? (
        <div className="absolute -top-[13px] right-[17px] flex h-[23px] items-center justify-center rounded-[32px] border border-[#40626A] bg-[#122729] px-3">
          <p className="whitespace-nowrap text-center font-simpler text-[13px] font-normal leading-[1.3] text-white">
            {dateLabel}
          </p>
        </div>
      ) : null}

      <div className="flex w-full flex-col items-stretch gap-1.5">
        <div className="flex w-full flex-col items-end gap-0.5 text-right">
          <p className="font-simpler text-[14px] font-normal leading-[1.25] text-white">
            {childName ? `נותרו ל${childName}` : 'נותרו'}
          </p>
          <p className="font-simpler text-[14px] font-normal leading-[1.25] text-[#00E7A2]">
            מתוך דמי כיס
          </p>
        </div>
        <div className="relative h-[5px] w-full overflow-hidden rounded-[300px]">
          <div className="absolute inset-0 bg-[#2C4B51]" />
          <div
            className="absolute inset-y-0 end-0 rounded-[300px] bg-[#00FFB3]"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
        <div className="flex w-full items-start justify-between font-simpler text-[16px] font-bold leading-[1.28] text-white">
          <span>₪{formatNumber(weeklyBudget, weeklyBudget % 1 === 0 ? 0 : 1)}</span>
          <span>₪{formatNumber(remaining, remaining % 1 === 0 ? 0 : 1)}</span>
        </div>
      </div>
    </div>
  );
}
