/**
 * Cardcom trial checkout (S2 payment gate) + consultant ChargeOnly.
 */
import { getFunctionsInstance } from '@/lib/firebase';
import type { OnboardingSubscriptionPlan } from '@/constants/onboarding-subscription-layout';
import type { ConsultantOfferId } from '@/constants/consultant-marketing';
import { httpsCallable } from 'firebase/functions';
import { billingCallableErrorMessage } from '@/lib/api/billingErrors';
import { createContextLogger } from '@/utils/logger';

const logger = createContextLogger('BillingAPI');

export interface CardcomSubscriptionCheckoutResult {
  checkoutUrl: string;
  lowProfileId: string;
  amountShekels: number;
}

export interface CardcomSubscriptionCheckoutInput {
  plan: OnboardingSubscriptionPlan;
}

/** Charge month 1 and store the card. Redirects the parent to CardCom. */
export async function createCardcomSubscriptionCheckout(
  input: CardcomSubscriptionCheckoutInput
): Promise<CardcomSubscriptionCheckoutResult> {
  const functions = await getFunctionsInstance();
  const fn = httpsCallable<CardcomSubscriptionCheckoutInput, CardcomSubscriptionCheckoutResult>(
    functions,
    'createCardcomSubscriptionCheckout'
  );
  logger.log('createCardcomSubscriptionCheckout', { plan: input.plan });
  try {
    const { data } = await fn(input);
    return data;
  } catch (err) {
    logger.error('createCardcomSubscriptionCheckout failed', err);
    throw new Error(billingCallableErrorMessage(err));
  }
}

async function callBilling<T>(name: string, payload?: Record<string, unknown>): Promise<T> {
  const functions = await getFunctionsInstance();
  const fn = httpsCallable<Record<string, unknown> | undefined, T>(functions, name);
  try {
    const { data } = await fn(payload);
    return data;
  } catch (err) {
    logger.error(`${name} failed`, err);
    throw new Error(billingCallableErrorMessage(err));
  }
}

export function cancelSubscription(): Promise<{ currentPeriodEnd: string | null }> {
  return callBilling('cancelSubscription');
}

export function setDoriAddon(enabled: boolean): Promise<{ doriAddon: boolean }> {
  return callBilling('setDoriAddon', { enabled });
}

export function createCardUpdateCheckout(): Promise<{ checkoutUrl: string }> {
  return callBilling('createCardUpdateCheckout');
}

export function buyPersonalSession(): Promise<
  { charged: false; sessionsUsed: number } | { charged: true; checkoutUrl: string; amountShekels: number }
> {
  return callBilling('buyPersonalSession');
}

export function redeemPromoCode(code: string): Promise<{ status: 'promoted'; promoExpiresOn: string | null }> {
  return callBilling('redeemPromoCode', { code });
}

export function deleteMyAccount(): Promise<{ ok: true }> {
  return callBilling('deleteMyAccount');
}

export interface CardcomConsultantCheckoutInput {
  /** `group` is the manual participant link, not a button on the consultant page. */
  offerId: ConsultantOfferId;
  /** Greeting name in the meeting-confirmed mail. */
  name: string;
  /** Where to send the meeting-confirmed mail. */
  email: string;
  guestKey?: string;
}

export interface CardcomConsultantCheckoutResult {
  checkoutUrl: string;
  lowProfileId: string;
  amountShekels: number;
  offerId: ConsultantOfferId;
}

function getOrCreateConsultantGuestKey(): string {
  if (typeof window === 'undefined') return `g${Date.now()}`;
  const key = 'joystie_consultant_guest';
  try {
    const existing = window.localStorage.getItem(key);
    if (existing) return existing;
    const next = `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(key, next);
    return next;
  } catch {
    return `g${Date.now()}`;
  }
}

/** Cardcom hosted charge for a private session (₪260) or group workshop (₪100). */
export async function createCardcomConsultantCheckout(
  input: CardcomConsultantCheckoutInput
): Promise<CardcomConsultantCheckoutResult> {
  const functions = await getFunctionsInstance();
  const payload: CardcomConsultantCheckoutInput = {
    offerId: input.offerId,
    name: input.name.trim(),
    email: input.email.trim(),
    guestKey: input.guestKey || getOrCreateConsultantGuestKey(),
  };
  const fn = httpsCallable<
    CardcomConsultantCheckoutInput,
    CardcomConsultantCheckoutResult
  >(functions, 'createCardcomConsultantCheckout');
  logger.log('createCardcomConsultantCheckout', { offerId: payload.offerId });
  try {
    const { data } = await fn(payload);
    return data;
  } catch (err) {
    logger.error('createCardcomConsultantCheckout failed', err);
    throw new Error(billingCallableErrorMessage(err));
  }
}

export type ConsultantCheckoutStatus = 'paid' | 'pending' | 'failed' | 'unknown';

/** Status only. The callable never returns the payer name or email. */
export async function getConsultantCheckoutStatus(
  orderId: string
): Promise<ConsultantCheckoutStatus> {
  const functions = await getFunctionsInstance();
  const fn = httpsCallable<{ orderId: string }, { status: ConsultantCheckoutStatus }>(
    functions,
    'getConsultantCheckoutStatus'
  );
  try {
    const { data } = await fn({ orderId });
    return data.status;
  } catch (err) {
    logger.error('getConsultantCheckoutStatus failed', err);
    throw new Error(billingCallableErrorMessage(err));
  }
}
