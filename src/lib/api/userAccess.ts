import { httpsCallable } from 'firebase/functions';
import { getFunctionsInstance } from '@/lib/firebase';
import type { FirestoreUser } from '@/types/firestore';

export type SignupAccountStatus = 'new' | 'incomplete' | 'complete' | 'legacy';

export type EmailTwinProfile = {
  found: boolean;
  id?: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  gender?: 'male' | 'female';
  kidsAges?: FirestoreUser['kidsAges'];
  termsAccepted?: boolean;
  onboarding?: boolean;
  primaryChildId?: string;
  signupDate?: string;
};

export type ChildLinkParent = {
  parentId: string;
  childId: string | null;
  challengeUnlocked: boolean;
  subscriptionStatus: string;
  gender: '' | 'male' | 'female';
  primaryChildId: string;
  firstName: string;
  lastName: string;
};

async function call<T>(name: string, payload?: Record<string, unknown>): Promise<T> {
  const functions = await getFunctionsInstance();
  const fn = httpsCallable<Record<string, unknown> | undefined, T>(functions, name);
  const { data } = await fn(payload);
  return data;
}

export function fetchSignupAccountStatus(email: string): Promise<{ status: SignupAccountStatus }> {
  return call('signupAccountStatus', { email });
}

export function fetchEmailTwinProfile(): Promise<EmailTwinProfile> {
  return call('emailTwinProfile');
}

export function fetchChildLinkParent(token: string): Promise<ChildLinkParent> {
  return call('childLinkParent', { token });
}
