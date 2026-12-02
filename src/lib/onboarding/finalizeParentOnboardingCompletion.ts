import { createChild, getChildrenByParent, updateChild } from '@/lib/api/children';
import { updateUser, getUser } from '@/lib/api/users';
import { getLatestBondingInviteForParent } from '@/lib/api/bondingInvites';
import { getOnboardingChildrenDetails } from '@/lib/onboarding/childrenDetails';
import {
  getOnboardingFirstChildIndex,
  getSignupPickChildOptions,
} from '@/lib/onboarding/pickFirstChild';
import type { FirestoreChild, UserKidAgeScreenTime } from '@/types/firestore';
import { getCurrentUserId as getCurrentUserIdAsync } from '@/utils/auth';
import { childPersistForOnboardingFlag } from '@/lib/onboarding/onboardingChildPersist';
import { createContextLogger } from '@/utils/logger';

const logger = createContextLogger('FinalizeOnboardingCompletion');

let finalizeInFlight: Promise<{ childId: string | null }> | null = null;
let finalizeDoneParentId: string | null = null;

/**
 * Prefer Firestore kidsAges (canonical after signup). Session drafts only fill gaps
 * during the same browser session before kidsAges is written.
 */
function resolveSelectedChildDraft(kidsAges: UserKidAgeScreenTime[] | undefined): {
  name: string;
  age: string;
  gender: 'boy' | 'girl';
} {
  const index = getOnboardingFirstChildIndex() ?? 0;
  const kidAge = kidsAges?.[index] ?? kidsAges?.[0];
  const drafts = getOnboardingChildrenDetails();
  const pick = getSignupPickChildOptions()[index];
  const draft = drafts?.[index];

  const name =
    kidAge?.name?.trim() ||
    draft?.name?.trim() ||
    pick?.name?.trim() ||
    'ילד/ה';

  const gender: 'boy' | 'girl' =
    kidAge?.gender === 'girl' || kidAge?.gender === 'boy'
      ? kidAge.gender
      : draft?.gender === 'girl' || draft?.gender === 'boy'
        ? draft.gender
        : pick?.gender === 'girl'
          ? 'girl'
          : 'boy';

  const age =
    kidAge?.age != null
      ? String(kidAge.age)
      : draft?.age != null
        ? String(draft.age)
        : '';

  return {
    name: name.trim() || 'ילד/ה',
    age,
    gender,
  };
}

/**
 * On appear of parent onboarding completion:
 * - create (or update) the selected child with onboarding changes (1–2)
 * - set onboarding=true + subscription.status=freemium
 * - persist primaryChildId / link bonding invite in Firestore (no sessionStorage)
 */
export async function finalizeParentOnboardingOnCompletionAppear(): Promise<{
  childId: string | null;
}> {
  const parentId = await getCurrentUserIdAsync();
  if (!parentId) {
    logger.warn('No parent uid — skip finalize');
    return { childId: null };
  }

  if (finalizeDoneParentId === parentId) {
    const user = await getUser(parentId, true);
    return { childId: user?.primaryChildId ?? null };
  }

  if (finalizeInFlight) return finalizeInFlight;

  finalizeInFlight = runFinalizeParentOnboarding(parentId).finally(() => {
    finalizeInFlight = null;
  });
  return finalizeInFlight;
}

async function runFinalizeParentOnboarding(parentId: string): Promise<{
  childId: string | null;
}> {
  const user = await getUser(parentId, true);
  if (user?.onboarding === true && user.primaryChildId) {
    finalizeDoneParentId = parentId;
    return { childId: user.primaryChildId };
  }
  const selected = resolveSelectedChildDraft(user?.kidsAges);
  const onboarding = user?.onboarding === true;
  const storedDevice = user?.kidsAges?.find((kid) => kid.deviceType)?.deviceType;
  const { deviceType: sessionDevice } = childPersistForOnboardingFlag(onboarding);
  const deviceType = sessionDevice ?? storedDevice;

  const existing = await getChildrenByParent(parentId);
  let child: FirestoreChild | null =
    (user?.primaryChildId
      ? existing.find((c) => c.id === user.primaryChildId)
      : undefined) ??
    existing.find((c) => c.name.trim() === selected.name) ??
    existing[0] ??
    null;

  if (!child) {
    const childId = await createChild({
      parentId,
      name: selected.name,
      age: selected.age,
      gender: selected.gender,
      ...(onboarding === false && deviceType ? { deviceType } : {}),
      ...(onboarding === true && deviceType ? { deviceType } : {}),
    });
    child = {
      id: childId,
      parentId,
      name: selected.name,
      age: selected.age,
      gender: selected.gender,
      ...(deviceType ? { deviceType } : {}),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    logger.log('Created child on completion', { childId });
  } else {
    const patch: Partial<FirestoreChild> = {
      name: selected.name || child.name,
      age: selected.age || child.age,
      gender: selected.gender || child.gender,
      ...(onboarding === false && deviceType ? { deviceType } : {}),
      ...(onboarding === true && deviceType && !child.deviceType ? { deviceType } : {}),
    };

    await updateChild(child.id, patch, parentId);
    logger.log('Updated child on completion', { childId: child.id });
  }

  // Link bonding invite from Firestore (not sessionStorage).
  let bondingInviteId = user?.bondingInviteId?.trim() || null;
  try {
    const invite = bondingInviteId
      ? await (async () => {
          const { getFirestoreInstance } = await import('@/lib/firebase');
          const { doc, getDoc } = await import('firebase/firestore');
          const db = await getFirestoreInstance();
          const snap = await getDoc(doc(db, 'bonding_invites', bondingInviteId!));
          if (snap.exists()) {
            return { id: snap.id, ...(snap.data() as { childId?: string }) };
          }
          return getLatestBondingInviteForParent(parentId);
        })()
      : await getLatestBondingInviteForParent(parentId);

    if (invite?.id) {
      bondingInviteId = invite.id;
      if (child.id && invite.childId !== child.id) {
        const { getFirestoreInstance } = await import('@/lib/firebase');
        const { doc, updateDoc } = await import('firebase/firestore');
        const db = await getFirestoreInstance();
        await updateDoc(doc(db, 'bonding_invites', invite.id), {
          childId: child.id,
          updatedAt: new Date().toISOString(),
        });
      }
    }
  } catch (error) {
    logger.warn('Could not link bonding invite to child:', error);
  }

  const now = new Date().toISOString();
  const existingStatus = user?.subscription?.status;
  const keepPaid =
    existingStatus === 'trialing' ||
    existingStatus === 'active' ||
    existingStatus === 'past_due' ||
    existingStatus === 'promoted' ||
    existingStatus === 'checkout_pending' ||
    existingStatus === 'canceled' ||
    existingStatus === 'expired';

  await updateUser(parentId, {
    onboarding: true,
    primaryChildId: child.id,
    ...(bondingInviteId ? { bondingInviteId } : {}),
    ...(keepPaid
      ? {}
      : {
          subscription: {
            provider: 'none' as const,
            status: 'freemium' as const,
            updatedAt: now,
          },
        }),
  });

  // Tombstone the invite link only — keep child/parent progress until dashboard
  // so waiting-for-selfie / Screen 66 cannot desync if RTDB snapshots disappear.
  try {
    const { tombstoneOnboardingInviteLink } = await import(
      '@/lib/onboarding/consumeOnboardingInvite'
    );
    await tombstoneOnboardingInviteLink(bondingInviteId);
  } catch (error) {
    logger.warn('Could not tombstone onboarding invite link:', error);
  }

  try {
    const { trackMetaOnboardingComplete } = await import('@/utils/meta-pixel');
    trackMetaOnboardingComplete({ content_name: 'parent_onboarding_complete' });
  } catch (error) {
    logger.warn('Meta onboarding-complete tracking failed:', error);
  }

  finalizeDoneParentId = parentId;
  return { childId: child.id };
}
