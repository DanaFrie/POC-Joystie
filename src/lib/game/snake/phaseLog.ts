import type { SnakeRole } from '@/lib/game/snake/engine';
import type { SnakeRoom, SnakeRoomStatus } from '@/lib/game/snake/room';
import { createContextLogger } from '@/utils/logger';

const logger = createContextLogger('SnakePhase');

const STATUS_LABELS: Record<SnakeRoomStatus, string> = {
  lobby: 'לובי — מחכים לשני השחקנים',
  countdown: 'ספירה לאחור לפני תחילת המשחק',
  playing: 'משחק פעיל — השעון רץ אצל ההורה',
  won: 'ניצחון',
  crashed: 'התנגשות',
};

function headOf(room: SnakeRoom | null, role: SnakeRole): string | null {
  const head = room?.match?.[role].body[0];
  if (!head) return null;
  return `${head.x},${head.y}`;
}

function cellDelta(from: string | null, to: string | null): number | null {
  if (!from || !to) return null;
  const [ax, ay] = from.split(',').map(Number);
  const [bx, by] = to.split(',').map(Number);
  if (![ax, ay, bx, by].every(Number.isFinite)) return null;
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

export function logSnakeRoom(
  room: SnakeRoom,
  role: SnakeRole,
  detail?: Record<string, unknown>
): void {
  const match = room.match;
  logger.log('room snapshot', {
    role,
    status: room.status,
    statusLabel: STATUS_LABELS[room.status],
    seq: room.seq,
    stepAt: room.stepAt ?? null,
    turn: match?.turn ?? null,
    phase: match?.phase ?? null,
    childHead: headOf(room, 'child'),
    parentHead: headOf(room, 'parent'),
    childLen: match?.child.body.length ?? 0,
    parentLen: match?.parent.body.length ?? 0,
    childReady: match?.child.ready ?? false,
    parentReady: match?.parent.ready ?? false,
    ...detail,
  });
}

/** A head that skips more than one cell, or a travel stamp that runs backward. */
export function logSnakeJump(
  prev: SnakeRoom | null,
  next: SnakeRoom | null,
  role: SnakeRole
): void {
  if (!prev?.match || !next?.match) return;
  const childDelta = cellDelta(headOf(prev, 'child'), headOf(next, 'child'));
  const parentDelta = cellDelta(headOf(prev, 'parent'), headOf(next, 'parent'));
  const stepBack =
    typeof prev.stepAt === 'number' &&
    typeof next.stepAt === 'number' &&
    next.stepAt + 30 < prev.stepAt;
  const jumped = (childDelta ?? 0) > 1 || (parentDelta ?? 0) > 1;
  if (!jumped && !stepBack) return;
  logger.log('player jump', {
    role,
    seq: `${prev.seq}->${next.seq}`,
    status: `${prev.status}->${next.status}`,
    turn: `${prev.match.turn}->${next.match.turn}`,
    childHead: `${headOf(prev, 'child')}->${headOf(next, 'child')}`,
    parentHead: `${headOf(prev, 'parent')}->${headOf(next, 'parent')}`,
    childDelta,
    parentDelta,
    stepAt: `${prev.stepAt ?? 'none'}->${next.stepAt ?? 'none'}`,
    stepBack,
  });
}

export function logSnakeIgnored(
  local: SnakeRoom,
  remote: SnakeRoom,
  role: SnakeRole
): void {
  logger.log('ignored older snapshot', {
    role,
    localSeq: local.seq,
    remoteSeq: remote.seq,
    localStatus: local.status,
    remoteStatus: remote.status,
    localStepAt: local.stepAt ?? null,
    remoteStepAt: remote.stepAt ?? null,
    localChild: headOf(local, 'child'),
    remoteChild: headOf(remote, 'child'),
    localParent: headOf(local, 'parent'),
    remoteParent: headOf(remote, 'parent'),
  });
}

export function logSnakeCourt(
  detail: Record<string, unknown>
): void {
  logger.log('court', detail);
}
