'use client';

import { TempDealDrawerScreen } from '@/components/temp/TempDealDrawerScreen';
import {
  FUNNEL_CTA_HEIGHT_PX,
  V03_CTA_LABEL_CLASS,
} from '@/constants/funnel-vertical-layout';

type TempWhatsAppSkipDrawerProps = {
  open: boolean;
  doriSrc: string;
  onBack: () => void;
  onConfirmSkip: () => void;
};

/**
 * Figma 15121:50622 — skip WhatsApp confirmation מגרה.
 * Interface only (no WhatsApp infra).
 */
export function TempWhatsAppSkipDrawer({
  open,
  doriSrc,
  onBack,
  onConfirmSkip,
}: TempWhatsAppSkipDrawerProps) {
  return (
    <TempDealDrawerScreen open={open} labelledBy="wa-skip-title" onClose={onBack}>
      <div className="v03-oauth-terms-sheet relative flex h-auto max-h-full min-h-0 w-full flex-col overflow-hidden rounded-t-[32px] border-t border-white bg-[#092125] px-6 pt-[30px] pb-[max(32px,env(safe-area-inset-bottom))]">
        <div className="flex min-h-0 w-full flex-col gap-6 overflow-y-auto v03-scroll-hidden">
          <div className="flex flex-col items-center gap-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={doriSrc}
              alt=""
              width={180}
              height={180}
              className="size-[180px] object-contain"
              draggable={false}
            />
            <h2
              id="wa-skip-title"
              className="w-full text-center font-rubik text-[30px] font-bold leading-[1.15] tracking-[-0.9px] text-white"
            >
              התהליך של ג׳ויסטי קורה דרך קבוצת הוואטסאפ
            </h2>
            <div className="w-full text-center font-rubik text-[16px] font-normal leading-[1.28] tracking-[-0.32px] text-[#E3EDEA]">
              <p>
                כדי ליהנות מהמוצר שלנו ולעצב התנהגות לטובה, אנחנו ממש ממליצים להיות
                בתקשורת שוטפת עם דורי.
              </p>
              <p className="mt-3">מבטיחים לתת ערך ולא לחפור, ניתן לבטל בכל עת :)</p>
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-3">
            <button
              type="button"
              onClick={onConfirmSkip}
              className={`${V03_CTA_LABEL_CLASS} inline-flex w-full items-center justify-center overflow-hidden rounded-v03-button border border-white bg-transparent px-[15px] py-2 text-white shadow-v03-button transition hover:bg-white/10`}
              style={{ minHeight: FUNNEL_CTA_HEIGHT_PX }}
            >
              אני בטוח שאני לא רוצה קבוצה
            </button>
            <button
              type="button"
              onClick={onBack}
              className={`${V03_CTA_LABEL_CLASS} inline-flex w-full items-center justify-center overflow-hidden rounded-v03-button bg-white px-[15px] py-2 text-v03-turquoise-950 shadow-v03-button transition hover:brightness-95`}
              style={{ minHeight: FUNNEL_CTA_HEIGHT_PX }}
            >
              חזרה אחורה
            </button>
          </div>
        </div>
      </div>
    </TempDealDrawerScreen>
  );
}
