import * as admin from 'firebase-admin';
import { extractTokenFromLpResult, saveBillingToken } from './tokenStore';
import {
  addOneBillingMonth,
  isPaidPlan,
  packageAmount,
  sessionsIncluded,
  type PaidPlan,
} from './pricing';
import type { CardcomWebhookPayload } from './types';

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : undefined;
}

function chargedShekels(verified: Record<string, unknown>): number | undefined {
  const trx = asRecord(verified.TranzactionInfo);
  const doc = asRecord(verified.DocumentInfo);
  const raw = trx?.Amount ?? verified.Amount ?? doc?.Amount;
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return undefined;
  return Math.round(num);
}

function parseSubReturn(returnValue: string): { plan: PaidPlan; uid: string } | null {
  const match = returnValue.match(/^sub_(whatsapp|personal)_(.+)_(\d{10,16})$/);
  if (!match || !isPaidPlan(match[1])) return null;
  return { plan: match[1], uid: match[2] };
}

function parseUidReturn(prefix: 'card' | 'session', returnValue: string): string | null {
  const match = returnValue.match(new RegExp(`^${prefix}_(.+)_(\\d{10,16})$`));
  return match?.[1] || null;
}

function db() {
  return admin.firestore();
}

/**
 * Hosted-page results for a new subscription, a card swap, or a one-off session.
 * Returns an HTTP status when the return value belongs here, otherwise null.
 */
export async function handleHostedBillingWebhook(
  returnValue: string,
  lowProfileId: string,
  responseCode: number,
  description: string,
  verified: Record<string, unknown>,
  payload: CardcomWebhookPayload
): Promise<number | null> {
  const sub = parseSubReturn(returnValue);
  const cardUid = parseUidReturn('card', returnValue);
  const sessionUid = parseUidReturn('session', returnValue);
  if (!sub && !cardUid && !sessionUid) return null;

  const now = new Date();
  const nowIso = now.toISOString();

  if (sub) {
    const userRef = db().collection('users').doc(sub.uid);
    const existingSub = asRecord((await userRef.get()).data()?.subscription);
    const existingStatus = String(existingSub?.status || '');
    const keepCurrent =
      existingStatus === 'active' ||
      existingStatus === 'past_due' ||
      existingStatus === 'promoted';
    if (responseCode !== 0) {
      if (keepCurrent) return 200;
      await userRef.set(
        {
          subscription: {
            provider: 'cardcom',
            status: 'payment_failed',
            plan: sub.plan,
            lastError: description,
            updatedAt: nowIso,
          },
          updatedAt: nowIso,
        },
        { merge: true }
      );
      return 200;
    }

    // A new checkout stores this id while still checkout_pending. Only skip once that charge is active.
    const sameSession =
      existingSub?.lowProfileId === lowProfileId || existingSub?.returnValue === returnValue;
    if (sameSession && (existingStatus === 'active' || existingStatus === 'past_due')) {
      return 200;
    }

    const expected = packageAmount(sub.plan);
    const paid = chargedShekels(verified);
    if (paid !== expected) {
      if (keepCurrent) return 200;
      console.error('[cardcomWebhook] subscription amount mismatch', {
        uid: sub.uid,
        expected,
        paid,
        lowProfileId,
      });
      await userRef.set(
        {
          subscription: {
            provider: 'cardcom',
            status: 'payment_failed',
            plan: sub.plan,
            lastError: 'amount mismatch',
            updatedAt: nowIso,
          },
          updatedAt: nowIso,
        },
        { merge: true }
      );
      return 200;
    }

    const storedToken = extractTokenFromLpResult(verified, payload);
    if (!storedToken) {
      console.error('[cardcomWebhook] subscription success but no token', {
        uid: sub.uid,
        lowProfileId,
      });
    } else {
      await saveBillingToken(db(), sub.uid, lowProfileId, storedToken, nowIso);
    }

    const periodEnd = addOneBillingMonth(now);
    await userRef.set(
      {
        subscription: {
          provider: 'cardcom',
          status: 'active',
          plan: sub.plan,
          startedAt: nowIso,
          currentPeriodEnd: periodEnd,
          nextChargeAt: periodEnd,
          cancelAtPeriodEnd: false,
          doriAddon: false,
          failedAttempts: 0,
          sessionsIncluded: sessionsIncluded(sub.plan, 0),
          sessionsUsed: 0,
          amountShekels: expected,
          lowProfileId,
          returnValue,
          cardcomVerifiedAt: nowIso,
          hasStoredToken: Boolean(storedToken),
          ...(storedToken?.last4 ? { cardLast4: storedToken.last4 } : {}),
          updatedAt: nowIso,
        },
        challengeUnlocked: true,
        updatedAt: nowIso,
      },
      { merge: true }
    );
    await db().collection('billing_charges').add({
      uid: sub.uid,
      periodKey: `sub_${sub.uid}_${nowIso.slice(0, 10)}`,
      amountShekels: expected,
      status: 'paid',
      lowProfileId,
      kind: 'initial',
      createdAt: nowIso,
    });
    return 200;
  }

  const uid = cardUid || sessionUid;
  if (!uid) return 400;
  if (responseCode !== 0) {
    if (sessionUid) {
      await db().collection('billing_charges').add({
        uid,
        amountShekels: 260,
        status: 'failed',
        kind: 'session',
        lastError: description,
        lowProfileId,
        createdAt: nowIso,
      });
    }
    return 200;
  }

  if (cardUid) {
    const storedToken = extractTokenFromLpResult(verified, payload);
    if (!storedToken) {
      console.error('[cardcomWebhook] card update without token', { uid, lowProfileId });
      return 200;
    }
    await saveBillingToken(db(), uid, lowProfileId, storedToken, nowIso);
    await db()
      .collection('users')
      .doc(uid)
      .set(
        {
          subscription: {
            hasStoredToken: true,
            ...(storedToken.last4 ? { cardLast4: storedToken.last4 } : {}),
            lowProfileId,
            cardcomVerifiedAt: nowIso,
            updatedAt: nowIso,
          },
          updatedAt: nowIso,
        },
        { merge: true }
      );
    return 200;
  }

  const paid = chargedShekels(verified);
  if (paid !== 260) {
    console.error('[cardcomWebhook] session amount mismatch', { uid, paid, lowProfileId });
    return 200;
  }
  await db().collection('billing_charges').add({
    uid,
    amountShekels: 260,
    status: 'paid',
    kind: 'session',
    lowProfileId,
    createdAt: nowIso,
  });
  return 200;
}
