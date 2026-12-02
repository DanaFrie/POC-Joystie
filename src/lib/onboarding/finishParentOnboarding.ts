import { clearParentFlowSession } from '@/lib/onboarding/parentFlowSession';
import { clearAdminPreviewReturn } from '@/lib/auth/adminPreview';
import { getCurrentUserId as getCurrentUserIdAsync } from '@/utils/auth';
import { createContextLogger } from '@/utils/logger';

const logger = createContextLogger('FinishParentOnboarding');

/**
 * Navigate to dashboard after completion.
 * Firestore onboarding/freemium + child create run on completion-screen appear.
 * Live RTDB funnel records drop here — not while the parent is still on Screen 66.
 */
const PREVIEW_KEY = 'joystie_funnel_preview';

export function isFunnelPreview(): boolean {
  if (typeof window === 'undefined') return false;
  if (new URLSearchParams(window.location.search).get('preview') !== '1') return false;
  return window.sessionStorage.getItem(PREVIEW_KEY) === '1';
}

export function setFunnelPreview(on: boolean): void {
  if (typeof window === 'undefined') return;
  if (on) window.sessionStorage.setItem(PREVIEW_KEY, '1');
  else window.sessionStorage.removeItem(PREVIEW_KEY);
}

/** Drop preview leftovers so a regular funnel cannot resume an admin review. */
export function clearStalePreviewState(): void {
  setFunnelPreview(false);
  clearAdminPreviewReturn();
}

export async function finishParentOnboardingAndGoToDashboard(
  router: { replace: (path: string) => void },
  options?: { subscription?: boolean }
): Promise<void> {
  if (isFunnelPreview()) {
    setFunnelPreview(false);
    clearParentFlowSession();
    router.replace('/dashboard');
    return;
  }
  const { finalizeParentOnboardingOnCompletionAppear } = await import(
    '@/lib/onboarding/finalizeParentOnboardingCompletion'
  );
  try {
    // Idempotent — appear handler may still be in flight.
    await finalizeParentOnboardingOnCompletionAppear();
  } catch (error) {
    logger.warn('Could not finalize onboarding before dashboard:', error);
    // Do not clear funnel / navigate — dashboard would bounce back to onboarding.
    throw error;
  }

  const parentId = await getCurrentUserIdAsync();
  const { getOnboardingBondingInviteId } = await import('@/lib/onboarding/bondingShare');
  const inviteId = parentId ? getOnboardingBondingInviteId() : null;

  clearParentFlowSession();
  router.replace(options?.subscription ? '/dashboard?subscription=1' : '/dashboard');

  if (parentId) {
    void import('@/lib/onboarding/consumeOnboardingInvite')
      .then(({ consumeOnboardingInviteRecords }) =>
        consumeOnboardingInviteRecords({ parentId, inviteId })
      )
      .catch((error) => {
        logger.warn('Could not consume onboarding invite records before dashboard:', error);
      });
  }
}
