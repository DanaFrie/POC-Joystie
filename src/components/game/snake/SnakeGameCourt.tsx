'use client';

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { GAME_WIN_SCORE } from '@/constants/game';
import {
  SNAKE_COLS,
  SNAKE_ROWS,
  SNAKE_SPEED,
  snakeFacing,
  type SnakeDir,
  type SnakeMatch,
  type SnakeRole,
} from '@/lib/game/snake/engine';
import { viewAhead, viewCell } from '@/lib/game/snake/view';
import { logSnakeCourt } from '@/lib/game/snake/phaseLog';

/** Figma court board — 343×502 @ top 42 (15282:76712 / 76705). */
const COURT_W = 343;
const COURT_H = 502;
/** Figma snake tile — ~25.29 rounded square. */
const SNAKE_CELL = 25;

const ARROWS = {
  up: '/deals/redeem-arrow-up.svg',
  down: '/deals/redeem-arrow-down.svg',
  left: '/deals/redeem-arrow-left.svg',
  right: '/deals/redeem-arrow-right.svg',
} as const;

/** Figma snake head. The art points down. */
const SNAKE_HEAD = '/deals/redeem-snake-head.svg';
const HEAD_TURN: Record<SnakeDir, number> = { down: 0, left: 90, up: 180, right: -90 };

/** Figma grid strokes: white rows at 10%, white columns at 5%. */
const GRID_ROW = 'rgba(255,255,255,0.1)';
const GRID_COL = 'rgba(255,255,255,0.05)';

function gridStyle(pitchX: number, pitchY: number, offsetX: number, offsetY: number) {
  return {
    backgroundImage: `linear-gradient(to bottom, ${GRID_ROW} 1px, transparent 1px), linear-gradient(to right, ${GRID_COL} 1px, transparent 1px)`,
    backgroundSize: `${pitchX}px ${pitchY}px`,
    backgroundPosition: `${offsetX}px ${offsetY}px`,
  };
}

/** Teal / purple snake cell — Figma ~25.29 rounded square. The head is the tapered Figma shape. */
function SnakeCell({
  left,
  top,
  dimmed,
  purple,
  head = false,
  facing = 'down',
  size = SNAKE_CELL,
  marker = false,
}: {
  left: number;
  top: number;
  dimmed?: boolean;
  purple?: boolean;
  head?: boolean;
  facing?: SnakeDir;
  size?: number;
  /** Live tile. The board moves it every frame without rendering the screen again. */
  marker?: boolean;
}) {
  if (head) {
    return (
      <div
        data-cell={marker ? '' : undefined}
        data-head={marker ? '' : undefined}
        className={`absolute ${dimmed ? 'opacity-30' : ''}`}
        style={{ left, top, width: size, height: size, transform: `rotate(${HEAD_TURN[facing]}deg)` }}
        aria-hidden
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={SNAKE_HEAD} alt="" width={26} height={26} className="block h-full w-full" draggable={false} />
      </div>
    );
  }
  return (
    <div
      data-cell={marker ? '' : undefined}
      className={`absolute rounded-[7px] ${
        purple
          ? 'bg-[#9F29FF]'
          : dimmed
            ? 'bg-[rgba(0,255,179,0.3)]'
            : 'bg-[#00FFB3]'
      }`}
      style={{ left, top, width: size, height: size }}
      aria-hidden
    />
  );
}

/** Figma tile is ~25px. The stroke is the court edge, and a tile never crosses it. */
const LIVE_TILE = SNAKE_CELL;
/** How far the head may press toward the stroke. The tile still ends inside the frame. */
const FRAME_PRESS = 0.18;
const SNAKE_CELL_MS = 1000 / SNAKE_SPEED;

/** One square per cell. Neighbors touch the frame and each other, and never stack. */
function boardMetrics(width: number, height: number): { pitchX: number; pitchY: number; size: number } {
  const spanX = Math.max(SNAKE_COLS - 1 + FRAME_PRESS * 2, 1);
  const spanY = Math.max(SNAKE_ROWS - 1 + FRAME_PRESS * 2, 1);
  const fit = Math.max(1, Math.min(LIVE_TILE, width / spanX, height / spanY));
  const pitchX = (width - fit) / spanX;
  const pitchY = (height - fit) / spanY;
  /** A short court packs rows closer than a tile. Keep a 1px seam so segments never overlap. */
  const size = Math.max(1, Math.min(fit, pitchX - 1, pitchY - 1));
  return { pitchX, pitchY, size };
}

/** Top and bottom rows sit on the frame, the same way the side columns do. */
function placeCell(
  metrics: { pitchX: number; pitchY: number },
  x: number,
  y: number
): { left: number; top: number } {
  return {
    left: (x + FRAME_PRESS) * metrics.pitchX,
    top: (y + FRAME_PRESS) * metrics.pitchY,
  };
}

function slideOf(stepAt: number | null, moving: boolean): number {
  if (!moving || stepAt == null) return 0;
  return Math.min(1, Math.max(0, (Date.now() - stepAt) / SNAKE_CELL_MS));
}

function realCrash(match: SnakeMatch): boolean {
  return (
    match.phase === 'crashed' &&
    (match.crash === 'wall' || match.crash === 'other' || match.crash === 'self')
  );
}

function pressIntoFrame(x: number, y: number): { x: number; y: number } {
  return {
    x: Math.min(SNAKE_COLS - 1 + FRAME_PRESS, Math.max(-FRAME_PRESS, x)),
    y: Math.min(SNAKE_ROWS - 1 + FRAME_PRESS, Math.max(-FRAME_PRESS, y)),
  };
}

/**
 * Where a segment is drawn. The head follows the queued turn.
 * A hit stays on the frame, the other snake, or its own body instead of snapping back.
 */
function drawnCell(
  match: SnakeMatch,
  snakeRole: SnakeRole,
  index: number,
  slide: number,
  viewer: SnakeRole
): { x: number; y: number } {
  const snake = match[snakeRole];
  const from = viewCell(viewer, snake.body[index]);
  const contact = realCrash(match) && match.crashedRole === snakeRole;
  const moving = match.phase === 'playing' && match.turn === snakeRole && snake.ready && slide > 0;
  const travel = contact ? 1 : moving ? slide : 0;
  if (travel <= 0) return from;
  const to =
    index === 0
      ? viewAhead(viewer, snake.body[0], snakeFacing(snake))
      : viewCell(viewer, snake.body[index - 1]);
  return pressIntoFrame(from.x + (to.x - from.x) * travel, from.y + (to.y - from.y) * travel);
}

function LiveSnakeBoard({
  match,
  viewer,
  stepAt,
}: {
  match: SnakeMatch;
  viewer: SnakeRole;
  stepAt: number | null;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const dataRef = useRef({ match, viewer, stepAt });
  const traceRef = useRef<{ w: number; h: number; child: string; parent: string } | null>(null);
  /**
   * A late snapshot must start its glide now. The parent's stamp is already one cell old.
   * The glide restarts on a new cell or when the snake starts, not on every new stamp,
   * so the parent's start stamp arriving after the child's own start does not pull it back.
   */
  const seenStepRef = useRef<{ key: string | null; seenAt: number }>({
    key: null,
    seenAt: 0,
  });
  dataRef.current = { match, viewer, stepAt };

  const paint = () => {
    const root = rootRef.current;
    const data = dataRef.current;
    if (!root || root.clientWidth <= 0 || root.clientHeight <= 0) return;
    try {
    const remoteStep = data.stepAt;
    const mover = data.match[data.match.turn];
    const stepKey =
      remoteStep == null ? null : `${data.match.turn}:${data.match.step}:${mover.ready ? 1 : 0}`;
    if (stepKey == null) {
      seenStepRef.current.key = null;
    } else if (seenStepRef.current.key !== stepKey) {
      seenStepRef.current = { key: stepKey, seenAt: Date.now() };
    }
    const moving = Boolean(
      data.match.phase === 'playing' && data.match[data.match.turn].ready
    );
    const slide = slideOf(remoteStep == null ? null : seenStepRef.current.seenAt, moving);
    const metrics = boardMetrics(root.clientWidth, root.clientHeight);
    const grid = root.querySelector<HTMLElement>('[data-grid]');
    if (grid) {
      const gap = metrics.pitchX - metrics.size;
      const lineX = FRAME_PRESS * metrics.pitchX + metrics.size + gap / 2 - 0.5;
      const lineY = FRAME_PRESS * metrics.pitchY + metrics.size + (metrics.pitchY - metrics.size) / 2 - 0.5;
      Object.assign(grid.style, gridStyle(metrics.pitchX, metrics.pitchY, lineX, lineY));
    }
    const nodes = root.querySelectorAll<HTMLElement>('[data-cell]');
    let node = 0;
    let childAt: { left: number; top: number } | null = null;
    let parentAt: { left: number; top: number } | null = null;
    for (const snakeRole of ['child', 'parent'] as const) {
      data.match[snakeRole].body.forEach((_, index) => {
        const el = nodes[node];
        node += 1;
        if (!el) return;
        const cell = drawnCell(data.match, snakeRole, index, slide, data.viewer);
        const at = placeCell(metrics, cell.x, cell.y);
        if (index === 0) {
          if (snakeRole === 'child') childAt = at;
          else parentAt = at;
          el.style.transform = `rotate(${HEAD_TURN[snakeFacing(data.match[snakeRole])]}deg)`;
        }
        el.style.left = `${at.left}px`;
        el.style.top = `${at.top}px`;
        el.style.width = `${metrics.size}px`;
        el.style.height = `${metrics.size}px`;
      });
    }
    const food = nodes[node];
    if (food) {
      const foodCell = viewCell(data.viewer, data.match.food);
      const at = placeCell(metrics, foodCell.x, foodCell.y);
      food.style.left = `${at.left}px`;
      food.style.top = `${at.top}px`;
      food.style.width = `${metrics.size}px`;
      food.style.height = `${metrics.size}px`;
    }
    if (data.viewer === 'child') {
      const width = root.clientWidth;
      const height = root.clientHeight;
      const spot = (point: { left: number; top: number } | null) =>
        point ? `${Math.round(point.left)},${Math.round(point.top)}` : 'none';
      const jumped = (from: string, point: { left: number; top: number } | null) => {
        if (!point || from === 'none') return 0;
        const [x, y] = from.split(',').map(Number);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return 0;
        return Math.hypot(point.left - x, point.top - y);
      };
      const prev = traceRef.current;
      const limit = Math.max(metrics.pitchX, metrics.pitchY) * 0.35;
      if (!prev || Math.abs(prev.w - width) >= 1 || Math.abs(prev.h - height) >= 1) {
        logSnakeCourt({
          event: 'resize',
          from: prev ? `${prev.w}x${prev.h}` : 'none',
          to: `${Math.round(width)}x${Math.round(height)}`,
          pitch: `${metrics.pitchX.toFixed(1)}x${metrics.pitchY.toFixed(1)}`,
        });
      }
      if (prev && jumped(prev.child, childAt) > limit) {
        logSnakeCourt({
          event: 'child-pixel-jump',
          from: prev.child,
          to: spot(childAt),
          px: Math.round(jumped(prev.child, childAt)),
          stepAt: data.stepAt,
          slide: Number(slide.toFixed(2)),
        });
      }
      if (prev && jumped(prev.parent, parentAt) > limit) {
        logSnakeCourt({
          event: 'parent-pixel-jump',
          from: prev.parent,
          to: spot(parentAt),
          px: Math.round(jumped(prev.parent, parentAt)),
          stepAt: data.stepAt,
          slide: Number(slide.toFixed(2)),
        });
      }
      traceRef.current = { w: width, h: height, child: spot(childAt), parent: spot(parentAt) };
    }
    } catch {
      /* A bad frame must not reset the funnel. */
    }
  };

  useLayoutEffect(() => {
    paint();
  });

  useEffect(() => {
    let raf = 0;
    const frame = () => {
      paint();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [viewer]);

  return (
    <div ref={rootRef} className="absolute inset-0">
      <div data-grid className="pointer-events-none absolute inset-0" aria-hidden />
      {(['child', 'parent'] as const).map((snakeRole) =>
        match[snakeRole].body.map((_, index) => (
          <SnakeCell
            key={`${snakeRole}-${index}`}
            marker
            left={0}
            top={0}
            size={LIVE_TILE}
            head={index === 0}
            facing={snakeFacing(match[snakeRole])}
            dimmed={match.turn !== snakeRole}
          />
        ))
      )}
      <SnakeCell marker left={0} top={0} size={LIVE_TILE} purple />
    </div>
  );
}

/**
 * Snake court as a CSS div (Figma Rectangle 6593) — border + fill, no ring/grid asset.
 * Static art is the invite backdrop. A live match draws both snakes from the shared room.
 */
export function SnakeGameCourt({
  score,
  gameTurn,
  dimmed,
  match,
  viewer,
  stepAt = null,
}: {
  score: number;
  gameTurn: 'child' | 'parent';
  /** Invite backdrop — mute the board. */
  dimmed?: boolean;
  /** Shared match. Omit on the invite backdrop. */
  match?: SnakeMatch | null;
  viewer?: SnakeRole;
  /** When the current cell of travel started. Both screens use the same stamp. */
  stepAt?: number | null;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const el = hostRef.current;
    if (!el) return undefined;
    const sync = () => {
      const byW = el.clientWidth / COURT_W;
      const byH = el.clientHeight / COURT_H;
      setScale(Math.min(1, byW, byH));
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={hostRef}
      className={`relative mx-auto flex min-h-0 w-full max-w-[343px] flex-1 items-start justify-center overflow-hidden ${
        dimmed ? 'opacity-40' : ''
      }`}
    >
      <div
        className={
          match && viewer
            ? 'absolute inset-0'
            : 'absolute left-1/2 top-0 origin-top'
        }
        style={
          match && viewer
            ? undefined
            : {
                width: COURT_W,
                height: COURT_H,
                transform: `translateX(-50%) scale(${scale})`,
              }
        }
      >
        <div
          className="relative h-full w-full overflow-hidden rounded-[25px] border border-[#97ABB1] bg-white/5"
          dir="ltr"
        >
          {match && viewer ? null : (
            <div
              className="pointer-events-none absolute inset-0 z-[2]"
              style={gridStyle(SNAKE_CELL + 1, SNAKE_CELL + 1, 7, 22)}
              aria-hidden
            />
          )}
          {/*
            Score disc — Figma Frame 1430108694 / Ellipse 383 (white 10% circle).
            Not the turquoise progress ring from BallGameScoreRing.
          */}
          <div
            className={`pointer-events-none absolute left-1/2 z-[1] h-[297px] w-[280px] -translate-x-1/2 ${
              match && viewer ? 'top-1/2 -translate-y-1/2' : 'top-[94px]'
            }`}
            aria-live="polite"
            aria-label={`${score} מתוך ${GAME_WIN_SCORE} נקודות`}
          >
            <div
              className="absolute left-[11px] top-[26px] h-[258px] w-[258px] rounded-full"
              style={{ background: 'rgba(255, 255, 255, 0.1)' }}
              aria-hidden
            />
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <p
                className="font-simpler text-[108px] font-black leading-[1.2]"
                style={{
                  color: 'rgba(255, 255, 255, 0.34)',
                  textShadow: '0 0 17px rgba(255,255,255,0.35)',
                }}
              >
                {score}
              </p>
              <p
                className="mt-[-16px] font-simpler text-[33px] font-bold leading-none"
                style={{ color: 'rgba(255, 255, 255, 0.34)' }}
              >
                {`מתוך ${GAME_WIN_SCORE}`}
              </p>
            </div>
          </div>

          {match && viewer ? (
            <div className="absolute inset-0 z-[2]">
              <LiveSnakeBoard match={match} viewer={viewer} stepAt={stepAt} />
            </div>
          ) : (
            <>
              {/* Child snake — Figma Frame 1597882970 @ 38,67 → court-relative 22,25 */}
              <div className="absolute left-[22px] top-[25px] z-[2] h-[214px] w-[251px]">
                <div className={gameTurn === 'parent' ? 'opacity-30' : undefined}>
                  <SnakeCell left={9} top={23} />
                  <SnakeCell left={41} top={23} />
                  <SnakeCell left={72} top={23} />
                  <SnakeCell left={102} top={23} />
                  <SnakeCell left={134} top={23} />
                  <SnakeCell left={163} top={23} />
                  <SnakeCell left={9} top={52} head facing="down" />
                </div>
                <SnakeCell left={235} top={23} purple />
              </div>

              {/* Parent snake — Figma Frame 1597882986 @ 60,420 → court-relative 44,378 */}
              <div className="absolute left-[44px] top-[378px] z-[2] h-[57px] w-[179px]">
                <SnakeCell left={0} top={32} dimmed={gameTurn === 'child'} />
                <SnakeCell left={32} top={32} dimmed={gameTurn === 'child'} />
                <SnakeCell left={63} top={32} dimmed={gameTurn === 'child'} />
                <SnakeCell left={93} top={32} dimmed={gameTurn === 'child'} />
                <SnakeCell left={125} top={32} dimmed={gameTurn === 'child'} />
                <SnakeCell left={154} top={32} dimmed={gameTurn === 'child'} />
                <SnakeCell left={154} top={0} head facing="up" dimmed={gameTurn === 'child'} />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Figma D-pad — 50.27 tiles + arrow SVGs (15282:76712 / 76705). */
export function SnakeGameDPad({
  onDir,
  dimmed,
}: {
  onDir: (dir: SnakeDir) => void;
  /** Other player's turn — Figma opacity-30, non-interactive. */
  dimmed?: boolean;
}) {
  const btn =
    'absolute flex h-[50px] w-[50px] touch-manipulation select-none items-center justify-center rounded-[10px] disabled:pointer-events-none';
  const btnBg = { backgroundColor: 'rgba(255, 255, 255, 0.15)' } as const;
  /** Steer on press, not on release. Keyboard activation still comes through click. */
  const press = (dir: SnakeDir) => ({
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
      event.preventDefault();
      onDir(dir);
    },
    onClick: (event: MouseEvent<HTMLButtonElement>) => {
      if (event.detail === 0) onDir(dir);
    },
  });
  return (
    <div
      className={`relative h-[155px] w-[158px] shrink-0 transition-opacity duration-200 ${dimmed ? 'opacity-30' : ''}`}
      dir="ltr"
    >
      <button
        type="button"
        className={`${btn} left-0 top-[54px]`}
        style={btnBg}
        aria-label="שמאלה"
        disabled={dimmed}
        {...press('left')}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={ARROWS.left} alt="" width={30} height={30} className="h-[30px] w-[30px]" draggable={false} />
      </button>
      <button
        type="button"
        className={`${btn} left-[53px] top-0`}
        style={btnBg}
        aria-label="למעלה"
        disabled={dimmed}
        {...press('up')}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={ARROWS.up} alt="" width={30} height={30} className="h-[30px] w-[30px]" draggable={false} />
      </button>
      <button
        type="button"
        className={`${btn} left-[53px] top-[105px]`}
        style={btnBg}
        aria-label="למטה"
        disabled={dimmed}
        {...press('down')}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={ARROWS.down} alt="" width={30} height={30} className="h-[30px] w-[30px]" draggable={false} />
      </button>
      <button
        type="button"
        className={`${btn} left-[107px] top-[54px]`}
        style={btnBg}
        aria-label="ימינה"
        disabled={dimmed}
        {...press('right')}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={ARROWS.right} alt="" width={30} height={30} className="h-[30px] w-[30px]" draggable={false} />
      </button>
    </div>
  );
}
