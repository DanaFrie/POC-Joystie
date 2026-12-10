import * as admin from 'firebase-admin';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { chargeStoredToken } from './client';
import {
  addOneBillingMonth,
  amountForMonth,
  billingMonthIndex,
  cardExpirationMMYY,
  isPaidPlan,
  jerusalemDayString,
  productNameForAmount,
  retryAtIso,
  sessionsIncluded,
} from './pricing';
import {
  cardcomRecurringTerminal,
  cardcomSecrets,
  getCreds,
  recurringTerminalEnabled,
} from './runtime';
import { getServiceAccount } from '../../serviceAccount';

type SubDoc = {
  status?: string;
  plan?: string;
  startedAt?: string;
  currentPeriodEnd?: string;
  nextChargeAt?: string;
  cancelAtPeriodEnd?: boolean;
  doriAddon?: boolean;
  failedAttempts?: number;
  chargeAnchorAt?: string;
  promoExpiresOn?: string | null;
};

function db() {
  return admin.firestore();
}

function transactionId(verified: Record<string, unknown>): string | undefined {
  const trx = verified.TranzactionInfo as Record<string, unknown> | undefined;
  const raw = trx?.TranzactionId ?? verified.TranzactionId ?? verified.InternalDealNumber;
  return raw === undefined || raw === null ? undefined : String(raw);
}

async function lockUser(uid: string, status: 'canceled' | 'expired', reason: string): Promise<void> {
  const now = new Date().toISOString();
  await db()
    .collection('users')
    .doc(uid)
    .set(
      {
        subscription: {
          status,
          nextChargeAt: admin.firestore.FieldValue.delete(),
          lastError: reason,
          updatedAt: now,
        },
        challengeUnlocked: false,
        updatedAt: now,
      },
      { merge: true }
    );
}

async function recordCharge(
  uid: string,
  periodKey: string,
  amount: number,
  status: 'paid' | 'failed',
  extra: Record<string, unknown>
): Promise<void> {
  const now = new Date().toISOString();
  await db()
    .collection('billing_charges')
    .doc(`${uid}_${periodKey}`)
    .set(
      {
        uid,
        periodKey,
        amountShekels: amount,
        status,
        kind: 'renewal',
        updatedAt: now,
        createdAt: now,
        ...extra,
      },
      { merge: true }
    );
}

async function chargeDueUser(uid: string, sub: SubDoc, now: Date): Promise<void> {
  const nowIso = now.toISOString();
  if (sub.cancelAtPeriodEnd) {
    if (!sub.currentPeriodEnd || sub.currentPeriodEnd <= nowIso) {
      await lockUser(uid, 'canceled', 'canceled');
    }
    return;
  }
  if (!isPaidPlan(sub.plan) || !sub.startedAt) {
    console.error('[billingRenewals] active user missing plan', { uid });
    return;
  }

  const monthIndex = billingMonthIndex(sub.startedAt, now);
  const amount = amountForMonth(sub.plan, monthIndex, Boolean(sub.doriAddon));
  if (amount === null) {
    await lockUser(uid, 'expired', 'first year ended');
    return;
  }

  const tokenSnap = await db().collection('billing_tokens').doc(uid).get();
  const token = tokenSnap.data() as
    | { token?: string; cardMonth?: number; cardYear?: number }
    | undefined;
  const expiration = cardExpirationMMYY(token?.cardMonth, token?.cardYear);
  if (!token?.token || !expiration) {
    await markFailure(uid, sub, now, amount, 'missing token');
    return;
  }

  const attempt = Number(sub.failedAttempts || 0);
  const dueDay = jerusalemDayString(new Date(sub.chargeAnchorAt || sub.nextChargeAt || nowIso));
  const periodKey = `${dueDay}_${attempt}`;
  let verified: Record<string, unknown>;
  // TODO(receipts): pass a קבלה document (saved billingName + email) and store DocumentInfo
  // in billing_documents/{uid}/items on success.
  try {
    verified = await chargeStoredToken(getCreds(), {
      token: token.token,
      cardExpirationMMYY: expiration,
      amount,
      externalUniqTranId: `sub_${uid}_${periodKey}`.slice(0, 50),
      productName: productNameForAmount(sub.plan, monthIndex, amount),
      isAutoRecurringPayment: recurringTerminalEnabled(),
    });
  } catch (error) {
    console.error('[billingRenewals] charge request failed', { uid, error });
    await markFailure(uid, sub, now, amount, error instanceof Error ? error.message : 'charge failed');
    return;
  }

  if (Number(verified.ResponseCode) !== 0) {
    await markFailure(uid, sub, now, amount, String(verified.Description || verified.ResponseCode || 'declined'));
    return;
  }

  const anchor = new Date(sub.currentPeriodEnd || nowIso);
  const nextEnd = addOneBillingMonth(anchor);
  const nextIndex = billingMonthIndex(sub.startedAt, new Date(nextEnd));
  await db()
    .collection('users')
    .doc(uid)
    .set(
      {
        subscription: {
          status: 'active',
          currentPeriodEnd: nextEnd,
          nextChargeAt: nextEnd,
          failedAttempts: 0,
          chargeAnchorAt: admin.firestore.FieldValue.delete(),
          amountShekels: amount,
          sessionsIncluded: sessionsIncluded(sub.plan, nextIndex),
          sessionsUsed: 0,
          lastError: admin.firestore.FieldValue.delete(),
          updatedAt: nowIso,
        },
        challengeUnlocked: true,
        updatedAt: nowIso,
      },
      { merge: true }
    );
  await recordCharge(uid, periodKey, amount, 'paid', {
    cardcomTransactionId: transactionId(verified) ?? null,
  });
}

async function markFailure(
  uid: string,
  sub: SubDoc,
  now: Date,
  amount: number,
  reason: string
): Promise<void> {
  const attempts = Number(sub.failedAttempts || 0) + 1;
  const anchor = sub.chargeAnchorAt || sub.nextChargeAt || now.toISOString();
  const retryAt = retryAtIso(anchor, attempts);
  const nowIso = now.toISOString();
  const dueDay = jerusalemDayString(new Date(anchor));
  await recordCharge(uid, `${dueDay}_${attempts}`, amount, 'failed', { lastError: reason });

  if (!retryAt) {
    await lockUser(uid, 'canceled', reason);
    return;
  }

  await db()
    .collection('users')
    .doc(uid)
    .set(
      {
        subscription: {
          status: 'past_due',
          failedAttempts: attempts,
          chargeAnchorAt: anchor,
          nextChargeAt: retryAt,
          lastError: reason,
          updatedAt: nowIso,
        },
        updatedAt: nowIso,
      },
      { merge: true }
    );
}

async function chargeDue(now: Date): Promise<void> {
  const nowIso = now.toISOString();
  for (const status of ['active', 'past_due'] as const) {
    const snap = await db()
      .collection('users')
      .where('subscription.status', '==', status)
      .where('subscription.nextChargeAt', '<=', nowIso)
      .limit(50)
      .get();
    for (const doc of snap.docs) {
      const sub = (doc.data().subscription || {}) as SubDoc;
      try {
        await chargeDueUser(doc.id, sub, now);
      } catch (error) {
        console.error('[billingRenewals] user failed', { uid: doc.id, error });
      }
    }
  }
}

async function expirePromos(now: Date): Promise<void> {
  const today = jerusalemDayString(now);
  const snap = await db()
    .collection('users')
    .where('subscription.status', '==', 'promoted')
    .where('subscription.promoExpiresOn', '<=', today)
    .limit(50)
    .get();
  for (const doc of snap.docs) {
    await lockUser(doc.id, 'expired', 'promo ended');
  }
}

export const scheduledBillingRenewals = onSchedule(
  {
    schedule: 'every day 08:00',
    timeZone: 'Asia/Jerusalem',
    region: 'us-central1',
    serviceAccount: getServiceAccount(),
    secrets: [...cardcomSecrets, cardcomRecurringTerminal],
  },
  async () => {
    const now = new Date();
    await chargeDue(now);
    await expirePromos(now);
  }
);
