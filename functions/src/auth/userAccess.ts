import * as admin from 'firebase-admin';
import * as functions from 'firebase-functions/v2';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CALLABLE = { region: 'us-central1' as const, invoker: 'public' as const };

type AccountStatus = 'new' | 'incomplete' | 'complete' | 'legacy';

function db() {
  return admin.firestore();
}

function normalizeEmail(value: unknown): string {
  return String(value ?? '').trim().toLowerCase();
}

function kidsReady(kidsAges: unknown): boolean {
  if (!Array.isArray(kidsAges)) return false;
  return kidsAges.some((entry) => {
    if (!entry || typeof entry !== 'object' || !('age' in entry)) return false;
    const kid = entry as { age?: unknown; name?: unknown };
    return Boolean(String(kid.age ?? '').trim() && String(kid.name ?? '').trim());
  });
}

function legacyKids(kidsAges: unknown): boolean {
  return Array.isArray(kidsAges) && kidsAges.some((entry) => typeof entry === 'string' && entry.trim().length > 0);
}

function accountStatus(data: FirebaseFirestore.DocumentData | undefined, authExists: boolean): AccountStatus {
  if (!data) return authExists ? 'incomplete' : 'new';
  if (data.onboarding === true) return 'complete';
  if (kidsReady(data.kidsAges)) return 'incomplete';
  if (legacyKids(data.kidsAges) || String(data.primaryChildId ?? '').trim()) return 'legacy';
  return 'incomplete';
}

type UserRow = FirebaseFirestore.DocumentData & { id: string };

async function profileByEmail(email: string): Promise<UserRow[]> {
  const snap = await db().collection('users').where('email', '==', email).limit(8).get();
  return snap.docs
    .map((doc) => ({ id: doc.id, ...doc.data() }) as UserRow)
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
}

/** Signup form, before sign-in. Returns a status only, not the user document. */
export const signupAccountStatus = functions.https.onCall(CALLABLE, async (request) => {
  const email = normalizeEmail(request.data?.email);
  if (!email || !EMAIL_RE.test(email)) {
    throw new functions.https.HttpsError('invalid-argument', 'Invalid email');
  }
  const profiles = await profileByEmail(email);
  let authExists = false;
  try {
    await admin.auth().getUserByEmail(email);
    authExists = true;
  } catch (error: unknown) {
    if ((error as { code?: string }).code !== 'auth/user-not-found') throw error;
  }
  return { status: accountStatus(profiles[0], authExists) };
});

/**
 * Signed-in parent only. Other `users` rows with the same email (an older uid).
 * Does not return subscription or payment fields.
 */
export const emailTwinProfile = functions.https.onCall(CALLABLE, async (request) => {
  const uid = request.auth?.uid;
  const email = normalizeEmail(request.auth?.token.email);
  if (!uid || !email) {
    throw new functions.https.HttpsError('unauthenticated', 'יש להתחבר');
  }
  const profiles = (await profileByEmail(email)).filter((row) => row.id !== uid);
  const better =
    profiles.find((row) => kidsReady(row.kidsAges)) ??
    profiles.find((row) => row.onboarding === true || row.termsAccepted === true) ??
    null;
  if (!better) return { found: false };
  return {
    found: true,
    id: better.id,
    email: better.email ?? email,
    firstName: better.firstName ?? '',
    lastName: better.lastName ?? '',
    gender: better.gender === 'female' ? 'female' : 'male',
    kidsAges: Array.isArray(better.kidsAges) ? better.kidsAges : [],
    termsAccepted: better.termsAccepted === true,
    onboarding: better.onboarding === true,
    primaryChildId: typeof better.primaryChildId === 'string' ? better.primaryChildId : '',
    signupDate: typeof better.signupDate === 'string' ? better.signupDate : '',
  };
});

function decodeChildToken(token: string): { parentId: string; childId: string | null; expiresAt: number } | null {
  try {
    const base64 = token.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const decoded = Buffer.from(padded, 'base64').toString('utf8');
    if (!decoded.includes('|')) return null;
    const parts = decoded.split('|');
    let parentId = '';
    let childId: string | null = null;
    let expiresAt = NaN;
    if (parts.length === 3) {
      parentId = parts[0];
      childId = parts[1] || null;
      expiresAt = parseInt(parts[2], 10);
    } else if (parts.length === 4) {
      parentId = parts[0];
      childId = parts[1] || null;
      expiresAt = parseInt(parts[3], 10);
    }
    if (!parentId || !expiresAt || Number.isNaN(expiresAt)) return null;
    return { parentId, childId, expiresAt };
  } catch {
    return null;
  }
}

/** Child link. Returns the parent fields the wallet needs, not the user document. */
export const childLinkParent = functions.https.onCall(CALLABLE, async (request) => {
  const decoded = decodeChildToken(String(request.data?.token ?? ''));
  if (!decoded) {
    throw new functions.https.HttpsError('invalid-argument', 'בקשו מההורה לשלוח את הלינק פעם נוספת');
  }
  if (Date.now() > decoded.expiresAt) {
    throw new functions.https.HttpsError('failed-precondition', 'הקישור פג תוקף. בקשו מההורה לשלוח את הלינק פעם נוספת');
  }
  const snap = await db().collection('users').doc(decoded.parentId).get();
  if (!snap.exists) {
    throw new functions.https.HttpsError('not-found', 'לא נמצא חשבון הורה לקישור זה.');
  }
  const data = snap.data() ?? {};
  const status = String(data.subscription?.status ?? '');
  return {
    parentId: decoded.parentId,
    childId: decoded.childId,
    challengeUnlocked: data.challengeUnlocked === true,
    subscriptionStatus: status,
    gender: data.gender === 'female' ? 'female' : data.gender === 'male' ? 'male' : '',
    primaryChildId: typeof data.primaryChildId === 'string' ? data.primaryChildId : '',
    firstName: typeof data.firstName === 'string' ? data.firstName : '',
    lastName: typeof data.lastName === 'string' ? data.lastName : '',
  };
});
