'use client';

import Image from 'next/image';
import { ChallengeTitle } from '@/components/dashboard/challenge/ChallengeCardPrimitives';
import { DashboardBlurCardOverlay } from '@/components/dashboard/challenge/DashboardBlurCardOverlay';
import { TEMP_DEAL_SETUP_ASSETS } from '@/constants/temp-deal-setup-review';
import { TempDealBadgeCard } from '@/components/temp/TempDealBadgeCard';

type DashboardDealBadgeCardProps = {
  visible: boolean;
  childName: string;
  weeklyBudget: number;
  targetHours: number;
  hourlyRate: number;
  onClose: () => void;
};

/** Deal badge from the live deal — the image sent with the deal. */
export function DashboardDealBadgeCard({
  visible,
  childName,
  weeklyBudget,
  targetHours,
  hourlyRate,
  onClose,
}: DashboardDealBadgeCardProps) {
  const titleId = 'deal-badge-card-title';
  const name = childName || 'הילד';

  return (
    <DashboardBlurCardOverlay
      visible={visible}
      titleId={titleId}
      onClose={onClose}
      compact
      contentBleed
      footer={null}
    >
      <ChallengeTitle id={titleId}>{`תג הדיל עם ${name}`}</ChallengeTitle>
      <div className="flex w-full justify-center">
        <TempDealBadgeCard
          childName={name}
          weeklyBudget={weeklyBudget}
          targetHours={targetHours}
          hourlyRate={hourlyRate}
          jarSrc={TEMP_DEAL_SETUP_ASSETS.dealJar}
          doriSrc={TEMP_DEAL_SETUP_ASSETS.dealDori}
          timerSrc={TEMP_DEAL_SETUP_ASSETS.dealTimer}
        />
      </div>
    </DashboardBlurCardOverlay>
  );
}

type DashboardContractImageCardProps = {
  visible: boolean;
  imageUrl: string | null;
  childName: string;
  onClose: () => void;
  /** Defaults to the agreement title. */
  title?: string;
  emptyLabel?: string;
};

/** In-app card preview of the share/contract image. */
export function DashboardContractImageCard({
  visible,
  imageUrl,
  childName,
  onClose,
  title,
  emptyLabel = 'אין תמונת חוזה זמינה כרגע',
}: DashboardContractImageCardProps) {
  const titleId = 'contract-image-card-title';
  const name = childName || 'הילד';
  const heading = title || `החוזה עם ${name}`;

  return (
    <DashboardBlurCardOverlay
      visible={visible}
      titleId={titleId}
      onClose={onClose}
      compact
      footer={null}
    >
      <ChallengeTitle id={titleId}>{heading}</ChallengeTitle>
      <div className="relative mx-auto w-full max-w-[280px] overflow-hidden rounded-[18px] border border-white/20 bg-black/30">
        {imageUrl ? (
          <Image
            src={imageUrl}
            alt={heading}
            width={560}
            height={700}
            className="h-auto w-full object-contain"
            unoptimized
          />
        ) : (
          <p className="px-4 py-10 text-center font-simpler text-[15px] text-white/70">
            {emptyLabel}
          </p>
        )}
      </div>
    </DashboardBlurCardOverlay>
  );
}
