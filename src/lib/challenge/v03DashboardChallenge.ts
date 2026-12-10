import {
  isRedemptionOpen,
  redemptionOpenDateFromStart,
  roundMoney,
} from '@/lib/challenge/v03ChallengeMath';
import { V03_CHALLENGE_DEFAULT_DAILY_HOURS } from '@/constants/v03-challenge';
import type { Challenge, DashboardState } from '@/types/dashboard';
import type { FirestoreChallenge, WeeklyUpload } from '@/types/firestore';

export function deriveHourlyRate(
  challenge: Pick<Challenge, 'dailyBudget' | 'dailyScreenTimeGoal'> & { hourlyRate?: number }
): number {
  if (challenge.hourlyRate && challenge.hourlyRate > 0) return challenge.hourlyRate;
  const dailyBudget = challenge.dailyBudget ?? 0;
  const dailyGoal = challenge.dailyScreenTimeGoal ?? 0;
  if (dailyGoal > 0) {
    return roundMoney(dailyBudget / dailyGoal, 1);
  }
  return roundMoney(dailyBudget, 1);
}

export function deriveWeeklyBudget(challenge: Pick<Challenge, 'selectedBudget' | 'weeklyBudget'>): number {
  return challenge.selectedBudget || challenge.weeklyBudget || 0;
}

export function isChildDealSetupComplete(
  challenge?: Pick<Challenge, 'moneyGoals'> | null
): boolean {
  return Boolean(challenge?.moneyGoals && challenge.moneyGoals.length > 0);
}

export function isChallengeStarted(challenge: Challenge): boolean {
  if (!challenge.startDate) return false;
  const start = new Date(challenge.startDate);
  start.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today.getTime() >= start.getTime();
}

export function isV03DealLive(
  challengeEnabled: boolean,
  challenge: Challenge,
  _challengeNotStarted?: boolean
): boolean {
  if (!challengeEnabled) return false;
  if (!challenge.isActive) return false;
  if (!isChallengeStarted(challenge)) return false;
  return deriveWeeklyBudget(challenge) > 0;
}

export function isParentChallengeSet(
  challenge: Challenge,
  noChallengeExists: boolean
): boolean {
  return !noChallengeExists && challenge.isActive && deriveWeeklyBudget(challenge) > 0;
}

export function canOpenParentChallengeSetup(
  challengeEnabled: boolean,
  challenge: Challenge,
  noChallengeExists: boolean
): boolean {
  if (!challengeEnabled) return false;
  return noChallengeExists || !challenge.isActive;
}

export function canOpenChildChallengeSetup(
  challengeEnabled: boolean,
  challenge: Challenge,
  noChallengeExists: boolean,
  _challengeNotStarted?: boolean
): boolean {
  if (!challengeEnabled || noChallengeExists) return false;
  if (!challenge.isActive) return false;
  return !isChildDealSetupComplete(challenge);
}

export function canOpenChildRedemption(
  challengeEnabled: boolean,
  challenge: Challenge,
  weeklyUpload?: WeeklyUpload | null,
  now: Date = new Date()
): boolean {
  if (!isV03DealLive(challengeEnabled, challenge)) return false;
  if (!challenge.startDate) return false;
  if (!isRedemptionOpen(new Date(challenge.startDate), now)) return false;
  // Ops publish is the only thing that opens redeem. An ended week with no publish stays closed.
  if (weeklyUpload?.status !== 'pending') return false;
  return true;
}

export function getRedemptionCountdownTarget(startDateIso?: string): Date | null {
  if (!startDateIso) return null;
  return redemptionOpenDateFromStart(new Date(startDateIso));
}

/**
 * Saturday 20:00 that opens this deal's countdown.
 * Stored start is Sunday 00:00, so the clock opens the evening before.
 * A later start (not the first Saturday) opens on that later Saturday at 20:00.
 */
export function dealCountdownOpensAt(startDateIso?: string): Date | null {
  if (!startDateIso) return null;
  const start = new Date(startDateIso);
  if (Number.isNaN(start.getTime())) return null;
  const opens = new Date(start);
  opens.setHours(20, 0, 0, 0);
  const daysBackToSaturday = (opens.getDay() + 1) % 7;
  opens.setDate(opens.getDate() - daysBackToSaturday);
  return opens;
}

/**
 * Parent "ספירה לאחור" — remaining time during the deal.
 * Before Saturday 20:00 the card shows the waiting line instead of a clock.
 */
export function getActiveDealCountdownTarget(
  startDateIso?: string,
  now: Date = new Date()
): Date | null {
  const opens = dealCountdownOpensAt(startDateIso);
  if (!opens || now.getTime() < opens.getTime()) return null;
  return getRedemptionCountdownTarget(startDateIso);
}

export function estimatedDailyHoursFromDashboard(data: DashboardState): number {
  const baselineMinutes = data.child.baselineDailyMinutes;
  if (typeof baselineMinutes === 'number' && baselineMinutes > 0) {
    return roundMoney(baselineMinutes / 60, 1);
  }
  return V03_CHALLENGE_DEFAULT_DAILY_HOURS;
}

export function parentLabelFromGender(gender?: 'male' | 'female' | null): 'אמא' | 'אבא' {
  return gender === 'female' ? 'אמא' : 'אבא';
}

/** Child dashboard — disappointed-Dori / CTA wait copy before wallet unlock. */
export function parentWalletGateHeadline(gender?: 'male' | 'female' | null): string {
  if (gender === 'female') {
    return 'מחכים שאמא תפתח גישה לארנק';
  }
  return 'מחכים שאבא יפתח גישה לארנק';
}

export function firestoreHourlyRate(challenge: FirestoreChallenge): number {
  return deriveHourlyRate({
    dailyBudget: challenge.dailyBudget ?? 0,
    dailyScreenTimeGoal: challenge.dailyScreenTimeGoal ?? 0,
    hourlyRate: challenge.hourlyRate,
  });
}
