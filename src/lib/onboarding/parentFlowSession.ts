import { clearOAuthSessionFlags } from '@/lib/onboarding/oauthSession';

export const FLOW_STEP_STORAGE_KEY = 'onboardingParentFlowStep';
export const OAUTH_SIGNUP_WELCOME_KEY = 'onboardingOAuthSignupWelcome';
export const FRESH_PARENT_FLOW_START_KEY = 'onboardingParentFreshStart';
/** Set when user returns to landing — blocks stale parent-flow restore. */
export const LANDING_ACTIVE_KEY = 'onboardingLandingActive';
/** Parent waited 3 min on link/dragon screens — stay on copy-invite, don't auto-bounce back. */
export const INVITE_WAITING_TIMEOUT_KEY = 'onboardingInviteWaitingTimedOut';

export function markInviteWaitingTimedOut() {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem(INVITE_WAITING_TIMEOUT_KEY, '1');
}

export function clearInviteWaitingTimedOut() {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(INVITE_WAITING_TIMEOUT_KEY);
}

export function isInviteWaitingTimedOut(): boolean {
  if (typeof window === 'undefined') return false;
  return sessionStorage.getItem(INVITE_WAITING_TIMEOUT_KEY) === '1';
}

/** Funnel steps that must survive an `/onboarding` remount (auth gate, HMR). */
const IN_PROGRESS_FUNNEL_STEPS = new Set([
  'role',
  'phoneCount',
  'details',
  'childSetup',
  'welcomeSplash',
  'screenCut',
  'screenTime',
  'calculating',
  'revealIntro',
  'badNews',
  'goodNews',
  'realData',
  'signupForm',
  'signupWelcome',
  'pickChild',
  'childInviteIntro',
  'childInviteShare',
  'childInviteWaiting',
  'parentPostGame',
  'onboardingComplete',
  'subscription',
]);

export function isInProgressOnboardingFunnelStep(step: string | null | undefined): boolean {
  return Boolean(step && IN_PROGRESS_FUNNEL_STEPS.has(step));
}

/** Fresh start from onboarding step 1 — land on parent role. */
export function resetOnboardingParentFlowStart() {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(FLOW_STEP_STORAGE_KEY);
  sessionStorage.removeItem(OAUTH_SIGNUP_WELCOME_KEY);
  clearOAuthSessionFlags();
  sessionStorage.removeItem(LANDING_ACTIVE_KEY);
  sessionStorage.setItem(FRESH_PARENT_FLOW_START_KEY, '1');
  sessionStorage.setItem(FLOW_STEP_STORAGE_KEY, 'role');
}

/** Login page "להרשמה" — open parent funnel on `/onboarding`, not the landing hero. */
export function beginOnboardingSignupFromLogin() {
  resetOnboardingParentFlowStart();
}

/** Clear parent funnel session — return to landing on `/onboarding`. */
export function clearParentFlowSession() {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(FLOW_STEP_STORAGE_KEY);
  sessionStorage.removeItem(FRESH_PARENT_FLOW_START_KEY);
  sessionStorage.setItem(LANDING_ACTIVE_KEY, '1');
}

/** Landing CTA — always open parent role step once. */
export function consumeFreshParentFlowStart(): boolean {
  if (typeof window === 'undefined') return false;
  if (sessionStorage.getItem(FRESH_PARENT_FLOW_START_KEY) !== '1') return false;
  sessionStorage.removeItem(FRESH_PARENT_FLOW_START_KEY);
  return true;
}

export function markOAuthSignupWelcomePending() {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem(OAUTH_SIGNUP_WELCOME_KEY, '1');
}

export function clearOAuthSignupWelcomePending() {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(OAUTH_SIGNUP_WELCOME_KEY);
}

export function shouldShowOAuthSignupWelcome(): boolean {
  if (typeof window === 'undefined') return false;
  return sessionStorage.getItem(OAUTH_SIGNUP_WELCOME_KEY) === '1';
}

/** Parent funnel started — show role+ steps instead of landing on `/onboarding`. */
export function hasParentFlowStarted(): boolean {
  if (typeof window === 'undefined') return false;
  if (sessionStorage.getItem(LANDING_ACTIVE_KEY) === '1') return false;
  return Boolean(sessionStorage.getItem(FLOW_STEP_STORAGE_KEY));
}
