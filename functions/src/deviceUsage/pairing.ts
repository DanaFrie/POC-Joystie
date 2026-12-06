import { randomInt } from 'crypto';
import * as admin from 'firebase-admin';
import * as functions from 'firebase-functions/v2';
import { getServiceAccount } from '../serviceAccount';
import {
  ANDROID_APP_ID,
  DEVICE_ROLE,
  PROD_PROJECT_ID,
  type FirestoreScreenTimeDevice,
  type FirestoreDevicePairing,
} from './types';

const COLLECTION = 'device_pairings';
const ADMIN_EMAIL = 'admin@joystie.com';
/** Links sit in a WhatsApp chat for days. */
const PAIRING_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const DEVICE_CALLABLE = {
  region: 'us-central1' as const,
  invoker: 'public' as const,
  serviceAccount: getServiceAccount(),
};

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
    const child = childSnap.data() as { parentId: string; name?: string; gender?: 'boy' | 'girl' };
    const operator = child.parentId !== request.auth.uid;
    if (operator && !(await isAdminCaller(request.auth))) {
      throw new functions.https.HttpsError('permission-denied', 'Not your child');
    }

    const db = getDb();
    const previous = await db
      .collection(COLLECTION)
      .where('childId', '==', childSnap.id)
      .where('status', '==', 'pending')
      .get();

    const now = new Date();
    const challengeId = await activeChallengeId(childSnap.id);
    let code = '';
    for (let attempt = 0; attempt < 5 && !code; attempt += 1) {
      const candidate = newCode();
      const doc: FirestoreDevicePairing = {
        code: candidate,
        childId: childSnap.id,
        parentId: child.parentId,
        challengeId,
        createdBy: operator ? 'operator' : 'parent',
        status: 'pending',
        createdAt: now.toISOString(),
        expiresAt: admin.firestore.Timestamp.fromMillis(now.getTime() + PAIRING_TTL_MS),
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

    return {
      code,
      ...installLinks(code),
      expiresAt: new Date(now.getTime() + PAIRING_TTL_MS).toISOString(),
      childName: child.name ?? null,
      childGender: child.gender ?? null,
    };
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

    const screenTimeDevice: FirestoreScreenTimeDevice = {
      platform: 'android',
      pairedAt: now.toISOString(),
      permissionGranted: false,
    };
    const childRef = db.collection('children').doc(pairing.childId);
    await childRef.update({ screenTimeDevice, updatedAt: now.toISOString() });
    const child = (await childRef.get()).data() as { name?: string; gender?: 'boy' | 'girl' } | undefined;

    return {
      token,
      childName: child?.name ?? null,
      childGender: child?.gender ?? null,
    };
  }
);
