/**
 * v0.3 challenge economy — loss aversion on a virtual card.
 * Parent loads weekly budget B; each screen-time hour burns rate R from the card.
 * Screen time is read and spent on all seven days, Sunday through Saturday.
 * Saturday is still the day the ceremony opens.
 */

/** Days before the ceremony. Redeem opens on start + 6, which is Saturday. */
export const V03_CHALLENGE_DAYS = 6;

/** Sunday through Saturday. Every read and every spend uses these seven days. */
export const CHALLENGE_WEEK_DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'] as const;
export type ChallengeWeekDay = (typeof CHALLENGE_WEEK_DAYS)[number];
export const CHALLENGE_WEEK_DAY_COUNT = CHALLENGE_WEEK_DAYS.length;

export type V03ChallengeSetupValues = {
  /** Weekly budget loaded onto the virtual child card (₪). */
  weeklyBudget: number;
  /** ₪ burned per hour of screen time. */
  hourlyRate: number;
  /** Estimated daily screen hours from onboarding (or last-challenge average). */
  estimatedDailyHours: number;
};

/**
 * Deal week starts on Sunday.
 * After Saturday 20:00 the start is the Sunday after the coming one.
 */
export function nextDealStartSunday(now: Date = new Date()): Date {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const day = start.getDay();
  let add = (7 - day) % 7;
  if (day === 6 && now.getHours() >= 20) add = 8;
  start.setDate(start.getDate() + add);
  return start;
}

/** Saturdays on which redeem has opened since the deal's start Sunday. */
export function redeemSaturdaysSinceStart(startDate: Date, now: Date = new Date()): number {
  const firstSaturday = new Date(startDate);
  firstSaturday.setHours(0, 0, 0, 0);
  const toSaturday = (6 - firstSaturday.getDay() + 7) % 7;
  firstSaturday.setDate(firstSaturday.getDate() + toSaturday);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  if (today.getTime() < firstSaturday.getTime()) return 0;
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  return Math.floor((today.getTime() - firstSaturday.getTime()) / weekMs) + 1;
}

/** Challenge starts the calendar day after setup. */
export function challengeStartDateFromSetup(setupDate: Date = new Date()): Date {
  const start = new Date(setupDate);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() + 1);
  return start;
}

/** First redemption-eligible calendar day (day 7 from start = start + 6). */
export function redemptionOpenDateFromStart(startDate: Date): Date {
  const open = new Date(startDate);
  open.setHours(0, 0, 0, 0);
  open.setDate(open.getDate() + V03_CHALLENGE_DAYS);
  return open;
}

export function isRedemptionOpen(startDate: Date, now: Date = new Date()): boolean {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return today.getTime() >= redemptionOpenDateFromStart(startDate).getTime();
}

/** Hours that fit on the card at the current rate. */
export function weeklyHourAllowance(weeklyBudget: number, hourlyRate: number): number {
  if (hourlyRate <= 0) return 0;
  return weeklyBudget / hourlyRate;
}

/** ₪ burned for total screen hours over the challenge window. */
export function moneyBurned(totalScreenHours: number, hourlyRate: number): number {
  return Math.max(0, totalScreenHours * hourlyRate);
}

/** One day's hours, rounded the same way the ceremony rounds a day. */
export function dayScreenHours(minutes: number): number {
  return roundMoney(Math.max(0, minutes) / 60, 1);
}

/** Shekels this day spends: only the hours over that day's target, at the deal rate. */
export function dayOverTargetBurn(hours: number, targetHours: number, hourlyRate: number): number {
  const excess = Math.max(0, roundMoney(hours - targetHours, 1));
  return excess * hourlyRate;
}

/** Pocket left after each measured day spends on its own. */
export function remainingAfterDayMinutes(
  weeklyBudget: number,
  hourlyRate: number,
  targetHours: number,
  dayMinutes: Array<number | null | undefined>
): number {
  const burn = dayMinutes.reduce<number>((sum, minutes) => {
    if (minutes == null || !Number.isFinite(minutes)) return sum;
    return sum + dayOverTargetBurn(dayScreenHours(minutes), targetHours, hourlyRate);
  }, 0);
  return Math.max(0, roundMoney(weeklyBudget - burn, 1));
}

/** Remaining on virtual card after deload. */
export function remainingOnCard(
  weeklyBudget: number,
  totalScreenHours: number,
  hourlyRate: number
): number {
  return Math.max(0, weeklyBudget - moneyBurned(totalScreenHours, hourlyRate));
}

/**
 * Projected remaining if the child keeps the estimated daily average for all 7 days.
 * This is the "how much could they save" note in parent setup.
 */
export function projectedRemainingAtEstimatedUsage(values: V03ChallengeSetupValues): number {
  const totalHours = values.estimatedDailyHours * CHALLENGE_WEEK_DAY_COUNT;
  return remainingOnCard(values.weeklyBudget, totalHours, values.hourlyRate);
}

export function roundMoney(amount: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round(amount * factor) / factor;
}

export function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
