'use client';

import {
  useEffect,
  useRef,
  useState,
  type AnimationEvent,
  type ReactNode,
} from 'react';
import { FunnelRootPortal } from '@/components/ui/FunnelRootPortal';
import { useFunnelViewportMetrics } from '@/components/ui/FunnelViewportContext';

/** Figma overlay gap above the sheet so the rounded top edge stays visible. */
const SHEET_TOP_GAP_PX = 38;

type DrawerPhase = 'enter' | 'exit';

/**
 * Magira host: full-viewport scrim on the funnel root (true 100dvh — escapes
 * the scaled 375 canvas / letterbox). Sheets hug content by default and cap at
 * the slot under the top gap; pass `fillHeight` for tall sheets (calculator).
 *
 * Presence: stays mounted through exit (sheet translateY 100%, scrim fade) and
 * unmounts on animationend. Nested editors can `suppressScrim` so a parent
 * scrim stays put during sheet swaps.
 */
export function TempDealDrawerScreen({
  open,
  labelledBy,
  onClose,
  children,
  fillHeight = false,
  suppressScrim = false,
  /** When false while still `open`, only the sheet exits (scrim stays). */
  sheetOpen,
}: {
  open: boolean;
  labelledBy: string;
  onClose: () => void;
  children: ReactNode;
  /** Stretch sheet to the full slot (e.g. Joystie calculator). */
  fillHeight?: boolean;
  /** Skip scrim — parent drawer already shows one (nested editor). */
  suppressScrim?: boolean;
  /**
   * Sheet visibility independent of host `open`. Defaults to `open`.
   * Use `false` while a nested sheet covers this one.
   */
  sheetOpen?: boolean;
}) {
  const sheetVisible = sheetOpen ?? open;
  const [present, setPresent] = useState(open);
  const [scrimPhase, setScrimPhase] = useState<DrawerPhase>(open ? 'enter' : 'exit');
  const [sheetPhase, setSheetPhase] = useState<DrawerPhase>(
    sheetVisible ? 'enter' : 'exit'
  );
  const prevOpen = useRef(open);
  const prevSheetVisible = useRef(sheetVisible);

  const { scale } = useFunnelViewportMetrics();
  const safeScale = scale > 0 ? scale : 1;
  const needsScale = Math.abs(safeScale - 1) > 0.001;
  /** Pre-scale size so after `transform: scale` the sheet paints inside the slot. */
  const slotPct = `${100 / safeScale}%`;

  useEffect(() => {
    const openChanged = prevOpen.current !== open;
    const sheetChanged = prevSheetVisible.current !== sheetVisible;
    prevOpen.current = open;
    prevSheetVisible.current = sheetVisible;

    if (open && openChanged) {
      setPresent(true);
      if (!suppressScrim) setScrimPhase('enter');
      if (sheetVisible) setSheetPhase('enter');
      return;
    }

    if (!open && openChanged) {
      setScrimPhase('exit');
      setSheetPhase('exit');
      return;
    }

    if (open && sheetChanged) {
      setSheetPhase(sheetVisible ? 'enter' : 'exit');
    }
  }, [open, sheetVisible, suppressScrim]);

  const finishExit = () => {
    if (!open) setPresent(false);
  };

  const onSheetAnimEnd = (event: AnimationEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (sheetPhase !== 'exit') return;
    // Nested cover: sheet hidden but host still open — keep mounted.
    if (open && !sheetVisible) return;
    finishExit();
  };

  const onScrimAnimEnd = (event: AnimationEvent<HTMLButtonElement>) => {
    if (event.target !== event.currentTarget) return;
    if (scrimPhase !== 'exit' || open) return;
    finishExit();
  };

  if (!present) return null;

  return (
    <FunnelRootPortal>
      <div
        className="absolute inset-0 z-[60] overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-hidden={!open || !sheetVisible}
        dir="rtl"
        lang="he"
      >
        {!suppressScrim ? (
          <button
            type="button"
            className={`deal-drawer-scrim absolute inset-0 bg-black/50 backdrop-blur-[25px] ${
              scrimPhase === 'exit' ? 'is-exit' : 'is-enter'
            }`}
            aria-label="סגור"
            onClick={onClose}
            onAnimationEnd={onScrimAnimEnd}
            tabIndex={sheetVisible ? 0 : -1}
          />
        ) : null}

        <div
          className={`deal-drawer-sheet absolute inset-x-0 bottom-0 z-[1] flex min-h-0 flex-col justify-end ${
            sheetPhase === 'exit' ? 'is-exit' : 'is-enter'
          }${open && !sheetVisible && sheetPhase === 'exit' ? ' is-cover-exit' : ''}`}
          style={{ top: SHEET_TOP_GAP_PX }}
          onAnimationEnd={onSheetAnimEnd}
        >
          <div
            className={`flex min-h-0 w-full flex-col ${
              fillHeight ? 'h-full' : 'h-auto max-h-full'
            }`}
            style={
              needsScale
                ? {
                    width: slotPct,
                    ...(fillHeight
                      ? { height: slotPct, maxHeight: slotPct }
                      : { maxHeight: slotPct }),
                    alignSelf: 'center',
                    transform: `scale(${safeScale})`,
                    transformOrigin: 'bottom center',
                  }
                : undefined
            }
          >
            {children}
          </div>
        </div>
      </div>
    </FunnelRootPortal>
  );
}
