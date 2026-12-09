import { createHash, randomInt } from 'crypto';
import * as admin from 'firebase-admin';
import * as functions from 'firebase-functions/v2';
import { defineSecret } from 'firebase-functions/params';
import { sendDevicePairingCodeEmail } from '../mail/sendLifecycle';
import { getServiceAccount } from '../serviceAccount';
import {
  ANDROID_APP_ID,
  DEVICE_ROLE,
  DEVICE_SESSION_DAYS,
  DEVICE_SESSION_MS,
  PROD_PROJECT_ID,
  type FirestoreScreenTimeDevice,
  type FirestoreDevicePairing,
} from './types';

const COLLECTION = 'device_pairings';
const EMAIL_REQUESTS = 'device_pairing_requests';
const ADMIN_EMAIL = 'admin@joystie.com';
/** Links sit in a WhatsApp chat for days. */
const PAIRING_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** The child is waiting next to the parent, so an emailed code is short-lived. */
const EMAIL_CODE_TTL_MS = 15 * 60 * 1000;
const EMAIL_RESEND_GAP_MS = 60 * 1000;
const EMAIL_HOURLY_LIMIT = 5;
const HOUR_MS = 60 * 60 * 1000;

const emailUser = defineSecret('SERVICE_FUNCTION_EMAIL_USER');
const emailPassword = defineSecret('SERVICE_FUNCTION_EMAIL_PASSWORD');
const emailFrom = defineSecret('SERVICE_FUNCTION_EMAIL_FROM');

export const DEVICE_CALLABLE = {
  region: 'us-central1' as const,
  invoker: 'public' as const,
  serviceAccount: getServiceAccount(),
};

type ChildDoc = { parentId: string; name?: string; gender?: 'boy' | 'girl' };

function getDb() {
  return admin.firestore();
}

export function deviceUid(childId: string): string {
  return `device_${childId}`;
}

function isProdProject(): boolean {
  const projectId = process.env.GCLOUD_PROJECT || admin.app().options.projectId;
  return projectId === PROD_PROJECT_ID;
}

/**
 * Play only carries the prod app. The intgr app (`joystie.child.app.intgr`) is installed by hand,
 * so intgr codes get no Play link, only the intgr scheme or the typed code.
 */
function installLinks(code: string): { playUrl: string | null; appLink: string } {
  if (isProdProject()) {
    const referrer = encodeURIComponent(`pair_${code}`);
    return {
      playUrl: `https://play.google.com/store/apps/details?id=${ANDROID_APP_ID}&referrer=${referrer}`,
      appLink: `joystie://pair?code=${code}`,
    };
  }
  return { playUrl: null, appLink: `joystie-intgr://pair?code=${code}` };
}

function newCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

/** Same format as the web `encodeParentToken`: base64url(parentId|childId|expiresAt). */
function walletToken(parentId: string, childId: string, expiresAt: number): string {
  return Buffer.from(`${parentId}|${childId}|${expiresAt}`).toString('base64url');
}

async function isAdminCaller(auth: { uid: string; token: { email?: string } }): Promise<boolean> {
  if (auth.token.email?.trim().toLowerCase() === ADMIN_EMAIL) return true;
  const user = await getDb().collection('users').doc(auth.uid).get();
  return String(user.data()?.email ?? '').trim().toLowerCase() === ADMIN_EMAIL;
}

async function activeChallengeId(childId: string): Promise<string | null> {
  const snap = await getDb()
    .collection('challenges')
    .where('childId', '==', childId)
    .where('status', '==', 'active')
    .limit(1)
    .get();
  return snap.docs[0]?.id ?? null;
}

/** New pending code for the child. Older pending codes for that child become `replaced`. */
async function allocatePairingCode(params: {
  childId: string;
  parentId: string;
  createdBy: FirestoreDevicePairing['createdBy'];
  ttlMs: number;
}): Promise<{ code: string; expiresAt: Date }> {
  const db = getDb();
  const previous = await db
    .collection(COLLECTION)
    .where('childId', '==', params.childId)
    .where('status', '==', 'pending')
    .get();

  const now = new Date();
  const expiresAt = new Date(now.getTime() + params.ttlMs);
  const challengeId = await activeChallengeId(params.childId);
  let code = '';
  for (let attempt = 0; attempt < 5 && !code; attempt += 1) {
    const candidate = newCode();
    const doc: FirestoreDevicePairing = {
      code: candidate,
      childId: params.childId,
      parentId: params.parentId,
      challengeId,
      createdBy: params.createdBy,
      status: 'pending',
      createdAt: now.toISOString(),
      expiresAt: admin.firestore.Timestamp.fromDate(expiresAt),
    };
    try {
      await db.collection(COLLECTION).doc(candidate).create(doc);
      code = candidate;
    } catch (error) {
      const existing = await db.collection(COLLECTION).doc(candidate).get();
      const stale =
        existing.exists &&
        (existing.data() as FirestoreDevicePairing).expiresAt.toMillis() < now.getTime();
      if (stale) {
        await db.collection(COLLECTION).doc(candidate).set(doc);
        code = candidate;
      } else if (!existing.exists) {
        throw error;
      }
    }
  }
  if (!code) {
    throw new functions.https.HttpsError('resource-exhausted', 'Could not allocate a code');
  }

  if (!previous.empty) {
    const batch = db.batch();
    previous.docs.forEach((docSnap) => {
      if (docSnap.id !== code) batch.update(docSnap.ref, { status: 'replaced' });
    });
    await batch.commit();
  }
  return { code, expiresAt };
}

/** Parent (dashboard tile) or operator (ops console) — new install link for the child's phone. */
export const createDevicePairing = functions.https.onCall(
  { ...DEVICE_CALLABLE },
  async (request) => {
    if (!request.auth?.uid) {
      throw new functions.https.HttpsError('unauthenticated', 'Must be signed in');
    }
    const { childId } = request.data as { childId?: string };
    if (!childId?.trim()) {
      throw new functions.https.HttpsError('invalid-argument', 'childId required');
    }

    const childSnap = await getDb().collection('children').doc(childId.trim()).get();
    if (!childSnap.exists) {
      throw new functions.https.HttpsError('not-found', 'Child not found');
    }
    const child = childSnap.data() as ChildDoc;
    const operator = child.parentId !== request.auth.uid;
    if (operator && !(await isAdminCaller(request.auth))) {
      throw new functions.https.HttpsError('permission-denied', 'Not your child');
    }

    const { code, expiresAt } = await allocatePairingCode({
      childId: childSnap.id,
      parentId: child.parentId,
      createdBy: operator ? 'operator' : 'parent',
      ttlMs: PAIRING_TTL_MS,
    });

    return {
      code,
      ...installLinks(code),
      expiresAt: expiresAt.toISOString(),
      childName: child.name ?? null,
      childGender: child.gender ?? null,
    };
  }
);

async function findParentId(email: string): Promise<string | null> {
  try {
    return (await admin.auth().getUserByEmail(email)).uid;
  } catch (error) {
    if ((error as { code?: string }).code !== 'auth/user-not-found') throw error;
  }
  const users = await getDb().collection('users').where('email', '==', email).limit(1).get();
  return users.docs[0]?.id ?? null;
}

/** Same gate as the dashboard deal UI (`useDashboardSubscribeMode`): paid, trial, promoted, or unlocked. */
async function parentWalletOpen(parentId: string): Promise<boolean> {
  const data = (await getDb().collection('users').doc(parentId).get()).data() as
    | { challengeUnlocked?: boolean; subscription?: { status?: string } }
    | undefined;
  if (data?.challengeUnlocked) return true;
  return ['trialing', 'active', 'past_due', 'promoted'].includes(data?.subscription?.status ?? '');
}

/** The parent's primary child, else the first child on the account. */
async function findPrimaryChild(
  parentId: string
): Promise<{ id: string; data: ChildDoc; parentName: string } | null> {
  const db = getDb();
  const parent = (await db.collection('users').doc(parentId).get()).data() as
    | { primaryChildId?: string; firstName?: string }
    | undefined;
  const parentName = parent?.firstName?.trim() || '';
  const primaryId = parent?.primaryChildId?.trim();
  if (primaryId && !/^draft-/i.test(primaryId)) {
    const snap = await db.collection('children').doc(primaryId).get();
    const data = snap.data() as ChildDoc | undefined;
    if (snap.exists && data?.parentId === parentId) return { id: snap.id, data, parentName };
  }
  const kids = await db.collection('children').where('parentId', '==', parentId).limit(1).get();
  const first = kids.docs[0];
  return first ? { id: first.id, data: first.data() as ChildDoc, parentName } : null;
}

/** One request a minute and five an hour per address, whether or not the address has an account. */
async function takeEmailSlot(email: string): Promise<boolean> {
  const db = getDb();
  const ref = db
    .collection(EMAIL_REQUESTS)
    .doc(createHash('sha256').update(email).digest('hex'));
  const now = Date.now();
  return db.runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data() as
      | { lastSentAt?: number; windowStart?: number; count?: number }
      | undefined;
    if (data?.lastSentAt && now - data.lastSentAt < EMAIL_RESEND_GAP_MS) return false;
    const freshWindow = !data?.windowStart || now - data.windowStart >= HOUR_MS;
    const count = freshWindow ? 0 : data?.count ?? 0;
    if (count >= EMAIL_HOURLY_LIMIT) return false;
    tx.set(ref, {
      lastSentAt: now,
      windowStart: freshWindow ? now : data?.windowStart,
      count: count + 1,
    });
    return true;
  });
}

/**
 * Android app — no auth. The child types the parent's email and the parent gets a 6-digit code.
 * Unknown addresses get the same answer as a sent code. A parent without an open wallet
 * (no paid, trial, or promoted subscription) gets `failed-precondition` and no email.
 */
export const requestDevicePairingEmail = functions.https.onCall(
  { ...DEVICE_CALLABLE, secrets: [emailUser, emailPassword, emailFrom] },
  async (request) => {
    const { email } = request.data as { email?: string };
    const clean = String(email ?? '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) || clean.length > 254) {
      throw new functions.https.HttpsError('invalid-argument', 'A valid email is required');
    }
    if (!(await takeEmailSlot(clean))) {
      throw new functions.https.HttpsError('resource-exhausted', 'Too many codes, wait a minute');
    }

    const parentId = await findParentId(clean);
    if (!parentId) {
      functions.logger.info('requestDevicePairingEmail: no parent for address');
      return { ok: true };
    }
    if (!(await parentWalletOpen(parentId))) {
      throw new functions.https.HttpsError('failed-precondition', 'Parent wallet is not open yet');
    }
    const child = await findPrimaryChild(parentId);
    if (!child) {
      functions.logger.info('requestDevicePairingEmail: parent has no child');
      return { ok: true };
    }

    const { code } = await allocatePairingCode({
      childId: child.id,
      parentId,
      createdBy: 'email',
      ttlMs: EMAIL_CODE_TTL_MS,
    });
    await sendDevicePairingCodeEmail({
      to: clean,
      parentName: child.parentName,
      childName: child.data.name?.trim() || '',
      childGender: child.data.gender,
      code,
    });
    return { ok: true };
  }
);

/** Android app — no auth; the single-use code is the secret. */
export const claimDevicePairing = functions.https.onCall(
  { ...DEVICE_CALLABLE },
  async (request) => {
    const { code } = request.data as { code?: string };
    const clean = String(code ?? '').replace(/\D/g, '');
    if (clean.length !== 6) {
      throw new functions.https.HttpsError('invalid-argument', 'A 6-digit code is required');
    }

    const db = getDb();
    const ref = db.collection(COLLECTION).doc(clean);
    const now = new Date();
    const pairing = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) {
        throw new functions.https.HttpsError('not-found', 'Code not found');
      }
      const data = snap.data() as FirestoreDevicePairing;
      if (data.status !== 'pending') {
        throw new functions.https.HttpsError('failed-precondition', 'Code already used');
      }
      if (data.expiresAt.toMillis() < now.getTime()) {
        throw new functions.https.HttpsError('deadline-exceeded', 'Code expired');
      }
      tx.update(ref, { status: 'claimed', claimedAt: now.toISOString() });
      return data;
    });

    const uid = deviceUid(pairing.childId);
    await admin.auth().revokeRefreshTokens(uid).catch((error: { code?: string }) => {
      if (error.code !== 'auth/user-not-found') throw error;
    });
    const token = await admin.auth().createCustomToken(uid, {
      role: DEVICE_ROLE,
      childId: pairing.childId,
    });

    const childRef = db.collection('children').doc(pairing.childId);
    const before = (await childRef.get()).data() as
      | (ChildDoc & { screenTimeDevice?: FirestoreScreenTimeDevice })
      | undefined;
    const screenTimeDevice: FirestoreScreenTimeDevice = {
      platform: 'android',
      pairedAt: now.toISOString(),
      permissionGranted: before?.screenTimeDevice?.permissionGranted ?? false,
    };
    await childRef.update({ screenTimeDevice, updatedAt: now.toISOString() });

    const sessionEndsAt = now.getTime() + DEVICE_SESSION_MS;
    return {
      token,
      childName: before?.name ?? null,
      childGender: before?.gender ?? null,
      walletToken: walletToken(pairing.parentId, pairing.childId, sessionEndsAt),
      sessionDays: DEVICE_SESSION_DAYS,
    };
  }
);
