import { getAuthInstance } from '@/lib/firebase';
import { fetchEmailTwinProfile } from '@/lib/api/userAccess';
import { createUser, getUser, updateUser } from '@/lib/api/users';
import { splitDisplayName } from '@/lib/onboarding/persistOnboardingAccount';
import { getOAuthUserDisplayName, getOAuthUserEmail } from '@/utils/auth-oauth';
import { hasV03KidsAgesReady } from '@/lib/auth/userOnboardingStatus';
import { hasOnboardingChildrenDetails } from '@/lib/onboarding/childrenDetails';
import { FLOW_STEP_STORAGE_KEY, isInProgressOnboardingFunnelStep } from '@/lib/onboarding/parentFlowSession';
import type { FirestoreUser } from '@/types/firestore';
import { createContextLogger } from '@/utils/logger';

const logger = createContextLogger('EnsureUserProfile');

/**
 * Google always signs into the original Auth uid. A later signup can leave a
 * richer v0.3 `users` doc on a different uid with the same email — copy kids.
 */
async function mergeRicherEmailTwin(
  uid: string,
  existing: FirestoreUser
): Promise<FirestoreUser> {
  if (hasV03KidsAgesReady(existing) || existing.onboarding) {
    return existing;
  }
  const email = existing.email?.trim().toLowerCase();
  if (!email) return existing;

  const twin = await fetchEmailTwinProfile();
  if (!twin.found || !twin.id || twin.id === uid || !hasV03KidsAgesReady(twin)) return existing;
  const better = twin;

  try {
    const gender: FirestoreUser['gender'] =
      existing.gender === 'male' || existing.gender === 'female'
        ? existing.gender
        : better.gender === 'female'
          ? 'female'
          : 'male';
    const kidsAges = better.kidsAges ?? [];
    const firstName = existing.firstName || better.firstName || '';
    const lastName = existing.lastName || better.lastName || '';
    await updateUser(uid, {
      kidsAges,
      firstName,
      lastName,
      gender,
    });
    logger.log('Merged v03 kidsAges from email twin', { uid, from: better.id });
    return {
      ...existing,
      kidsAges,
      firstName,
      lastName,
      gender,
    };
  } catch (error) {
    logger.warn('Could not merge email-twin profile', error);
    return existing;
  }
}

/**
 * Resolve Firestore profile after Auth sign-in. Creates or re-links a profile when missing at uid.
 */
export async function ensureUserProfileForLogin(uid: string): Promise<FirestoreUser> {
  // Prefer cache after a fresh network read (login already fetched this uid).
  const existing = await getUser(uid, true);
  if (existing) {
    if (
      typeof window !== 'undefined' &&
      isInProgressOnboardingFunnelStep(sessionStorage.getItem(FLOW_STEP_STORAGE_KEY)) &&
      (hasOnboardingChildrenDetails() || hasV03KidsAgesReady(existing))
    ) {
      return existing;
    }
    return mergeRicherEmailTwin(uid, existing);
  }

  const auth = await getAuthInstance();
  const firebaseUser = auth.currentUser;
  if (!firebaseUser || firebaseUser.uid !== uid) {
    throw new Error('נתוני המשתמש לא נמצאו. אנא הירשמו מחדש.');
  }

  const email = getOAuthUserEmail(firebaseUser).toLowerCase();
  const byEmail = email ? await fetchEmailTwinProfile() : null;
  const now = new Date().toISOString();

  if (byEmail?.found && byEmail.id) {
    if (byEmail.id !== uid) {
      logger.warn(
        `Firestore user ${byEmail.id} email match but Auth uid is ${uid} — creating profile at Auth uid`
      );
    }
    const profile = {
      email: byEmail.email || email,
      firstName: byEmail.firstName || '',
      lastName: byEmail.lastName || '',
      gender: byEmail.gender === 'female' ? ('female' as const) : ('male' as const),
      kidsAges: byEmail.kidsAges ?? [],
      termsAccepted: byEmail.termsAccepted === true,
      onboarding: byEmail.onboarding === true,
      signupDate: byEmail.signupDate || now,
    };
    await createUser(uid, profile);
    return { id: uid, ...profile, createdAt: now, updatedAt: now };
  }

  const { firstName, lastName } = splitDisplayName(
    getOAuthUserDisplayName(firebaseUser)
  );
  const profile = {
    email,
    firstName,
    lastName,
    gender: 'male' as const,
    kidsAges: [],
    termsAccepted: false,
    onboarding: false,
    signupDate: now,
  };
  await createUser(uid, profile);
  return { id: uid, ...profile, createdAt: now, updatedAt: now };
}
