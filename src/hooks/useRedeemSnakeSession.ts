'use client';

import { useEffect, useRef, useState } from 'react';
import {
  applyTaps,
  replayLateTaps,
  SNAKE_MAX_REPLAY,
  SNAKE_SPEED,
  stepSnake,
  type SnakeDir,
  type SnakeMatch,
  type SnakeRole,
  type SnakeTap,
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

const TAP_HISTORY = 3;

function lastTapId(taps: SnakeTap[] | null): number {
  return taps && taps.length > 0 ? taps[taps.length - 1].id : 0;
}

/** Taps are resent as a short list. The list with the newest tap holds every tap the other one has. */
function newerTaps(a: SnakeTap[] | null, b: SnakeTap[] | null): SnakeTap[] | null {
  return lastTapId(b) > lastTapId(a) ? b : a;
}

/** A steer belongs to the snake that is moving. An older arrow must not turn the next snake. */
function mergeInputs(current: SnakeRoom, next: SnakeRoom): SnakeRoom['inputs'] {
  const turn = current.match?.phase === 'playing' ? current.match.turn : null;
  return {
    parent: turn === 'parent' ? newerTaps(current.inputs.parent, next.inputs.parent) : current.inputs.parent,
    child: turn === 'child' ? newerTaps(current.inputs.child, next.inputs.child) : current.inputs.child,
  };
}

/** A local tap stays until the parent clock has applied it. */
function preserveSteer(current: SnakeRoom, next: SnakeRoom): SnakeRoom {
  const match = next.match;
  const localMatch = current.match;
  if (!match || match.phase !== 'playing' || !localMatch || localMatch.phase !== 'playing') return next;
  if (match.turn !== localMatch.turn) return next;
  const turn = match.turn;
  const kept = newerTaps(next.inputs[turn], current.inputs[turn]);
  if (kept === next.inputs[turn]) return next;
  return { ...next, inputs: { ...next.inputs, [turn]: kept } };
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
    if (!newerWrite) {
      // Taps carry ids and apply once, so a tap is merged even from an older snapshot.
      const inputs = mergeInputs(current, next);
      if (inputs.parent === current.inputs.parent && inputs.child === current.inputs.child) {
        return current;
      }
      return { ...current, inputs };
    }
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

type HistoryAt = (step: number) => SnakeMatch | undefined;

/**
 * Put new taps on the moving snake before the next cell, so a turn is not lost to the crash check.
 * With history, a tap that arrived after its snake moved on is replayed from the step it was pressed on.
 */
function applyInputDetailed(
  room: SnakeRoom | null,
  historyAt?: HistoryAt
): { room: SnakeRoom | null; replayed: boolean } {
  if (!room?.match || room.match.phase !== 'playing') return { room, replayed: false };
  const taps = room.inputs[room.match.turn];
  const replayed = historyAt ? replayLateTaps(room.match, taps, historyAt) : null;
  const match = replayed ?? applyTaps(room.match, room.match.turn, taps);
  if (match === room.match) return { room, replayed: false };
  return { room: { ...room, match }, replayed: replayed != null };
}

function applyInput(room: SnakeRoom | null, historyAt?: HistoryAt): SnakeRoom | null {
  return applyInputDetailed(room, historyAt).room;
}

/**
 * The first tap of a turn starts that snake. Its first cell is timed from now, not from
 * the release or the last step, so it does not jump a whole cell at once.
 */
function stampStart(prev: SnakeRoom | null, next: SnakeRoom | null): SnakeRoom | null {
  const before = prev?.match;
  const after = next?.match;
  if (!next || !before || !after || next.status !== 'playing' || after.phase !== 'playing') return next;
  if (before.turn !== after.turn || before[after.turn].ready || !after[after.turn].ready) return next;
  return { ...next, stepAt: Date.now() };
}

function statusOf(match: SnakeMatch): SnakeRoom['status'] {
  return match.phase === 'won' ? 'won' : match.phase === 'crashed' ? 'crashed' : 'playing';
}

const HISTORY_KEEP = SNAKE_MAX_REPLAY + 2;

/** First match seen on each step of the current turn. A new turn, a crash, or a new match starts over. */
type StepHistory = { turn: SnakeRole | null; steps: Map<number, SnakeMatch> };

function rememberStep(history: StepHistory, match: SnakeMatch | null | undefined) {
  if (!match || match.phase !== 'playing') {
    history.turn = null;
    history.steps.clear();
    return;
  }
  const latest = Math.max(-1, ...Array.from(history.steps.keys()));
  if (history.turn !== match.turn || match.step < latest) {
    history.turn = match.turn;
    history.steps.clear();
  }
  if (history.steps.has(match.step)) return;
  history.steps.set(match.step, match);
  for (const step of Array.from(history.steps.keys())) {
    if (step < match.step - HISTORY_KEEP) history.steps.delete(step);
  }
}

const CLOCK_TICK_MS = 50;

/**
 * Hidden tabs stop `requestAnimationFrame` and slow page timers to about once a second.
 * Worker timers keep running, so the parent clock still steps while the parent tab is
 * in the background (for example the child preview open in another tab of the same browser).
 */
function startBackgroundTicker(onTick: () => void): () => void {
  if (typeof Worker === 'undefined' || typeof Blob === 'undefined') {
    const id = window.setInterval(onTick, CLOCK_TICK_MS);
    return () => window.clearInterval(id);
  }
  const url = URL.createObjectURL(
    new Blob([`setInterval(function(){postMessage(0)},${CLOCK_TICK_MS});`], {
      type: 'text/javascript',
    })
  );
  let worker: Worker;
  try {
    worker = new Worker(url);
  } catch {
    URL.revokeObjectURL(url);
    const id = window.setInterval(onTick, CLOCK_TICK_MS);
    return () => window.clearInterval(id);
  }
  worker.onmessage = () => onTick();
  return () => {
    worker.terminate();
    URL.revokeObjectURL(url);
  };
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
  const pendingSync = useRef<{ room: SnakeRoom; clearInputs: boolean } | null>(null);
  const syncing = useRef(false);
  const tapsRef = useRef<SnakeTap[]>([]);
  const tapIdRef = useRef(0);
  const historyRef = useRef<StepHistory>({ turn: null, steps: new Map() });
  const historyAt: HistoryAt = (step) => historyRef.current.steps.get(step);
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
      if (next?.match && (!prev?.match || next.seq >= prev.seq)) {
        rememberStep(historyRef.current, next.match);
      }
      const merged = keepLatest(prev, next);
      const applied = applyInputDetailed(merged, historyAt);
      let shown = applied.room;
      if (role === 'parent' && applied.replayed && shown?.match && merged?.match) {
        // A late child tap moved the snake. Send the corrected cells now, not on the next step.
        const turnChanged = shown.match.turn !== merged.match.turn;
        shown = {
          ...shown,
          status: statusOf(shown.match),
          inputs: turnChanged ? { parent: null, child: null } : shown.inputs,
          seq: shown.seq + 1,
          updatedAt: Date.now(),
        };
        publish(shown, turnChanged);
      }
      if (role === 'parent') shown = stampStart(prev, shown);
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

  /**
   * Only the newest tick waits to be sent. Older ticks are dropped, so a slow write
   * cannot build a queue that leaves the child seconds behind.
   */
  const publish = (next: SnakeRoom, clearInputs = false) => {
    pendingSync.current = {
      room: next,
      clearInputs: clearInputs || pendingSync.current?.clearInputs === true,
    };
    const drain = () => {
      if (syncing.current) return;
      syncing.current = true;
      void (async () => {
        while (pendingSync.current) {
          const snapshot = pendingSync.current;
          pendingSync.current = null;
          try {
            await syncSnakeRoom(snapshot.room, snapshot.clearInputs);
          } catch {
            /* the next tick sends the whole match again */
          }
        }
        syncing.current = false;
        if (pendingSync.current) drain();
      })();
    };
    drain();
  };

  useEffect(() => {
    tapsRef.current = [];
  }, [room?.status, room?.match?.turn, room?.match?.phase]);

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
      const turnChanged = !stepped || nextMatch.turn !== stepped;
      const inputs = turnChanged ? { parent: null, child: null } : current.inputs;
      const next: SnakeRoom = {
        ...current,
        match: nextMatch,
        inputs,
        status,
        seq: current.seq + 1,
        stepAt: Date.now(),
        updatedAt: Date.now(),
      };
      rememberStep(historyRef.current, nextMatch);
      roomRef.current = next;
      setRoom(next);
      publish(next, turnChanged);
    };

    const tick = () => {
      if (cancelled) return;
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
                if (remote) base = applyInput(keepLatest(base, remote), historyAt) ?? base;
                base = applyInput(keepLatest(base, roomRef.current), historyAt) ?? base;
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
    };
    const frame = () => {
      tick();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const stopTicker = startBackgroundTicker(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stopTicker();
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
    const id = Math.max(Date.now(), tapIdRef.current + 1);
    tapIdRef.current = id;
    const taps = [...tapsRef.current, { id, dir: world, step: current.match.step }].slice(
      -TAP_HISTORY
    );
    tapsRef.current = taps;
    const steered: SnakeRoom = {
      ...current,
      match: applyTaps(current.match, role, taps),
      inputs: { ...current.inputs, [role]: taps },
      updatedAt: Date.now(),
    };
    const next = role === 'parent' ? (stampStart(current, steered) ?? steered) : steered;
    roomRef.current = next;
    setRoom(next);
    void writeSnakeInput(parentId, role, taps).catch((error) => setError(errorText(error)));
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
