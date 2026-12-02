'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createGameRoom,
  joinGameRoom,
} from '@/lib/api/game';
import { joinGameRoomLocal } from '@/lib/game/localRooms';
import { pointerXToCourt } from '@/lib/game/courtView';
import { buildChildGameUrl, isGameWon } from '@/lib/game/onboarding';
import {
  logGamePhase,
  logGameRoomSnapshot,
  logGameTransition,
  logOnboardingAdvanceReady,
} from '@/lib/game/phaseLog';
import { physicsCatchUpTicks, stepBallPhysics } from '@/lib/game/physics';
import { subscribeServerClock } from '@/lib/game/serverClock';
import {
  createCoalescedAsyncWriter,
  GAME_ROOM_LOST_ERROR,
  GAME_ROOM_OCCUPIED_ERROR,
  nextGameRoomPresence,
  PHYSICS_LOOP_INTERVAL_MS,
  shouldHoldFinishedRound,
  shouldKeepLocalBall,
  shouldRunPhysics,
  shouldStartPlayFromCountdown,
  type GameRoomPresence,
} from '@/lib/game/stallGuards';
import {
  beginCountdown,
  restartAfterMiss,
  resetGameRound,
  startGamePlay,
  subscribeToGameRoom,
  ensureWaitingReadyPhase,
  updateBallPosition,
  updatePaddlePosition,
  updatePlayReady,
} from '@/lib/game/rooms';
import { ensureAnonymousChildAuth as signInAnonymousChild } from '@/lib/game/anonymousChildAuth';
import { getCurrentUserId } from '@/utils/auth';
import type { GameOnboardingContext } from '@/constants/game';
import type { GamePlayerRole, GameRoomPhase, GameRoomState } from '@/types/game';

const PARENT_AS_CHILD_ERROR =
  'לא ניתן להצטרף כילד עם אותו חשבון הורה. פתחו את קישור הילד בחלון גלישה פרטית (Incognito) או במכשיר אחר.';

function formatGameError(e: unknown): string {
  const msg =
    e && typeof e === 'object' && 'message' in e
      ? String((e as { message: string }).message)
      : 'שגיאה לא ידועה';
  if (msg.includes('Parent cannot join as child')) return PARENT_AS_CHILD_ERROR;
  if (msg.includes('Room already has a child')) {
    return GAME_ROOM_OCCUPIED_ERROR;
  }
  if (msg.includes('admin-restricted-operation') || msg.includes('OPERATION_NOT_ALLOWED')) {
    return 'התחברות אנונימית לא מופעלת ב-Firebase. הפעילו Anonymous Auth בקונסול.';
  }
  if (msg.includes('not-found') || msg.includes('Room not found')) {
    return GAME_ROOM_LOST_ERROR;
  }
  if (msg.includes('permission-denied') || msg.includes('Invalid join code')) {
    return 'קוד הצטרפות שגוי. בדקו את הקישור מההורה.';
  }
  return msg;
}

export type UseGameSessionOptions = {
  mode: string | null;
  roomIdParam: string;
  joinCodeParam: string;
  /** Onboarding child game: `/game/child`. */
  childBasePath?: string;
  /** When set with empty roomId, auto-create as parent on mount. */
  autoCreateParent?: boolean;
  createRoomContext?: GameOnboardingContext;
  /** Admin review: stay on the signed-in account and take the child seat of that same room. */
  keepSignedInChild?: boolean;
};

export function useGameSession({
  mode,
  roomIdParam,
  joinCodeParam,
  childBasePath = '/game/child',
  autoCreateParent = false,
  createRoomContext,
  keepSignedInChild = false,
}: UseGameSessionOptions) {
  const [roomId, setRoomId] = useState(roomIdParam);
  const [joinCode, setJoinCode] = useState(joinCodeParam);
  const [role, setRole] = useState<GamePlayerRole | null>(null);
  const [room, setRoom] = useState<GameRoomState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [childJoinBlocked, setChildJoinBlocked] = useState(false);

  const roomRef = useRef<GameRoomState | null>(null);
  const roleRef = useRef<GamePlayerRole | null>(null);
  const lastPaddleXRef = useRef<number | null>(null);
  const presenceRef = useRef<GameRoomPresence>('unknown');
  const childJoinAttempted = useRef(false);
  const lastPhaseRef = useRef<GameRoomPhase | null>(null);

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  useEffect(() => {
    roleRef.current = role;
  }, [role]);

  useEffect(() => {
    if (roomIdParam) setRoomId(roomIdParam);
    if (joinCodeParam) setJoinCode(joinCodeParam);
  }, [roomIdParam, joinCodeParam]);

  useEffect(() => {
    if (mode === 'child' || role) return;
    void (async () => {
      const uid = await getCurrentUserId();
      if (uid && room?.parentId === uid) setRole('parent');
    })();
  }, [mode, role, room?.parentId]);

  useEffect(() => {
    if (!roomId) return;
    presenceRef.current = 'unknown';
    setRoom(null);
    return subscribeToGameRoom(roomId, (next) => {
      const presence = nextGameRoomPresence(presenceRef.current, next);
      presenceRef.current = presence;
      if (presence === 'deleted') {
        setError(GAME_ROOM_LOST_ERROR);
        roomRef.current = null;
        setRoom(null);
        return;
      }
      setRoom((prev) => {
        if (
          prev &&
          next &&
          shouldHoldFinishedRound({
            role: roleRef.current,
            localPhase: prev.phase,
            remotePhase: next.phase,
            localBallUpdatedAt: prev.ball.updatedAt,
            remoteBallUpdatedAt: next.ball.updatedAt,
          })
        ) {
          return prev;
        }
        if (
          prev &&
          next &&
          shouldKeepLocalBall({
            localUpdatedAt: prev.ball.updatedAt,
            remoteUpdatedAt: next.ball.updatedAt,
            localPhase: prev.phase,
            remotePhase: next.phase,
            localUpdatedBy: prev.ball.updatedBy,
            remoteUpdatedBy: next.ball.updatedBy,
            localRole: roleRef.current,
          })
        ) {
          return {
            ...next,
            ball: prev.ball,
            score: prev.score,
            phase: prev.phase,
            winner: prev.winner,
          };
        }
        return next;
      });
    });
  }, [roomId]);

  useEffect(() => {
    if (!room) return;
    logGameRoomSnapshot(room, role);
    if (lastPhaseRef.current && lastPhaseRef.current !== room.phase) {
      logGameTransition(lastPhaseRef.current, room.phase, {
        roomId: room.roomId,
        score: room.score.shared,
        winner: room.winner,
      });
    }
    lastPhaseRef.current = room.phase;
    logGamePhase(room.phase, {
      roomId: room.roomId,
      role,
      score: room.score.shared,
      winner: room.winner,
      onboardingAdvanced: room.onboardingAdvanced,
    });
    if (isGameWon(room) && room.onboardingAdvanced) {
      logOnboardingAdvanceReady(room);
    }
  }, [room, role]);

  useEffect(() => {
    if (!roomId || !role) return;

    const writer = createCoalescedAsyncWriter<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      toward?: GamePlayerRole;
      gamePatch?: {
        score: GameRoomState['score'];
        phase: GameRoomState['phase'];
        winner: GameRoomState['winner'];
      };
    }>();

    const id = window.setInterval(() => {
      const current = roomRef.current;
      if (!current || current.phase !== 'playing') return;
      if (
        !shouldRunPhysics({
          role,
          phase: current.phase,
          ballUpdatedAt: current.ball.updatedAt,
          nowMs: Date.now(),
        })
      ) {
        return;
      }

      const paddles = { ...current.paddles };
      const localPaddleX = lastPaddleXRef.current;
      if (localPaddleX != null) {
        if (role === 'parent') paddles.parentX = localPaddleX;
        else paddles.childX = localPaddleX;
      }

      const stamped = Date.parse(current.ball.updatedAt || '');
      const lagS = Number.isFinite(stamped) ? (Date.now() - stamped) / 1000 : 0;
      const ticks = physicsCatchUpTicks(lagS);

      let ball: {
        x: number;
        y: number;
        vx: number;
        vy: number;
        toward?: GamePlayerRole;
      } = current.ball;
      let score = current.score;
      let phase: GameRoomPhase = current.phase;
      let winner = current.winner;
      for (let tick = 0; tick < ticks; tick += 1) {
        const stepped = stepBallPhysics({ ball, paddles, score, phase, winner });
        ball = {
          x: stepped.ball.x,
          y: stepped.ball.y,
          vx: stepped.ball.vx,
          vy: stepped.ball.vy,
          toward: stepped.ball.toward ?? ball.toward,
        };
        score = stepped.score;
        phase = stepped.phase;
        winner = stepped.winner;
        if (phase !== 'playing') break;
      }

      const missedRound = phase === 'finished' && winner == null;

      const now = new Date().toISOString();
      const nextState: GameRoomState = {
        ...current,
        ball: {
          x: ball.x,
          y: ball.y,
          vx: ball.vx,
          vy: ball.vy,
          toward: ball.toward ?? current.ball.toward,
          updatedBy: role,
          updatedAt: now,
        },
        score,
        phase,
        winner,
        playReady: missedRound ? { parent: false, child: false } : current.playReady,
        updatedAt: now,
      };
      roomRef.current = nextState;
      setRoom(nextState);

      writer.push(
        {
          x: ball.x,
          y: ball.y,
          vx: ball.vx,
          vy: ball.vy,
          toward: ball.toward,
          // Every tick carries the rally count. A later position-only write
          // used to replace a queued score bump, so the child board stayed put.
          gamePatch: {
            score,
            phase,
            winner,
          },
        },
        async (payload) => {
          try {
            await updateBallPosition(
              roomId,
              role,
              payload.x,
              payload.y,
              payload.vx,
              payload.vy,
              payload.toward,
              payload.gamePatch
            );
          } catch (err) {
            setError(
              err instanceof Error
                ? `עדכון כדור נכשל: ${err.message}`
                : 'עדכון כדור נכשל'
            );
          }
        }
      );
    }, PHYSICS_LOOP_INTERVAL_MS);

    return () => window.clearInterval(id);
  }, [roomId, role]);

  const ensureAnonymousChildAuth = useCallback(async () => {
    return signInAnonymousChild();
  }, []);

  const autoCreateAttempted = useRef(false);

  const onCreateParentRoom = useCallback(async (context?: GameOnboardingContext) => {
    setError(null);
    setBusy(true);
    try {
      const uid = await getCurrentUserId();
      if (!uid) {
        // `/game` page redirects unauthenticated users to onboarding — no error UI.
        autoCreateAttempted.current = false;
        return;
      }
      const result = await createGameRoom(context ?? createRoomContext ?? {});
      setRoomId(result.roomId);
      setJoinCode(result.joinCode);
      setRole('parent');
      logGamePhase('waiting_child', { roomId: result.roomId, source: 'create' });
      return result;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'יצירת חדר נכשלה');
      autoCreateAttempted.current = false;
      return null;
    } finally {
      setBusy(false);
    }
  }, [createRoomContext]);

  useEffect(() => {
    if (!autoCreateParent || autoCreateAttempted.current || roomId) return;
    autoCreateAttempted.current = true;
    void onCreateParentRoom(createRoomContext);
  }, [autoCreateParent, roomId, createRoomContext, onCreateParentRoom]);

  const attemptChildJoin = useCallback(async () => {
    if (!roomIdParam || !joinCodeParam) return;
    setError(null);
    setChildJoinBlocked(false);
    setBusy(true);
    try {
      if (keepSignedInChild) {
        const uid = await getCurrentUserId();
        if (!uid) throw new Error('Must be signed in');
        await joinGameRoomLocal(roomIdParam, joinCodeParam, { allowSameAccount: true });
      } else {
        const uid = await ensureAnonymousChildAuth();
        if (!uid) {
          throw new Error('Must be signed in');
        }
        await joinGameRoom({ roomId: roomIdParam, joinCode: joinCodeParam });
      }
      setRoomId(roomIdParam);
      setJoinCode(joinCodeParam);
      setRole('child');
      try {
        await ensureWaitingReadyPhase(roomIdParam);
      } catch {
        // deployed joinGameRoom may already use waiting_ready
      }
      logGamePhase('waiting_ready', { roomId: roomIdParam, source: 'child_join' });
    } catch (e) {
      const msg = formatGameError(e);
      if (msg === PARENT_AS_CHILD_ERROR) {
        setChildJoinBlocked(true);
      } else {
        setError(msg);
        childJoinAttempted.current = false;
      }
    } finally {
      setBusy(false);
    }
  }, [roomIdParam, joinCodeParam, ensureAnonymousChildAuth, keepSignedInChild]);

  useEffect(() => {
    childJoinAttempted.current = false;
  }, [roomIdParam, joinCodeParam]);

  useEffect(() => {
    if (mode !== 'child' || !roomIdParam || !joinCodeParam) return;
    if (role === 'child' && roomId === roomIdParam) return;
    if (childJoinAttempted.current) return;
    childJoinAttempted.current = true;
    void attemptChildJoin();
  }, [mode, roomIdParam, joinCodeParam, role, roomId, attemptChildJoin]);

  const lastPaddleWriteAt = useRef(0);

  const onArenaPointer = useCallback(
    (clientX: number, _clientY: number, rect: DOMRect) => {
      if (!roomId || !role || !room) return;
      // Countdown is when the paddle is placed. Writes used to wait for
      // `playing`, so the opening serve still saw the center paddle.
      if (room.phase !== 'playing' && room.phase !== 'countdown') return;
      const x = pointerXToCourt(clientX, rect);
      lastPaddleXRef.current = x;
      const now = performance.now();
      if (now - lastPaddleWriteAt.current < 32) return;
      lastPaddleWriteAt.current = now;
      void updatePaddlePosition(roomId, role, x, room.paddles.width).catch((err) => {
        setError(err instanceof Error ? err.message : 'עדכון מגש נכשל');
      });
    },
    [roomId, role, room]
  );

  /** Flush the countdown placement as soon as the serve starts. */
  useEffect(() => {
    if (!roomId || !role || room?.phase !== 'playing') return;
    const x = lastPaddleXRef.current;
    const width = roomRef.current?.paddles.width;
    if (x == null || width == null) return;
    void updatePaddlePosition(roomId, role, x, width).catch((err) => {
      setError(err instanceof Error ? err.message : 'עדכון מגש נכשל');
    });
  }, [roomId, role, room?.phase]);

  const playReadyInFlight = useRef(false);
  const countdownStartedRef = useRef<string | null>(null);
  const playStartedRef = useRef<string | null>(null);
  const restartAfterMissRef = useRef<string | null>(null);

  const markPlayReady = useCallback(async () => {
    if (!roomId || playReadyInFlight.current) return;

    let effectiveRole = role;
    if (!effectiveRole && room) {
      const uid = await getCurrentUserId({ allowAnonymous: true });
      if (keepSignedInChild && uid && uid === room.parentId) effectiveRole = 'child';
      else if (uid && uid === room.parentId) effectiveRole = 'parent';
      else if (uid && uid === room.childUid) effectiveRole = 'child';
    }
    if (!effectiveRole) {
      setError('לא ניתן לאשר מוכנות — נסו לרענן את העמוד');
      return;
    }

    playReadyInFlight.current = true;
    setError(null);
    try {
      await updatePlayReady(roomId, effectiveRole, true);
      if (!role) setRole(effectiveRole);
      logGamePhase('waiting_ready', { roomId, role: effectiveRole, playReady: true });
      if (effectiveRole === 'parent') {
        await beginCountdown(roomId);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'אישור מוכנות נכשל');
    } finally {
      playReadyInFlight.current = false;
    }
  }, [roomId, role, room, keepSignedInChild]);

  const onRetry = useCallback(async () => {
    if (!roomId || playReadyInFlight.current) return;
    const current = roomRef.current;
    if (current?.phase === 'finished' && !current.winner) {
      await markPlayReady();
      return;
    }
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await resetGameRound(roomId);
      logGamePhase('playing', { roomId, source: 'retry' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'איפוס המשחק נכשל');
    } finally {
      setBusy(false);
    }
  }, [roomId, busy, markPlayReady]);

  /** First rally: start countdown once the child is in and parent is ready. */
  useEffect(() => {
    if (!roomId || !room) return;
    const ready = room.playReady ?? { parent: false, child: false };
    if (
      room.childUid &&
      ready.parent &&
      !room.hasStartedRound &&
      (room.phase === 'waiting_ready' || room.phase === 'waiting_child')
    ) {
      const key = `${roomId}:${room.childUid}:countdown`;
      if (countdownStartedRef.current === key) return;
      countdownStartedRef.current = key;
      void beginCountdown(roomId).catch((err) => {
        countdownStartedRef.current = null;
        setError(err instanceof Error ? err.message : 'התחלת ספירה נכשלה');
      });
    }
    if (room.phase === 'waiting_ready' && !ready.parent) {
      countdownStartedRef.current = null;
    }
  }, [roomId, room]);

  /** Either device can end countdown — parent tab is often backgrounded on two phones. */
  useEffect(() => {
    if (!roomId || !room) return;
    if (room.phase !== 'countdown') return;

    const observedAtMs = Date.now();
    const key = `${roomId}:${room.countdownAt ?? 'missing'}`;
    let clockOffsetMs = 0;
    const fire = () => {
      if (
        !shouldStartPlayFromCountdown({
          phase: 'countdown',
          countdownAt: room.countdownAt,
          observedAtMs,
          nowMs: Date.now(),
          clockOffsetMs,
        })
      ) {
        return;
      }
      if (playStartedRef.current === key) return;
      playStartedRef.current = key;
      void startGamePlay(roomId).catch((err) => {
        playStartedRef.current = null;
        setError(err instanceof Error ? err.message : 'התחלת משחק נכשלה');
      });
    };
    fire();
    const id = window.setInterval(fire, 100);
    const unsubscribeClock = subscribeServerClock((offset) => {
      clockOffsetMs = offset;
      fire();
    });
    const onVisible = () => {
      if (document.visibilityState === 'visible') fire();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', onVisible);
    return () => {
      window.clearInterval(id);
      unsubscribeClock();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', onVisible);
    };
  }, [roomId, room]);

  /** Parent only — both tapped retry after miss. */
  useEffect(() => {
    if (!roomId || !room || role !== 'parent') return;
    const ready = room.playReady ?? { parent: false, child: false };
    if (room.phase === 'finished' && !room.winner && ready.parent && ready.child) {
      const key = `${roomId}:${room.updatedAt}:restart`;
      if (restartAfterMissRef.current === key) return;
      restartAfterMissRef.current = key;
      void restartAfterMiss(roomId).catch((err) => {
        restartAfterMissRef.current = null;
        setError(err instanceof Error ? err.message : 'התחלת משחק מחדש נכשלה');
      });
    }
    if (room.phase === 'playing') {
      restartAfterMissRef.current = null;
    }
  }, [roomId, role, room]);

  const childLink =
    typeof window !== 'undefined' && roomId && joinCode
      ? buildChildGameUrl(window.location.origin, roomId, joinCode, childBasePath)
      : '';

  return {
    roomId,
    joinCode,
    role,
    room,
    error,
    busy,
    childJoinBlocked,
    childLink,
    parentAsChildError: PARENT_AS_CHILD_ERROR,
    onCreateParentRoom,
    attemptChildJoin,
    onArenaPointer,
    onRetry,
    markPlayReady,
    resetChildJoinAttempt: () => {
      childJoinAttempted.current = false;
    },
    continueAsParent: () => setRole('parent'),
  };
}
