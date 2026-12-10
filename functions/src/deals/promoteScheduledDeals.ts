import * as admin from 'firebase-admin';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { getServiceAccount } from '../serviceAccount';

const OPEN_STATUSES = ['trialing', 'active', 'past_due', 'promoted'];

/** `YYYY-MM-DD` in Jerusalem, the calendar the deal week uses. */
function jerusalemToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());
}

async function walletOpen(parentId: string): Promise<boolean> {
  const data = (await admin.firestore().collection('users').doc(parentId).get()).data() as
    | { challengeUnlocked?: boolean; subscription?: { status?: string } }
    | undefined;
  if (data?.challengeUnlocked) return true;
  return OPEN_STATUSES.includes(data?.subscription?.status ?? '');
}

/**
 * Sunday 00:10 Asia/Jerusalem.
 * A parent edit saved for this Sunday becomes the current deal even if nobody opens the app.
 * A closed wallet (not subscribed, not promoted, deal locked) is left scheduled.
 */
export const scheduledDealTerms = onSchedule(
  {
    schedule: '10 0 * * 0',
    timeZone: 'Asia/Jerusalem',
    region: 'us-central1',
    serviceAccount: getServiceAccount(),
  },
  async () => {
    const today = jerusalemToday();
    const db = admin.firestore();
    const snap = await db.collection('challenges').where('status', '==', 'scheduled').get();
    const byParent = new Map<string, FirebaseFirestore.QueryDocumentSnapshot[]>();
    for (const doc of snap.docs) {
      const parentId = String(doc.get('parentId') || '');
      if (!parentId) continue;
      const list = byParent.get(parentId) ?? [];
      list.push(doc);
      byParent.set(parentId, list);
    }

    for (const [parentId, docs] of byParent) {
      if (!(await walletOpen(parentId))) continue;
      const due = docs
        .filter((doc) => {
          const from = String(doc.get('effectiveFrom') || '').slice(0, 10);
          return Boolean(from) && from <= today && typeof doc.get('selectedBudget') === 'number';
        })
        .sort((a, b) => String(b.get('effectiveFrom')).localeCompare(String(a.get('effectiveFrom'))));
      const next = due[0];
      if (!next) continue;
      const stale = due.slice(1);
      const family = await db.collection('challenges').where('parentId', '==', parentId).get();
      const active = family.docs.filter((doc) => doc.get('isActive') === true && doc.id !== next.id);

      await db.runTransaction(async (tx) => {
        const fresh = await tx.get(next.ref);
        const currentActive = [];
        for (const doc of active) currentActive.push(await tx.get(doc.ref));
        const currentStale = [];
        for (const doc of stale) currentStale.push(await tx.get(doc.ref));
        if (fresh.get('status') !== 'scheduled') return;
        const now = new Date().toISOString();
        for (const current of currentActive) {
          if (current.get('isActive') === true) {
            tx.update(current.ref, { isActive: false, status: 'replaced', updatedAt: now });
          }
        }
        for (const current of currentStale) {
          if (current.get('status') === 'scheduled') {
            tx.update(current.ref, { isActive: false, status: 'replaced', updatedAt: now });
          }
        }
        tx.update(next.ref, { isActive: true, status: 'active', updatedAt: now });
      });
      console.log('[scheduledDealTerms] promoted', parentId, next.id);
    }
  }
);
