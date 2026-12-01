import { GAME_WIN_SCORE } from '@/constants/game';
import { BALL_SERVE_SPEED } from '@/lib/game/ballDirection';

/** Shared test-court grid. One match drives both snakes on the same tick. */
export const SNAKE_COLS = 15;
export const SNAKE_ROWS = 17;
/**
 * Constant cells per second. 70% of the onboarding serve, then 20% slower.
 * The speed does not change for the rest of the match.
 */
export const SNAKE_SPEED = BALL_SERVE_SPEED * 0.7 * 0.8 * SNAKE_ROWS;
export const SNAKE_TICK_MS = 1000 / SNAKE_SPEED;

export type SnakeDir = 'up' | 'down' | 'left' | 'right';
export type SnakeRole = 'parent' | 'child';
export type SnakeCell = { x: number; y: number };
export type SnakeCrash = 'wall' | 'self' | 'other';
export type SnakePhase = 'playing' | 'crashed' | 'won';

export type SnakeBody = {
  /** Head is index 0. */
  body: SnakeCell[];
  dir: SnakeDir;
  queued: SnakeDir;
  /** Stays put until this side picks a direction, so an idle snake does not hit the wall. */
  ready: boolean;
};

export type SnakeMatch = {
  parent: SnakeBody;
  child: SnakeBody;
  food: SnakeCell;
  /** Shared points. Neither snake owns the score. */
  score: number;
  /** Whose snake is moving until it eats. The child moves first, then the parent, and so on. */
  turn: SnakeRole;
  phase: SnakePhase;
  crashedRole: SnakeRole | null;
  crash: SnakeCrash | null;
};

const DELTA: Record<SnakeDir, SnakeCell> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const OPPOSITE: Record<SnakeDir, SnakeDir> = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
};

function same(a: SnakeCell, b: SnakeCell): boolean {
  return a.x === b.x && a.y === b.y;
}

function keyOf(cell: SnakeCell): string {
  return `${cell.x},${cell.y}`;
}

function stepCell(cell: SnakeCell, dir: SnakeDir): SnakeCell {
  const d = DELTA[dir];
  return { x: cell.x + d.x, y: cell.y + d.y };
}

function inCourt(cell: SnakeCell): boolean {
  return cell.x >= 0 && cell.y >= 0 && cell.x < SNAKE_COLS && cell.y < SNAKE_ROWS;
}

function resolveDir(dir: SnakeDir, queued: SnakeDir): SnakeDir {
  if (queued === OPPOSITE[dir]) return dir;
  return queued;
}

/** Direction the snake will take on the next cell, including a turn that is already queued. */
export function snakeFacing(snake: SnakeBody): SnakeDir {
  return resolveDir(snake.dir, snake.queued);
}

function cellBlocked(cell: SnakeCell, blocked: SnakeCell[], own: SnakeCell[]): boolean {
  if (!inCourt(cell)) return true;
  if (blocked.some((other) => same(other, cell))) return true;
  return own.some((part) => same(part, cell));
}

/**
 * A snake already touching the frame must not start its turn by walking out of the court.
 * Face the other side of that frame first. A step along the frame is only a fallback.
 */
export function safeDir(snake: SnakeBody, blocked: SnakeCell[]): SnakeDir {
  const head = snake.body[0];
  const own = snake.body.slice(0, -1);
  const away: SnakeDir[] = [];
  for (const cell of snake.body) {
    if (cell.x <= 0) away.push('right');
    if (cell.x >= SNAKE_COLS - 1) away.push('left');
    if (cell.y <= 0) away.push('down');
    if (cell.y >= SNAKE_ROWS - 1) away.push('up');
  }
  const towardCenter: SnakeDir[] = [
    head.x < SNAKE_COLS / 2 ? 'right' : 'left',
    head.y < SNAKE_ROWS / 2 ? 'down' : 'up',
  ];
  const options = [...away, snakeFacing(snake), ...towardCenter, 'left', 'right', 'up', 'down'] as SnakeDir[];
  const seen = new Set<SnakeDir>();
  for (const dir of options) {
    if (seen.has(dir)) continue;
    seen.add(dir);
    if (!cellBlocked(stepCell(head, dir), blocked, own)) return dir;
  }
  for (const dir of ['left', 'right', 'up', 'down'] as SnakeDir[]) {
    const next = stepCell(head, dir);
    if (inCourt(next) && !blocked.some((cell) => same(cell, next))) return dir;
  }
  return away[0] ?? OPPOSITE[snakeFacing(snake)];
}

function buildSnake(head: SnakeCell, dir: SnakeDir, length: number): SnakeBody {
  const body: SnakeCell[] = [];
  let cell = head;
  const back = OPPOSITE[dir];
  for (let i = 0; i < length; i += 1) {
    body.push(cell);
    cell = stepCell(cell, back);
  }
  return { body, dir, queued: dir, ready: false };
}

function occupiedKeys(parent: SnakeCell[], child: SnakeCell[]): Set<string> {
  const taken = new Set<string>();
  for (const cell of parent) taken.add(keyOf(cell));
  for (const cell of child) taken.add(keyOf(cell));
  return taken;
}

function openCells(taken: Set<string>): SnakeCell[] {
  const cells: SnakeCell[] = [];
  for (let y = 0; y < SNAKE_ROWS; y += 1) {
    for (let x = 0; x < SNAKE_COLS; x += 1) {
      if (!taken.has(`${x},${y}`)) cells.push({ x, y });
    }
  }
  return cells;
}

function pickFood(open: SnakeCell[], parent: SnakeCell[], child: SnakeCell[]): SnakeCell | null {
  if (open.length === 0) return null;
  const heads = [parent[0], child[0]].filter((cell): cell is SnakeCell => Boolean(cell));
  const calm = open.filter((cell) =>
    heads.every((head) => Math.abs(head.x - cell.x) + Math.abs(head.y - cell.y) > 2)
  );
  const pool = calm.length > 0 ? calm : open;
  return pool[Math.floor(Math.random() * pool.length)] ?? null;
}

/** Random empty cell, preferring a spot that is not on top of either head. */
export function spawnFood(parent: SnakeCell[], child: SnakeCell[]): SnakeCell | null {
  return pickFood(openCells(occupiedKeys(parent, child)), parent, child);
}

/** Random empty cell on the half the next player drives from. */
export function spawnFoodFor(
  parent: SnakeCell[],
  child: SnakeCell[],
  forRole: SnakeRole
): SnakeCell | null {
  const open = openCells(occupiedKeys(parent, child));
  const side = open.filter((cell) =>
    forRole === 'child' ? cell.y < SNAKE_ROWS / 2 : cell.y >= SNAKE_ROWS / 2
  );
  return pickFood(side.length > 0 ? side : open, parent, child);
}

export function createSnakeMatch(): SnakeMatch {
  const parent = buildSnake({ x: 4, y: SNAKE_ROWS - 3 }, 'up', 3);
  const child = buildSnake({ x: 10, y: 2 }, 'down', 3);
  const food = spawnFood(parent.body, child.body) ?? { x: 7, y: 8 };
  return {
    parent,
    child: { ...child, ready: true },
    food,
    score: 0,
    turn: 'child',
    phase: 'playing',
    crashedRole: null,
    crash: null,
  };
}

export function queueTurn(match: SnakeMatch, role: SnakeRole, dir: SnakeDir): SnakeMatch {
  if (match.phase !== 'playing') return match;
  const snake = match[role];
  if (!inCourt(stepCell(snake.body[0], dir))) return match;
  if (!snake.ready) {
    if (dir === OPPOSITE[snake.dir]) return match;
    return { ...match, [role]: { ...snake, dir, queued: dir, ready: true } };
  }
  if (dir === OPPOSITE[snake.dir]) return match;
  if (snake.queued === dir) return match;
  return { ...match, [role]: { ...snake, queued: dir } };
}

type Intent = {
  dir: SnakeDir;
  next: SnakeCell;
  eat: boolean;
  crash: SnakeCrash | null;
};

function intentFor(snake: SnakeBody, other: SnakeCell[], food: SnakeCell): Intent {
  const dir = resolveDir(snake.dir, snake.queued);
  const next = stepCell(snake.body[0], dir);
  if (!inCourt(next)) {
    return { dir, next, eat: false, crash: 'wall' };
  }
  if (other.some((cell) => same(cell, next))) {
    return { dir, next, eat: false, crash: 'other' };
  }
  const eat = same(next, food);
  const solid = eat ? snake.body : snake.body.slice(0, -1);
  if (solid.some((cell) => same(cell, next))) {
    return { dir, next, eat: false, crash: 'self' };
  }
  return { dir, next, eat, crash: null };
}

function otherRole(role: SnakeRole): SnakeRole {
  return role === 'parent' ? 'child' : 'parent';
}

/**
 * The snake whose turn it is drives at a constant speed. Steering only changes its direction.
 * Eating grows that snake by one segment, stops it, drops random food on the other
 * player's side, and that snake starts. Touching the other snake, the court frame,
 * or its own body ends the turn.
 */
export function stepSnake(match: SnakeMatch): SnakeMatch {
  if (match.phase !== 'playing') return match;
  const role = match.turn;
  const snake = match[role];
  if (!snake.ready) return match;

  const other = match[otherRole(role)];
  const intent = intentFor(snake, other.body, match.food);
  if (intent.crash) {
    return {
      ...match,
      [role]: { ...snake, dir: intent.dir, queued: intent.dir, ready: false },
      phase: 'crashed',
      crashedRole: role,
      crash: intent.crash,
    };
  }

  const body = [intent.next, ...snake.body];
  let food = match.food;
  let score = Number.isFinite(match.score) ? match.score : 0;
  let phase: SnakePhase = match.phase;
  if (intent.eat) {
    score += 1;
    const parentBody = role === 'parent' ? body : match.parent.body;
    const childBody = role === 'child' ? body : match.child.body;
    const spawned = spawnFoodFor(parentBody, childBody, otherRole(role));
    if (!spawned || score >= GAME_WIN_SCORE) {
      phase = 'won';
      if (spawned) food = spawned;
    } else {
      food = spawned;
    }
  } else {
    body.pop();
  }

  const handoff = intent.eat && phase !== 'won';
  const nextTurn = handoff ? otherRole(role) : role;
  const starter = handoff ? match[nextTurn] : null;
  const starterDir = starter ? safeDir(starter, body) : null;
  return {
    ...match,
    [role]: { body, dir: intent.dir, queued: intent.dir, ready: !handoff },
    ...(handoff && starter && starterDir
      ? { [nextTurn]: { ...starter, dir: starterDir, queued: starterDir, ready: true } }
      : {}),
    food,
    score,
    phase,
    turn: nextTurn,
    crashedRole: null,
    crash: null,
  };
}
