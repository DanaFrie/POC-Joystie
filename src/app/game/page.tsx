'use client';

import nextDynamic from 'next/dynamic';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { FunnelRouteLoading } from '@/components/onboarding/FunnelRouteLoading';
import type { ParentPostGamePhase } from '@/components/onboarding/parent/ParentGamePostWinFlow';
import { ONBOARDING_PARENT_GAME_WON_KEY } from '@/constants/onboarding-game';
import { useOnboardingGame } from '@/hooks/useOnboardingGame';
import { usePairingResume } from '@/hooks/usePairingResume';
import { endOnboardingGameRoom } from '@/lib/api/game';
import { ensureAdminPreview } from '@/lib/auth/adminPreview';
import { getBondingChildGender, getSelectedFirstChildGender, getSelectedFirstChildName } from '@/lib/onboarding/bondingInvite';
import { clearStalePreviewState } from '@/lib/onboarding/finishParentOnboarding';
import {
  parentResumeAction,
  readPairingSnapshot,
} from '@/lib/onboarding/pairingResume';
import {
  FLOW_STEP_STORAGE_KEY,
  isInviteWaitingTimedOut,
} from '@/lib/onboarding/parentFlowSession';

const ParentGamePostWinFlow = nextDynamic(
  () =>
    import('@/components/onboarding/parent/ParentGamePostWinFlow').then((m) => ({
      default: m.ParentGamePostWinFlow,
    })),
  { loading: () => <FunnelRouteLoading />, ssr: false }
);

/** Only mounts after parent auth — avoids auto-create error for logged-out `/game`. */
function ParentGameAuthed({ parentId, preview }: { parentId: string; preview: boolean }) {
  const router = useRouter();
  const childName = getSelectedFirstChildName();
  const childGender = getBondingChildGender() ?? getSelectedFirstChildGender();
  const [postGamePhase, setPostGamePhase] = useState<ParentPostGamePhase>('game');

  const onParentGameWon = useCallback(() => {
    void import('@/utils/analytics').then(({ logEventOnce, AnalyticsEvents }) => {
      void logEventOnce('game_win:parent', AnalyticsEvents.GAME_WIN, { role: 'parent' });
    });
    setPostGamePhase('winFadeOut');
  }, []);

  const {
    room,
    roomId,
    parentName,
    parentGender,
    childName: resolvedChildName,
    onArenaPointer,
    onRetry,
    markPlayReady,
    setupBusy,
    setupError,
    childJoinBlocked,
    parentAsChildError,
  } = useOnboardingGame({
    role: 'parent',
    childName,
    onParentGameWon,
    preview,
  });

  usePairingResume({
    role: 'parent',
    parentId,
    currentPath: '/game',
    enabled: postGamePhase === 'game',
  });

  const onWinFadeComplete = useCallback(() => {
    if (roomId) {
      void endOnboardingGameRoom({ roomId }).catch(() => {});
    }
    sessionStorage.setItem(ONBOARDING_PARENT_GAME_WON_KEY, '1');
    sessionStorage.setItem(FLOW_STEP_STORAGE_KEY, 'parentPostGame');
    router.push(preview ? '/onboarding?preview=1' : '/onboarding', { scroll: false });
  }, [preview, roomId, router]);

  return (
    <ParentGamePostWinFlow
      phase={postGamePhase}
      onPhaseChange={setPostGamePhase}
      onWinFadeComplete={onWinFadeComplete}
      room={room}
      roomId={roomId}
      childName={resolvedChildName}
      childGender={childGender}
      parentName={parentName}
      parentGender={parentGender}
      onArenaPointer={onArenaPointer}
      onConfirmReady={markPlayReady}
      onRetry={onRetry}
      setupBusy={setupBusy}
      childJoinBlocked={childJoinBlocked}
      parentAsChildError={parentAsChildError}
      setupError={setupError}
      parentId={parentId}
    />
  );
}

function ParentGameInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preview = searchParams?.get('preview') === '1';
  const [parentId, setParentId] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    if (!preview) clearStalePreviewState();
  }, [preview]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (preview) {
        const allowed = await ensureAdminPreview(router, '/game?preview=1');
        if (cancelled || !allowed) return;
      }
      const { getCurrentUserId } = await import('@/utils/auth');
      const uid = await getCurrentUserId();
      if (cancelled) return;
      if (!uid) {
        router.replace(preview ? '/onboarding?preview=1' : '/onboarding');
        return;
      }
      if (!preview) {
        const snapshot = await readPairingSnapshot(uid);
        if (cancelled) return;
        const action = parentResumeAction(snapshot.stage, '/game', null, {
          inviteWaitingTimedOut: isInviteWaitingTimedOut(),
        });
        if (action.type === 'step') {
          sessionStorage.setItem(FLOW_STEP_STORAGE_KEY, action.step);
          if (action.step === 'parentPostGame') {
            sessionStorage.setItem(ONBOARDING_PARENT_GAME_WON_KEY, '1');
          }
          router.replace('/onboarding');
          return;
        }
        // stage === game → stay on /game; other "route" targets are not used from here.
      }
      setParentId(uid);
      setAuthChecked(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [preview, router]);

  if (!authChecked || !parentId) {
    return <FunnelRouteLoading />;
  }

  return <ParentGameAuthed parentId={parentId} preview={preview} />;
}

/** `/game` — parent cooperative ball game; win fade then `/onboarding` post-game funnel. */
export default function ParentGamePage() {
  return (
    <Suspense fallback={<FunnelRouteLoading />}>
      <ParentGameInner />
    </Suspense>
  );
}
