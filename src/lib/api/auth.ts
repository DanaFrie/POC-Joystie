import { getAuthInstance } from '@/lib/firebase';
import { fetchSignupAccountStatus } from '@/lib/api/userAccess';
import { createContextLogger } from '@/utils/logger';

const logger = createContextLogger('AuthApi');

/** Auth-only check — use after a Firestore email lookup already missed. */
export async function authEmailHasSignInMethods(email: string): Promise<boolean> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;

  try {
    const { fetchSignInMethodsForEmail } = await import('firebase/auth');
    const auth = await getAuthInstance();
    const methods = await fetchSignInMethodsForEmail(auth, normalized);
    return methods.length > 0;
  } catch (error) {
    logger.warn('authEmailHasSignInMethods unavailable', error);
    return false;
  }
}

/** Returns true when an account already exists for this email. */
export async function checkAuthEmailExists(email: string): Promise<boolean> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;

  try {
    const { status } = await fetchSignupAccountStatus(normalized);
    if (status !== 'new') return true;
  } catch (error) {
    logger.warn('signupAccountStatus unavailable', error);
  }

  return authEmailHasSignInMethods(normalized);
}
