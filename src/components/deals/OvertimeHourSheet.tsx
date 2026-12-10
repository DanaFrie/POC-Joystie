'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { DealDrawerScreen } from '@/components/deals/DealDrawerScreen';
import {
  FunnelViewportProvider,
  type FunnelViewportMetrics,
} from '@/components/ui/FunnelViewportContext';
import { DEAL_SETUP_ASSETS } from '@/constants/deal-setup';

/** Figma 15121:50605 — «מה זה שעת מסך חורגת?» bottom sheet. */
export function OvertimeHourSheet({
  open,
  onClose,
  childName,
}: {
  open: boolean;
  onClose: () => void;
  childName: string;
}) {
  return (
    <DealDrawerScreen
      open={open}
      labelledBy="overtime-hour-title"
      onClose={onClose}
    >
      <div className="v03-oauth-terms-sheet relative flex h-auto max-h-full min-h-0 w-full flex-col items-end overflow-hidden rounded-t-[32px] border-t border-white bg-[#092125] px-6 pt-[30px] pb-[max(32px,env(safe-area-inset-bottom))] backdrop-blur-[25px]">
        <div
          className="pointer-events-none absolute bottom-[-40px] left-[-63px] size-[176px] rounded-full"
          style={{
            background: 'rgba(0, 231, 162, 0.55)',
            filter: 'blur(100px)',
          }}
          aria-hidden
        />
        <div className="flex w-full items-center justify-start px-[15px]">
          <div className="flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-full bg-[#14353c]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={DEAL_SETUP_ASSETS.circleQuestion}
              alt=""
              width={38}
              height={38}
            />
          </div>
        </div>
        <div className="flex min-h-0 w-full flex-col gap-6 overflow-y-auto v03-scroll-hidden">
          <div className="flex w-full flex-col items-end gap-3">
            <h2
              id="overtime-hour-title"
              className="w-full px-[15px] text-center font-rubik text-[30px] font-bold leading-[1.15] tracking-[-0.9px] text-white"
            >
              מה זה שעת מסך חורגת?
            </h2>
            <div className="flex w-full flex-col gap-5 px-[15px] text-right font-rubik text-[16px] font-normal leading-[1.28] tracking-[-0.32px] text-[#e3edea]">
              <p>
                שעה חורגת היא כל שעת מסך מעבר לזמן היומי שסיכמתם. למשל, אם קבעתם יעד של שעה וחצי ביום, רק הזמן שמעבר לשעה וחצי יתחיל לשחוק את דמי הכיס.
              </p>
              <p>
                הרעיון מבוסס על עיקרון <span className="font-bold">״המנה היומית״</span>: בדיוק כמו עם ממתקים, אפשר ליהנות גם ממסכים, אבל כדאי להגדיר מראש מהי המנה המתאימה.
              </p>
              <p>
                {`כן, הזמן שסיכמתם עליו הוא המנה היומית שבחרת עבור ${childName} - הוא יכול ליהנות ממנה ועדיין לשמור על התגמול. רק אם הוא בוחר לחרוג מעבר - מתחילה השחיקה.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-12 w-full shrink-0 items-center justify-center rounded-[18px] bg-white px-[15px] font-rubik text-[16px] font-bold leading-[1.28] tracking-[-0.32px] text-[#092125] shadow-[2px_2px_20px_rgba(109,109,109,0.15)]"
          >
            הבנתי
          </button>
        </div>
      </div>
    </DealDrawerScreen>
  );
}

/** Dashboard host so the sheet can portal onto the phone frame. */
export function OvertimeHourSheetHost({
  open,
  onClose,
  childName,
}: {
  open: boolean;
  onClose: () => void;
  childName: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [metrics, setMetrics] = useState<FunnelViewportMetrics | null>(null);

  useLayoutEffect(() => {
    if (!open) return undefined;
    const el = hostRef.current;
    if (!el) return undefined;
    const measure = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;
      if (width <= 0 || height <= 0) return;
      setMetrics({
        scale: 1,
        offsetX: 0,
        offsetY: 0,
        designWidth: width,
        viewportWidth: width,
        viewportHeight: height,
        needsVerticalScroll: false,
        usableCanvasHeightPx: height,
        canvasHeightPx: height,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [open]);

  if (!open) return null;

  return (
    <div ref={hostRef} data-v03-funnel className="absolute inset-0 z-[75]">
      {metrics ? (
        <FunnelViewportProvider isDesktop={false} metrics={metrics} layoutReady>
          <OvertimeHourSheet open onClose={onClose} childName={childName} />
        </FunnelViewportProvider>
      ) : null}
    </div>
  );
}
