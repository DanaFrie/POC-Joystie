'use client';

import { useEffect, useRef, useState } from 'react';
import {
  queueTurn,
  SNAKE_SPEED,
  stepSnake,
  type SnakeDir,
  type SnakeRole,
} from '@/lib/game/snake/engine';
import { shouldStartPlayFromCountdown } from '@/lib/game/stallGuards';
import {
  continueSnakeTurn,
  joinChildSnakeRoom,
  openParentSnakeRoom,
  readSnakeRoom,
  releaseSnakePlay,
  requestSnakeRestart,
  startSnakeMatch,
  subscribeSnakeRoom,
  syncSnakeRoom,
  writeSnakeInput,
  type SnakeRoom,
} from '@/lib/game/snake/room';
import { screenDirToWorld } from '@/lib/game/snake/view';
import { logSnakeIgnored, logSnakeJump, logSnakeRoom } from '@/lib/game/snake/phaseLog';

/** A steer belongs to the snake that is moving. An older arrow must not turn the next snake. */
function mergeInputs(current: SnakeRoom, next: SnakeRoom): SnakeRoom['inputs'] {
  const turn = current.match?.phase === 'playing' ? current.match.turn : null;
  return {
    parent: turn === 'parent' ? (next.inputs.parent ?? current.inputs.parent) : current.inputs.parent,
    child: turn === 'child' ? (next.inputs.child ?? current.inputs.child) : current.inputs.child,
  };
}

/** The child's arrow is local until the parent clock has turned the body that way. */
function preserveSteer(current: SnakeRoom, next: SnakeRoom): SnakeRoom {
  const match = next.match;
  const localMatch = current.match;
  if (!match || match.phase !== 'playing' || !localMatch || localMatch.phase !== 'playing') return next;
  if (match.turn !== localMatch.turn) return next;
  const turn = match.turn;
  const local = current.inputs[turn];
  if (!local) return next;
  const snake = match[turn];
  if (snake.queued === local || snake.dir === local) return next;
  return { ...next, inputs: { ...next.inputs, [turn]: local } };
}

/** A slow poll must not rewind a step. An older failure must not cover a match that is still running. */
function keepLatest(current: SnakeRoom | null, next: SnakeRoom | null): SnakeRoom | null {
  if (!next) return current;
  if (!current) return next;
  if (next.seq > current.seq) return preserveSteer(current, next);
  if (next.seq < current.seq) {
    const newerWrite =
      typeof next.updatedAt === 'number' &&
      typeof current.updatedAt === 'number' &&
      next.updatedAt > current.updatedAt;
    if (!newerWrite) return current;
    if (next.status === 'lobby' || next.status === 'countdown') return next;
    return applyChoice({ ...current, inputs: mergeInputs(current, next) }, next);
  }
  if (current.status === 'playing' && next.status === 'crashed') {
    return applyChoice(current, next);
  }
  if (next.status !== current.status) return next;
  const inputs = mergeInputs(current, next);
  const stepAt =
    typeof next.stepAt === 'number' &&
    (typeof current.stepAt !== 'number' || next.stepAt >= current.stepAt)
      ? next.stepAt
      : current.stepAt;
  if (current.status !== 'playing') {
    return applyChoice({ ...next, inputs, stepAt }, next);
  }
  if (
    inputs.parent === current.inputs.parent &&
    inputs.child === current.inputs.child &&
    stepAt === current.stepAt
  ) {
    return applyChoice(current, next);
  }
  return applyChoice({ ...current, inputs, stepAt }, next);
}

/** A payout choice does not bump the match clock, so a step merge must not drop it. */
function applyChoice(kept: SnakeRoom, incoming: SnakeRoom): SnakeRoom {
  const incomingNewer =
    typeof incoming.updatedAt === 'number' &&
    (typeof kept.updatedAt !== 'number' || incoming.updatedAt >= kept.updatedAt);
  const childPayout = incomingNewer
    ? incoming.childPayout
    : (kept.childPayout ?? incoming.childPayout);
  const parentCashApproved = incomingNewer
    ? incoming.parentCashApproved
    : kept.parentCashApproved || incoming.parentCashApproved;
  if (
    childPayout === kept.childPayout &&
    parentCashApproved === kept.parentCashApproved
  ) {
    return kept;
  }
  return { ...kept, childPayout, parentCashApproved };
}

/** Put the latest steer on the moving snake before the next cell, so a turn is not lost to the crash check. */
function applyInput(room: SnakeRoom | null): SnakeRoom | null {
  if (!room?.match || room.match.phase !== 'playing') return room;
  const steer = room.inputs[room.match.turn];
  if (!steer) return room;
  const match = queueTurn(room.match, room.match.turn, steer);
  if (match === room.match) return room;
  return { ...room, match };
}

function errorText(error: unknown): string {
  const message =
    error && typeof error === 'object' && 'message' in error
      ? String((error as { message: string }).message)
      : '';
  if (message) return message;
  return 'שגיאה במשחק';
}

/**
 * One redeem snake match in Realtime Database, keyed by the parent's Auth uid.
 * The child arrives with the deal-redeem token and joins that room.
 * The parent window is the only clock. The child only sends a direction.
 */
export function useRedeemSnakeSession(
  role: SnakeRole,
  active: boolean,
  parentId: string | null,
  allowSameAccount = false
) {
  const [room, setRoom] = useState<SnakeRoom | null>(null);
  const [error, setError] = useState<string | null>(null);
  const roomRef = useRef<SnakeRoom | null>(null);
  const starting = useRef(false);
  const releasing = useRef(false);
  const pendingSync = useRef<SnakeRoom[]>([]);
  const syncing = useRef(false);
  const applyRoomRef = useRef<(room: SnakeRoom | null) => void>(() => undefined);

  useEffect(() => {
    const merged = keepLatest(roomRef.current, room);
    roomRef.current = applyInput(merged);
  }, [room]);

  useEffect(() => {
    if (!active || !parentId) return undefined;
    let cancelled = false;

    void (async () => {
      try {
        if (cancelled) return;
        if (role === 'parent') {
          await openParentSnakeRoom(parentId);
          return;
        }
        await joinChildSnakeRoom(parentId, { allowSameAccount });
      } catch (error) {
        if (!cancelled) setError(errorText(error));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [active, role, parentId, allowSameAccount]);

  useEffect(() => {
    if (!parentId) return undefined;
    const applyRoom = (next: SnakeRoom | null) => {
      const prev = roomRef.current;
      const merged = keepLatest(prev, next);
      const shown = applyInput(merged);
      if (role === 'child' && next && prev && shown === prev && next.seq < prev.seq) {
        logSnakeIgnored(prev, next, role);
      }
      if (role === 'child' && shown && shown !== prev) {
        logSnakeRoom(shown, role);
        logSnakeJump(prev, shown, role);
      }
      roomRef.current = shown;
      setRoom(shown);
      if (next) setError(null);
    };
    applyRoomRef.current = applyRoom;
    return subscribeSnakeRoom(parentId, applyRoom);
  }, [parentId, role]);

  useEffect(() => {
    if (!active || role !== 'child' || !parentId) return undefined;
    if (room && room.status !== 'lobby') return undefined;
    if (room?.ready.child && room.childUid) return undefined;
    const join = () => {
      void joinChildSnakeRoom(parentId, { allowSameAccount }).catch((error) =>
        setError(errorText(error))
      );
    };
    const id = window.setInterval(join, 1000);
    return () => window.clearInterval(id);
  }, [active, role, parentId, allowSameAccount, room?.status, room?.ready.child, room?.childUid]);

  useEffect(() => {
    if (role !== 'parent' || !active || !parentId || !room) return;
    if (room.status !== 'lobby') return;
    if (!room.ready.parent || !room.ready.child || !room.childUid) return;
    if (starting.current) return;
    starting.current = true;
    void startSnakeMatch(parentId)
      .then((next) => {
        if (next) applyRoomRef.current(next);
      })
      .catch((error) => setError(errorText(error)))
      .finally(() => {
        starting.current = false;
      });
  }, [role, active, parentId, room]);

  useEffect(() => {
    if (role !== 'parent' || !active || !parentId || room?.status !== 'countdown') return undefined;
    const countdownAt = room.countdownAt;
    const observedAtMs = Date.now();
    const id = window.setInterval(() => {
      if (releasing.current) return;
      if (
        !shouldStartPlayFromCountdown({
          phase: 'countdown',
          countdownAt,
          observedAtMs,
          nowMs: Date.now(),
        })
      ) {
        return;
      }
      releasing.current = true;
      void releaseSnakePlay(parentId)
        .then((next) => applyRoomRef.current(next))
        .catch((error) => setError(errorText(error)))
        .finally(() => {
          releasing.current = false;
        });
    }, 100);
    return () => window.clearInterval(id);
  }, [role, active, parentId, room?.status, room?.countdownAt]);

  const publish = (next: SnakeRoom) => {
    pendingSync.current.push(next);
    const drain = () => {
      if (syncing.current) return;
      syncing.current = true;
      void (async () => {
        while (pendingSync.current.length > 0) {
          const snapshot = pendingSync.current.shift();
          if (!snapshot) break;
          try {
            await syncSnakeRoom(snapshot);
          } catch {
            /* a later tick still sends the steps that were kept */
          }
        }
        syncing.current = false;
        if (pendingSync.current.length > 0) drain();
      })();
    };
    drain();
  };

  useEffect(() => {
    if (role !== 'parent' || !active || !parentId) return undefined;
    if (room?.status !== 'playing') return undefined;
    const cellMs = 1000 / SNAKE_SPEED;
    let raf = 0;
    let checking = false;
    let cancelled = false;

    const commit = (current: SnakeRoom, nextMatch: NonNullable<SnakeRoom['match']>) => {
      const status =
        nextMatch.phase === 'won' ? 'won' : nextMatch.phase === 'crashed' ? 'crashed' : 'playing';
      const stepped = current.match?.turn;
      const inputs =
        !stepped || nextMatch.turn !== stepped
          ? { parent: null, child: null }
          : { ...current.inputs, [stepped]: null };
      const next: SnakeRoom = {
        ...current,
        match: nextMatch,
        inputs,
        status,
        seq: current.seq + 1,
        stepAt: Date.now(),
        updatedAt: Date.now(),
      };
      roomRef.current = next;
      setRoom(next);
      publish(next);
    };

    const frame = () => {
      const current = roomRef.current;
      const match = current?.match;
      const moving =
        current?.status === 'playing' && match?.phase === 'playing' && match[match.turn].ready;
      if (current && match && moving && !checking) {
        if (typeof current.stepAt !== 'number') {
          const started: SnakeRoom = { ...current, stepAt: Date.now(), updatedAt: Date.now() };
          roomRef.current = started;
          setRoom(started);
          publish(started);
        } else if (Date.now() - current.stepAt >= cellMs) {
          const steered = applyInput(current) ?? current;
          const preview = stepSnake(steered.match ?? match);
          if (preview.phase !== 'crashed') {
            commit(steered, preview);
          } else {
            checking = true;
            void (async () => {
              let base = applyInput(roomRef.current) ?? steered;
              try {
                const remote = await Promise.race([
                  readSnakeRoom(parentId),
                  new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 400)),
                ]);
                if (remote) base = applyInput(keepLatest(base, remote)) ?? base;
                base = applyInput(keepLatest(base, roomRef.current)) ?? base;
              } catch {
                base = applyInput(roomRef.current) ?? base;
              }
              const live = base.match;
              const stillDue =
                !cancelled &&
                base.status === 'playing' &&
                live?.phase === 'playing' &&
                live[live.turn].ready &&
                typeof base.stepAt === 'number' &&
                Date.now() - base.stepAt >= cellMs;
              if (stillDue && live) commit(base, stepSnake(live));
              checking = false;
            })();
          }
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [role, active, parentId, room?.status]);

  useEffect(() => {
    if (role !== 'parent' || !active || !parentId || !room?.restartRequested) return;
    if (room.status !== 'crashed') return;
    void continueSnakeTurn(parentId)
      .then((next) => applyRoomRef.current(next))
      .catch((error) => setError(errorText(error)));
  }, [role, active, parentId, room?.restartRequested, room?.status]);

  const sendDir = (screenDir: SnakeDir) => {
    const current = roomRef.current;
    if (!parentId || !current?.match || current.status !== 'playing' || current.match.phase !== 'playing') return;
    if (current.match.turn !== role) return;
    const world = screenDirToWorld(role, screenDir);
    const match = queueTurn(current.match, role, world);
    if (match !== current.match || current.inputs[role] !== world) {
      const next = {
        ...current,
        match,
        inputs: { ...current.inputs, [role]: world },
        updatedAt: Date.now(),
      };
      roomRef.current = next;
      setRoom(next);
    }
    void writeSnakeInput(parentId, role, world).catch((error) => setError(errorText(error)));
  };

  const requestRestart = () => {
    if (!parentId) return;
    if (role === 'parent') {
      void continueSnakeTurn(parentId)
        .then((next) => applyRoomRef.current(next))
        .catch((error) => setError(errorText(error)));
      return;
    }
    void requestSnakeRestart(parentId).catch((error) => setError(errorText(error)));
  };

  return { room, error, parentId, sendDir, requestRestart };
}
