import * as admin from 'firebase-admin';
import * as functions from 'firebase-functions/v2';
import { createLowProfileDeal } from './client';
import {
  CARDCOM_PAY_FAILED_PATH,
  CARDCOM_PAY_SUCCESS_PATH,
} from './paths';
import { findPromoCode } from './promoCodes';
import {
  billingMonthIndex,
  isPaidPlan,
  SESSION_SHEKELS,
  sessionsIncluded,
} from './pricing';
import {
  cardcomSecrets,
  getBaseUrl,
  getCardcomWebhookUrl,
  getCreds,
} from './runtime';
import { getServiceAccount } from '../../serviceAccount';

const CALLABLE = {
  region: 'us-central1' as const,
  invoker: 'public' as const,
  serviceAccount: getServiceAccount(),
  secrets: [...cardcomSecrets],
};

function db() {
  return admin.firestore();
}

function requireUid(request: { auth?: { uid?: string } }): string {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new functions.https.HttpsError('unauthenticated', 'יש להתחבר');
  }
  return uid;
}

type SubDoc = {
  status?: string;
  plan?: string;
  startedAt?: string;
  currentPeriodEnd?: string;
  sessionsIncluded?: number;
  sessionsUsed?: number;
};

async function readSub(uid: string): Promise<SubDoc> {
  const snap = await db().collection('users').doc(uid).get();
  return (snap.data()?.subscription as SubDoc | undefined) ?? {};
}

// TODO(receipts): refunds are not built. A refund action must also create the refund document.
export const cancelSubscription = functions.https.onCall(CALLABLE, async (request) => {
  const uid = requireUid(request);
  const sub = await readSub(uid);
  if (sub.status !== 'active' && sub.status !== 'past_due') {
    throw new functions.https.HttpsError('failed-precondition', 'אין מנוי פעיל לביטול');
  }
  const now = new Date().toISOString();
  await db()
    .collection('users')
    .doc(uid)
    .set(
      {
        subscription: { cancelAtPeriodEnd: true, updatedAt: now },
        updatedAt: now,
      },
      { merge: true }
    );
  return { currentPeriodEnd: sub.currentPeriodEnd ?? null };
});

export const setDoriAddon = functions.https.onCall(CALLABLE, async (request) => {
  const uid = requireUid(request);
  const enabled = request.data?.enabled === true;
  const sub = await readSub(uid);
  if (sub.status !== 'active' && sub.status !== 'past_due') {
    throw new functions.https.HttpsError('failed-precondition', 'אפשר להוסיף את דורי רק במנוי פעיל');
  }
  const now = new Date().toISOString();
  await db()
    .collection('users')
    .doc(uid)
    .set(
      {
        subscription: { doriAddon: enabled, updatedAt: now },
        updatedAt: now,
      },
      { merge: true }
    );
  return { doriAddon: enabled };
});

export const createCardUpdateCheckout = functions.https.onCall(CALLABLE, async (request) => {
  const uid = requireUid(request);
  const sub = await readSub(uid);
  if (sub.status !== 'active' && sub.status !== 'past_due') {
    throw new functions.https.HttpsError('failed-precondition', 'אין מנוי לעדכון כרטיס');
  }
  const returnValue = `card_${uid}_${Date.now()}`;
  const base = getBaseUrl();
  const result = await createLowProfileDeal(getCreds(), {
    Operation: 'CreateTokenOnly',
    ReturnValue: returnValue,
    Amount: 0,
    ProductName: 'Joystie עדכון כרטיס',
    SuccessRedirectUrl: `${base}${CARDCOM_PAY_SUCCESS_PATH}`,
    FailedRedirectUrl: `${base}${CARDCOM_PAY_FAILED_PATH}`,
    WebHookUrl: getCardcomWebhookUrl(),
    Language: 'he',
    ISOCoinId: 1,
  });
  return { checkoutUrl: result.Url };
});

export const buyPersonalSession = functions.https.onCall(CALLABLE, async (request) => {
  const uid = requireUid(request);
  const userRef = db().collection('users').doc(uid);
  const now = new Date();
  const claimed = await db().runTransaction(async (tx) => {
    const snap = await tx.get(userRef);
    const sub = (snap.data()?.subscription as SubDoc | undefined) ?? {};
    const monthIndex = sub.startedAt ? billingMonthIndex(sub.startedAt, now) : 99;
    const allowance = isPaidPlan(sub.plan) ? sessionsIncluded(sub.plan, monthIndex) : 0;
    const included = Number(sub.sessionsIncluded || 0);
    const used = Number(sub.sessionsUsed || 0);
    if (!(allowance > 0 && used < included)) return null;
    const next = used + 1;
    const nowIso = now.toISOString();
    tx.set(
      userRef,
      {
        subscription: { sessionsUsed: next, updatedAt: nowIso },
        updatedAt: nowIso,
      },
      { merge: true }
    );
    return next;
  });
  if (claimed != null) {
    return { charged: false, sessionsUsed: claimed };
  }

  // TODO(receipts): attach a קבלה document for the ₪260 session.
  const returnValue = `session_${uid}_${Date.now()}`;
  const base = getBaseUrl();
  const result = await createLowProfileDeal(getCreds(), {
    Operation: 'ChargeOnly',
    ReturnValue: returnValue,
    Amount: SESSION_SHEKELS,
    ProductName: 'Joystie פגישה אישית',
    SuccessRedirectUrl: `${base}${CARDCOM_PAY_SUCCESS_PATH}`,
    FailedRedirectUrl: `${base}${CARDCOM_PAY_FAILED_PATH}`,
    WebHookUrl: getCardcomWebhookUrl(),
    Language: 'he',
    ISOCoinId: 1,
  });
  return { charged: true, checkoutUrl: result.Url, amountShekels: SESSION_SHEKELS };
});

export const redeemPromoCode = functions.https.onCall(
  {
    region: 'us-central1',
    invoker: 'public',
    serviceAccount: getServiceAccount(),
  },
  async (request) => {
    const uid = requireUid(request);
    const entry = findPromoCode(request.data?.code);
    if (!entry) {
      throw new functions.https.HttpsError('not-found', 'הקוד לא תקף');
    }

    const now = new Date().toISOString();
    const userRef = db().collection('users').doc(uid);
    const redemptionRef = db().collection('promo_redemptions').doc(uid);

    await db().runTransaction(async (tx) => {
      const [userSnap, redemptionSnap] = await Promise.all([tx.get(userRef), tx.get(redemptionRef)]);
      if (redemptionSnap.exists) {
        throw new functions.https.HttpsError('already-exists', 'כבר השתמשתם בקוד הטבה');
      }
      const status = String(userSnap.data()?.subscription?.status || '');
      if (status === 'active' || status === 'past_due' || status === 'checkout_pending' || status === 'promoted') {
        throw new functions.https.HttpsError('failed-precondition', 'אי אפשר להפעיל קוד על מנוי פעיל');
      }
      tx.set(redemptionRef, {
        uid,
        code: entry.code,
        promoExpiresOn: entry.expiresOn,
        redeemedAt: now,
      });
      tx.set(
        userRef,
        {
          subscription: {
            provider: 'none',
            status: 'promoted',
            promoCode: entry.code,
            promoRedeemedAt: now,
            promoExpiresOn: entry.expiresOn,
            doriAddon: false,
            sessionsIncluded: 0,
            sessionsUsed: 0,
            updatedAt: now,
          },
          challengeUnlocked: true,
          updatedAt: now,
        },
        { merge: true }
      );
    });

    return { status: 'promoted' as const, promoExpiresOn: entry.expiresOn };
  }
);
