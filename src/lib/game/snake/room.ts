import { get, onValue, ref, runTransaction, update, type Unsubscribe } from 'firebase/database';
import {
  createSnakeMatch,
  resetSnakesAfterCrash,
  type SnakeDir,
  type SnakeMatch,
  type SnakeRole,
  type SnakeTap,
} from '@/lib/game/snake/engine';
import { snakeRoomPath } from '@/lib/game/paths';
import { getDatabaseInstance } from '@/lib/firebase';
import { getCurrentUserId } from '@/utils/auth';

export type SnakeRoomStatus = 'lobby' | 'countdown' | 'playing' | 'won' | 'crashed';

export type SnakeRoom = {
  parentId: string;
  childUid: string | null;
  status: SnakeRoomStatus;
  /** ISO time when the opening countdown started. */
  countdownAt: string | null;
  ready: { parent: boolean; child: boolean };
  /** Last taps of the moving side, newest last. Older taps ride along so a merged write keeps them. */
  inputs: { parent: SnakeTap[] | null; child: SnakeTap[] | null };
  match: SnakeMatch | null;
  restartRequested: boolean;
  /** Child opened the close-deal funnel. */
  childArrived: boolean;
  /** Child revealed the savings amount. */
  childJarSeen: boolean;
  /** Child chose cash or savings. */
  childPayout: 'cash' | 'save' | null;
  /** Parent confirmed the cash payout. */
  parentCashApproved: boolean;
  seq: number;
  /** Wall-clock stamp so a late poll cannot rewind a newer tick. */
  updatedAt?: number;
  /** Date.now() when the current cell of travel started. Both screens share it. */
  stepAt?: number | null;
};

const DIRS: SnakeDir[] = ['up', 'down', 'left', 'right'];

export function isSnakeRoomId(id: string): boolean {
  return /^[A-Za-z0-9_-]{6,128}$/.test(id);
}

function isDir(value: unknown): value is SnakeDir {
  return typeof value === 'string' && DIRS.includes(value as SnakeDir);
}

/** Stored as `id:dir:step|id:dir:step`. */
export function encodeSnakeTaps(taps: SnakeTap[]): string {
  return taps
    .map((tap) => (typeof tap.step === 'number' ? `${tap.id}:${tap.dir}:${tap.step}` : `${tap.id}:${tap.dir}`))
    .join('|');
}

function parseTaps(value: unknown): SnakeTap[] | null {
  if (typeof value !== 'string' || value.length === 0) return null;
  const taps: SnakeTap[] = [];
  for (const part of value.split('|')) {
    const [rawId, dir, rawStep] = part.split(':');
    const id = Number(rawId);
    const step = rawStep === undefined ? NaN : Number(rawStep);
    if (!Number.isFinite(id) || !isDir(dir)) continue;
    taps.push(Number.isFinite(step) ? { id, dir, step } : { id, dir });
  }
  return taps.length > 0 ? taps : null;
}

function isRole(value: unknown): value is SnakeRole {
  return value === 'parent' || value === 'child';
}

function isCell(value: unknown): value is { x: number; y: number } {
  if (!value || typeof value !== 'object') return false;
  const cell = value as { x?: unknown; y?: unknown };
  return typeof cell.x === 'number' && typeof cell.y === 'number';
}

function parseBody(value: unknown): SnakeMatch['parent'] | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as {
    body?: unknown;
    dir?: unknown;
    queued?: unknown;
    then?: unknown;
    picked?: unknown;
    ready?: unknown;
    tap?: unknown;
  };
  if (!Array.isArray(raw.body) || raw.body.length === 0 || !raw.body.every(isCell)) return null;
  if (!isDir(raw.dir) || !isDir(raw.queued)) return null;
  return {
    body: raw.body.map((cell) => ({ x: cell.x, y: cell.y })),
    dir: raw.dir,
    queued: raw.queued,
    then: isDir(raw.then) ? raw.then : null,
    picked: raw.picked === true,
    ready: raw.ready === true,
    tap: typeof raw.tap === 'number' ? raw.tap : 0,
  };
}

function parseMatch(value: unknown): SnakeMatch | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const parent = parseBody(raw.parent);
  const child = parseBody(raw.child);
  if (!parent || !child || !isCell(raw.food)) return null;
  if (!isRole(raw.turn)) return null;
  const phase = raw.phase === 'won' || raw.phase === 'crashed' || raw.phase === 'playing' ? raw.phase : 'playing';
  const crash =
    raw.crash === 'wall' || raw.crash === 'self' || raw.crash === 'other' ? raw.crash : null;
  return {
    parent,
    child,
    food: { x: raw.food.x, y: raw.food.y },
    score: typeof raw.score === 'number' ? raw.score : 0,
    turn: raw.turn,
    phase,
    crashedRole: isRole(raw.crashedRole) ? raw.crashedRole : null,
    crash,
    step: typeof raw.step === 'number' ? raw.step : 0,
  };
}

export function parseSnakeRoom(value: unknown): SnakeRoom | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.parentId !== 'string') return null;
  const ready = raw.ready as { parent?: unknown; child?: unknown } | undefined;
  const inputs = raw.inputs as { parent?: unknown; child?: unknown } | undefined;
  const parentInput = inputs?.parent;
  const childInput = inputs?.child;
  const status: SnakeRoomStatus =
    raw.status === 'playing' ||
    raw.status === 'countdown' ||
    raw.status === 'won' ||
    raw.status === 'crashed' ||
    raw.status === 'lobby'
      ? raw.status
      : 'lobby';
  return {
    parentId: raw.parentId,
    childUid: typeof raw.childUid === 'string' ? raw.childUid : null,
    status,
    countdownAt: typeof raw.countdownAt === 'string' ? raw.countdownAt : null,
    ready: { parent: ready?.parent === true, child: ready?.child === true },
    inputs: {
      parent: parseTaps(parentInput),
      child: parseTaps(childInput),
    },
    match: parseMatch(raw.match),
    restartRequested: raw.restartRequested === true,
    childArrived: raw.childArrived === true,
    childJarSeen: raw.childJarSeen === true,
    childPayout: raw.childPayout === 'cash' || raw.childPayout === 'save' ? raw.childPayout : null,
    parentCashApproved: raw.parentCashApproved === true,
    seq: typeof raw.seq === 'number' ? raw.seq : 0,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : undefined,
    stepAt: typeof raw.stepAt === 'number' ? raw.stepAt : null,
  };
}

function nowIso(): string {
  return new Date().toISOString();
}

export function subscribeSnakeRoom(
  parentId: string,
  onChange: (room: SnakeRoom | null) => void
): Unsubscribe {
  let unsub: Unsubscribe | null = null;
  let cancelled = false;
  void getDatabaseInstance().then((db) => {
    if (cancelled) return;
    unsub = onValue(ref(db, snakeRoomPath(parentId)), (snap) => {
      onChange(snap.exists() ? parseSnakeRoom(snap.val()) : null);
    });
  });
  return () => {
    cancelled = true;
    if (unsub) unsub();
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? { ...(value as Record<string, unknown>) } : {};
}

/** Parent opens the shared redeem match. Room id is their existing Auth uid. */
export async function openParentSnakeRoom(parentId: string): Promise<void> {
  const db = await getDatabaseInstance();
  const roomRef = ref(db, snakeRoomPath(parentId));
  const snap = await get(roomRef);
  const now = Date.now();
  if (!snap.exists()) {
    await update(roomRef, {
      parentId,
      childUid: null,
      joinCode: 'SNAKE1',
      status: 'lobby',
      countdownAt: null,
      ready: { parent: true, child: false },
      inputs: { parent: null, child: null },
      match: null,
      restartRequested: false,
      childArrived: false,
      childJarSeen: false,
      childPayout: null,
      parentCashApproved: false,
      seq: 0,
      stepAt: null,
      createdAt: nowIso(),
      updatedAt: now,
    });
    return;
  }
  const room = parseSnakeRoom(snap.val());
  if (!room || room.parentId !== parentId) {
    throw new Error('חדר המשחק לא שייך לחשבון הזה');
  }
  const replay = room.status === 'won' || room.status === 'crashed';
  if (room.status !== 'lobby' && !replay) return;
  const patch: Record<string, unknown> = {
    'ready/parent': true,
    updatedAt: now,
  };
  if (replay) {
    patch.status = 'lobby';
    patch.countdownAt = null;
    patch['ready/child'] = false;
    patch.childUid = null;
    patch.restartRequested = false;
    patch['inputs/parent'] = null;
    patch['inputs/child'] = null;
    patch.match = null;
    patch.stepAt = null;
    patch.seq = 0;
  }
  await update(roomRef, patch);
}

/** A room written this recently, past the lobby, is a close that is still going on. */
const LIVE_ROOM_MS = 10 * 60 * 1000;

/**
 * A new close starts clean. An old match must not keep moving or show an old score.
 * A match or payout that is still going on is left alone, so a parent remount or refresh
 * does not drop both players back to an empty lobby.
 * The child staying in the funnel is kept, so "מחכים שיכנס" does not ask twice.
 */
export async function resetRedeemLobby(parentId: string): Promise<void> {
  const db = await getDatabaseInstance();
  const roomRef = ref(db, snakeRoomPath(parentId));
  const snap = await get(roomRef);
  const now = Date.now();
  const existing = snap.exists() ? parseSnakeRoom(snap.val()) : null;
  const live =
    existing != null &&
    existing.status !== 'lobby' &&
    typeof existing.updatedAt === 'number' &&
    now - existing.updatedAt < LIVE_ROOM_MS;
  if (live) return;
  await update(roomRef, {
    parentId,
    childUid: existing?.childUid ?? null,
    joinCode: 'SNAKE1',
    status: 'lobby',
    countdownAt: null,
    ready: { parent: false, child: false },
    inputs: { parent: null, child: null },
    match: null,
    restartRequested: false,
    childArrived: existing?.childArrived === true,
    childJarSeen: false,
    childPayout: null,
    parentCashApproved: false,
    seq: 0,
    stepAt: null,
    createdAt: nowIso(),
    updatedAt: now,
  });
}

/** Parent creates the shared room as soon as the funnel opens, before anyone is ready. */
export async function ensureRedeemLobby(parentId: string): Promise<void> {
  const db = await getDatabaseInstance();
  const roomRef = ref(db, snakeRoomPath(parentId));
  const snap = await get(roomRef);
  if (snap.exists()) return;
  const now = Date.now();
  await update(roomRef, {
    parentId,
    childUid: null,
    joinCode: 'SNAKE1',
    status: 'lobby',
    countdownAt: null,
    ready: { parent: false, child: false },
    inputs: { parent: null, child: null },
    match: null,
    restartRequested: false,
    childArrived: false,
    childJarSeen: false,
    childPayout: null,
    parentCashApproved: false,
    seq: 0,
    stepAt: null,
    createdAt: nowIso(),
    updatedAt: now,
  });
}

/** Child opened the funnel. This does not mark them ready for the snake. */
export async function markChildArrived(
  parentId: string,
  options?: { allowSameAccount?: boolean }
): Promise<void> {
  const uid = await getCurrentUserId({ allowAnonymous: true });
  if (!uid) throw new Error('התחברות הילד נכשלה');
  const db = await getDatabaseInstance();
  const roomRef = ref(db, snakeRoomPath(parentId));
  const snap = await get(roomRef);
  if (!snap.exists()) throw new Error('ההורה עוד לא פתח את המשחק');
  const room = parseSnakeRoom(snap.val());
  if (!room) throw new Error('חדר המשחק לא תקין');
  if (room.parentId === uid && !options?.allowSameAccount) {
    throw new Error('פתחו את קישור הילד בחלון פרטי או במכשיר אחר');
  }
  if (room.childUid && room.childUid !== uid) {
    throw new Error('כבר יש ילד במשחק הזה');
  }
  if (room.childArrived && room.childUid === uid) return;
  await update(roomRef, {
    childUid: uid,
    childArrived: true,
    updatedAt: Date.now(),
  });
}

export async function markChildJarSeen(parentId: string): Promise<void> {
  const db = await getDatabaseInstance();
  const roomRef = ref(db, snakeRoomPath(parentId));
  const snap = await get(roomRef);
  const room = snap.exists() ? parseSnakeRoom(snap.val()) : null;
  if (!room || room.childJarSeen) return;
  await update(roomRef, { childJarSeen: true, updatedAt: Date.now() });
}

export async function markChildPayout(parentId: string, choice: 'cash' | 'save'): Promise<void> {
  const db = await getDatabaseInstance();
  const roomRef = ref(db, snakeRoomPath(parentId));
  const snap = await get(roomRef);
  const room = snap.exists() ? parseSnakeRoom(snap.val()) : null;
  if (!room || room.childPayout === choice) return;
  await update(roomRef, { childPayout: choice, updatedAt: Date.now() });
}

/** Child left the goal screen before confirming a save. Cash is left as the parent already saw it. */
export async function clearChildPayout(parentId: string): Promise<void> {
  const db = await getDatabaseInstance();
  const roomRef = ref(db, snakeRoomPath(parentId));
  const snap = await get(roomRef);
  const room = snap.exists() ? parseSnakeRoom(snap.val()) : null;
  if (!room || room.childPayout !== 'save') return;
  // Path update only — child RTDB rules disallow whole-room writes.
  await update(roomRef, { childPayout: null, updatedAt: Date.now() });
}

export async function markParentCashApproved(parentId: string): Promise<void> {
  const db = await getDatabaseInstance();
  const roomRef = ref(db, snakeRoomPath(parentId));
  const snap = await get(roomRef);
  const room = snap.exists() ? parseSnakeRoom(snap.val()) : null;
  if (!room || room.parentCashApproved) return;
  await update(roomRef, { parentCashApproved: true, updatedAt: Date.now() });
}

/** Child is already signed in from the deal-redeem token. This only marks them in the room. */
export async function joinChildSnakeRoom(
  parentId: string,
  options?: { allowSameAccount?: boolean }
): Promise<void> {
  const uid = await getCurrentUserId({ allowAnonymous: true });
  if (!uid) throw new Error('התחברות הילד נכשלה');
  const db = await getDatabaseInstance();
  const roomRef = ref(db, snakeRoomPath(parentId));
  const snap = await get(roomRef);
  if (!snap.exists()) throw new Error('ההורה עוד לא פתח את המשחק');
  const room = parseSnakeRoom(snap.val());
  if (!room) throw new Error('חדר המשחק לא תקין');
  if (room.parentId === uid && !options?.allowSameAccount) {
    throw new Error('פתחו את קישור הילד בחלון פרטי או במכשיר אחר');
  }
  if (room.childUid && room.childUid !== uid) {
    throw new Error('כבר יש ילד במשחק הזה');
  }
  if (room.status !== 'lobby') {
    if (room.childUid === uid) return;
    await update(roomRef, { childUid: uid, updatedAt: Date.now() });
    return;
  }
  if (room.childUid === uid && room.ready.child) return;
  await update(roomRef, {
    childUid: uid,
    'ready/child': true,
    updatedAt: Date.now(),
  });
}

export async function readSnakeRoom(parentId: string): Promise<SnakeRoom | null> {
  const db = await getDatabaseInstance();
  const snap = await get(ref(db, snakeRoomPath(parentId)));
  return snap.exists() ? parseSnakeRoom(snap.val()) : null;
}

/** Both players are in. Opening countdown, then the parent releases play. */
export async function startSnakeMatch(parentId: string): Promise<SnakeRoom | null> {
  const db = await getDatabaseInstance();
  const roomRef = ref(db, snakeRoomPath(parentId));
  const result = await runTransaction(roomRef, (current) => {
    if (current == null) return current;
    const room = parseSnakeRoom(current);
    if (!room || room.status !== 'lobby') return current;
    if (!room.ready.parent || !room.ready.child || !room.childUid) return current;
    const now = Date.now();
    return {
      ...asRecord(current),
      status: 'countdown',
      countdownAt: new Date(now).toISOString(),
      match: createSnakeMatch(),
      inputs: { parent: null, child: null },
      restartRequested: false,
      seq: 0,
      stepAt: null,
      updatedAt: now,
    };
  });
  return parseSnakeRoom(result.snapshot.val());
}

/** Opening countdown finished. Neither snake moves until its player taps a direction. */
export async function releaseSnakePlay(parentId: string): Promise<SnakeRoom | null> {
  const db = await getDatabaseInstance();
  const roomRef = ref(db, snakeRoomPath(parentId));
  const result = await runTransaction(roomRef, (current) => {
    if (current == null) return current;
    const room = parseSnakeRoom(current);
    if (!room || room.status !== 'countdown') return current;
    const stepAt = Date.now();
    return {
      ...asRecord(current),
      status: 'playing',
      stepAt,
      updatedAt: stepAt,
    };
  });
  return parseSnakeRoom(result.snapshot.val());
}

/**
 * Written straight away, with no read first. The parent clock applies taps only to the
 * snake whose turn it is, and skips ids it already applied.
 */
export async function writeSnakeInput(parentId: string, role: SnakeRole, taps: SnakeTap[]): Promise<void> {
  const db = await getDatabaseInstance();
  // Path update only — child may write `inputs/child`, not the whole room.
  await update(ref(db, snakeRoomPath(parentId)), {
    [`inputs/${role}`]: encodeSnakeTaps(taps),
    updatedAt: Date.now(),
  });
}

export async function requestSnakeRestart(parentId: string): Promise<void> {
  const db = await getDatabaseInstance();
  await update(ref(db, snakeRoomPath(parentId)), {
    restartRequested: true,
    updatedAt: Date.now(),
  });
}

/** After a fail the other player takes the turn. Score and length stay. Neither snake moves until its player taps. */
export async function continueSnakeTurn(parentId: string): Promise<SnakeRoom | null> {
  const db = await getDatabaseInstance();
  const roomRef = ref(db, snakeRoomPath(parentId));
  const result = await runTransaction(roomRef, (current) => {
    if (current == null) return current;
    const existing = parseSnakeRoom(current);
    const match = existing?.match;
    if (!existing || !match || match.phase !== 'crashed') return current;
    const crashed = match.crashedRole ?? match.turn;
    const nextTurn = crashed === 'parent' ? 'child' : 'parent';
    const stepAt = Date.now();
    return {
      ...asRecord(current),
      status: 'playing',
      inputs: { parent: null, child: null },
      restartRequested: false,
      stepAt,
      seq: existing.seq + 1,
      updatedAt: stepAt,
      match: resetSnakesAfterCrash(match, nextTurn),
    };
  });
  return parseSnakeRoom(result.snapshot.val());
}

/**
 * Parent tab is the only clock. Publish a tick it already applied, as one path update with no read.
 * Inputs are left alone so a tap that lands during the write is kept. They are cleared only
 * when the turn passed to the other snake.
 */
export async function syncSnakeRoom(room: SnakeRoom, clearInputs: boolean): Promise<void> {
  if (!room.match) return;
  const db = await getDatabaseInstance();
  const patch: Record<string, unknown> = {
    match: room.match,
    status: room.status,
    seq: room.seq,
    stepAt: typeof room.stepAt === 'number' ? room.stepAt : null,
    updatedAt: Date.now(),
  };
  if (clearInputs) {
    patch['inputs/parent'] = null;
    patch['inputs/child'] = null;
  }
  await update(ref(db, snakeRoomPath(room.parentId)), patch);
}
