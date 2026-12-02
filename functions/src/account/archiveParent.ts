import * as admin from 'firebase-admin';
import * as functions from 'firebase-functions/v2';
import { clearParentOnboardingRtdb } from '../bonding/invites';
import { getServiceAccount } from '../serviceAccount';

/**
 * Live collection -> archive collection.
 * Keep this list in sync with scripts/archive-user.mjs.
 */
export const ARCHIVE_PARENT_ID_COLLECTIONS = [
  ['children', 'children_archive', 'parentId'],
  ['challenges', 'challenges_archive', 'parentId'],
  ['bonding_invites', 'bonding_invites_archive', 'parentId'],
  ['billing_charges', 'billing_charges_archive', 'uid'],
  ['consultant_orders', 'consultant_orders_archive', 'uid'],
] as const;

const DOC_ID_COLLECTIONS = [
  ['users', 'users_archive'],
  ['billing_tokens', 'billing_tokens_archive'],
  ['promo_redemptions', 'promo_redemptions_archive'],
] as const;

function db() {
  return admin.firestore();
}

async function commitChunks(writes: FirebaseFirestore.WriteBatch[], ops: Array<(batch: FirebaseFirestore.WriteBatch) => void>) {
  let batch = db().batch();
  let count = 0;
  const flush = async () => {
    if (count === 0) return;
    writes.push(batch);
    await batch.commit();
    batch = db().batch();
    count = 0;
  };
  for (const op of ops) {
    op(batch);
    count += 1;
    if (count >= 180) await flush();
  }
  await flush();
}

function stamp(
  data: FirebaseFirestore.DocumentData,
  archivedAt: string,
  archivedBy: 'self' | 'script'
): FirebaseFirestore.DocumentData {
  return { ...data, archivedAt, archivedBy };
}

async function storageBuckets(): Promise<string[]> {
  const projectId =
    process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || admin.app().options.projectId || '';
  const configured =
    process.env.FIREBASE_STORAGE_BUCKET ||
    (admin.app().options.storageBucket as string | undefined);
  return [configured, projectId ? `${projectId}.firebasestorage.app` : '', projectId ? `${projectId}.appspot.com` : '']
    .filter((name, index, all): name is string => Boolean(name) && all.indexOf(name) === index);
}

async function moveFamilyStorage(parentId: string): Promise<void> {
  const prefix = `families/${parentId}/`;
  const destPrefix = `families_archive/${parentId}/`;
  for (const bucketName of await storageBuckets()) {
    try {
      const bucket = admin.storage().bucket(bucketName);
      const [files] = await bucket.getFiles({ prefix });
      for (const file of files) {
        if (!file.name.startsWith(prefix) || file.name.endsWith('/')) continue;
        const dest = `${destPrefix}${file.name.slice(prefix.length)}`;
        await file.copy(bucket.file(dest));
        await file.delete();
      }
      return;
    } catch (error) {
      console.error('[archiveParent] storage bucket failed', { bucketName, error });
    }
  }
}

export async function archiveParentAccount(uid: string, archivedBy: 'self' | 'script'): Promise<void> {
  const userRef = db().collection('users').doc(uid);
  const archiveRef = db().collection('users_archive').doc(uid);
  const [userSnap, archiveSnap] = await Promise.all([userRef.get(), archiveRef.get()]);
  if (!userSnap.exists) {
    throw new functions.https.HttpsError('not-found', 'החשבון לא נמצא');
  }
  if (archiveSnap.exists) {
    throw new functions.https.HttpsError('already-exists', 'החשבון כבר בארכיון');
  }

  const now = new Date().toISOString();
  await userRef.set(
    {
      subscription: {
        status: 'canceled',
        nextChargeAt: admin.firestore.FieldValue.delete(),
        cancelAtPeriodEnd: true,
        updatedAt: now,
      },
      challengeUnlocked: false,
      updatedAt: now,
    },
    { merge: true }
  );

  const fresh = await userRef.get();
  const archivedAt = new Date().toISOString();
  const roomIds: string[] = [];
  const inviteIds: string[] = [];
  const ops: Array<(batch: FirebaseFirestore.WriteBatch) => void> = [];

  ops.push((batch) => {
    batch.set(archiveRef, stamp(fresh.data() || {}, archivedAt, archivedBy));
    batch.delete(userRef);
  });

  for (const [liveName, archiveName] of DOC_ID_COLLECTIONS) {
    if (liveName === 'users') continue;
    const live = db().collection(liveName).doc(uid);
    const snap = await live.get();
    if (!snap.exists) continue;
    ops.push((batch) => {
      batch.set(db().collection(archiveName).doc(uid), stamp(snap.data() || {}, archivedAt, archivedBy));
      batch.delete(live);
    });
  }

  for (const [liveName, archiveName, field] of ARCHIVE_PARENT_ID_COLLECTIONS) {
    const snap = await db().collection(liveName).where(field, '==', uid).get();
    for (const doc of snap.docs) {
      if (liveName === 'bonding_invites') {
        inviteIds.push(doc.id);
        const roomId = String(doc.data().gameRoomId || '');
        if (roomId) roomIds.push(roomId);
      }
      ops.push((batch) => {
        batch.set(
          db().collection(archiveName).doc(doc.id),
          stamp(doc.data(), archivedAt, archivedBy)
        );
        batch.delete(doc.ref);
      });
      if (liveName === 'challenges') {
        const weeks = await doc.ref.collection('weeks').get();
        for (const week of weeks.docs) {
          ops.push((batch) => {
            batch.set(
              db().collection(archiveName).doc(doc.id).collection('weeks').doc(week.id),
              stamp(week.data(), archivedAt, archivedBy)
            );
            batch.delete(week.ref);
          });
        }
      }
    }
  }

  await commitChunks([], ops);
  await moveFamilyStorage(uid);
  await clearParentOnboardingRtdb(uid, roomIds);
  await Promise.all(
    inviteIds.map(async (inviteId) => {
      const ref = admin.database().ref(`onboardingBondingInvites/${inviteId}`);
      const snap = await ref.get();
      if (!snap.exists()) return;
      await ref.update({ status: 'completed', completedAt: archivedAt, expiresAt: archivedAt });
    })
  );
}

export const deleteMyAccount = functions.https.onCall(
  {
    region: 'us-central1',
    invoker: 'public',
    serviceAccount: getServiceAccount(),
  },
  async (request) => {
    const uid = request.auth?.uid;
    if (!uid) {
      throw new functions.https.HttpsError('unauthenticated', 'יש להתחבר');
    }
    await archiveParentAccount(uid, 'self');
    await admin.auth().deleteUser(uid);
    return { ok: true };
  }
);
