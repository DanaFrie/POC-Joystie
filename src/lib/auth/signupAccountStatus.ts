import type { User } from 'firebase/auth';
import { authEmailHasSignInMethods } from '@/lib/api/auth';
import { fetchEmailTwinProfile, fetchSignupAccountStatus } from '@/lib/api/userAccess';
import { getUser } from '@/lib/api/users';
import type { FirestoreUser } from '@/types/firestore';
import { getOAuthUserEmail } from '@/utils/auth-oauth';

export type SignupEmailAccountStatus = 'new' | 'incomplete' | 'complete' | 'legacy';

/**
 * Stub from `authOnUserCreated` is not enough — Google/Apple login must only
 * succeed after a real Joystie onboarding signup (terms / kids / finished).
 * OAuth on `/login` must not create or admit a new account.
 */
export function hasJoystieSignupEvidence(user: {
  termsAccepted?: boolean;
  onboarding?: boolean;
  kidsAges?: FirestoreUser['kidsAges'];
  primaryChildId?: string;
}): boolean {
  if (user.termsAccepted === true) return true;
  if (user.onboarding === true) return true;
  if (Boolean(user.primaryChildId?.trim())) return true;
  if (Array.isArray(user.kidsAges) && user.kidsAges.length > 0) return true;
  return false;
}

/** Whether this Auth uid completed Joystie signup (not Auth stub only). */
export async function isRegisteredJoystieAccount(
  uid: string,
  email?: string | null
): Promise<boolean> {
  try {
    // Prefer fresh read — cache can keep a deleted/recreated Auth uid looking registered.
    const byUid = await getUser(uid, false);
    if (byUid && hasJoystieSignupEvidence(byUid)) return true;

    // Apple re-auth after a prior Auth delete: new uid, same email, old Firestore profile.
    const normalized = (email ?? '').trim().toLowerCase() || null;
    if (!normalized) return false;

    const byEmail = await fetchEmailTwinProfile();
    if (byEmail.found && byEmail.id && byEmail.id !== uid && hasJoystieSignupEvidence(byEmail)) {
      return true;
    }

    return false;
  } catch {
    return false;
  }
}

export async function resolveSignupEmailAccountStatus(
  email: string
): Promise<SignupEmailAccountStatus> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return 'new';

  try {
    const { status } = await fetchSignupAccountStatus(normalized);
    return status;
  } catch {
    const exists = await authEmailHasSignInMethods(normalized);
    return exists ? 'incomplete' : 'new';
  }
}

export function getOAuthAccountEmail(user: Pick<User, 'email' | 'providerData'>): string {
  return getOAuthUserEmail(user as User).trim().toLowerCase();
}
