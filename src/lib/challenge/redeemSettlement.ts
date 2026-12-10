import {
  CHALLENGE_WEEK_DAYS,
  formatIsoDate,
  redeemSaturdaysSinceStart,
  remainingAfterDayMinutes,
  remainingOnCard,
  roundMoney,
} from '@/lib/challenge/v03ChallengeMath';

export type WeekUploadFigures = {
  pocketMoney?: number | null;
  screenTimeMinutes?: number | null;
  minutesPerDay?: Record<string, number> | null;
};

/** Pocket shown on a real redeem: the amount ops saved, else the day remainder, else 0. */
export function weekPocketShekels(
  budget: number,
  hourlyRate: number,
  targetHours: number,
  upload: WeekUploadFigures | null | undefined
): number {
  const explicit = upload?.pocketMoney;
  if (typeof explicit === 'number' && Number.isFinite(explicit)) {
    return roundMoney(Math.max(0, explicit), 1);
  }
  const perDay = upload?.minutesPerDay;
  if (perDay && CHALLENGE_WEEK_DAYS.some((day) => typeof perDay[day] === 'number')) {
    return remainingAfterDayMinutes(
      budget,
      hourlyRate,
      targetHours,
      CHALLENGE_WEEK_DAYS.map((day) => perDay[day])
    );
  }
  const measuredMinutes = upload?.screenTimeMinutes;
  if (typeof measuredMinutes === 'number' && Number.isFinite(measuredMinutes) && measuredMinutes > 0) {
    return remainingOnCard(budget, roundMoney(measuredMinutes / 60, 1), hourlyRate);
  }
  return 0;
}

/** Hours on a real redeem: the week's screen minutes ops entered, in hours. */
export function weekSavedHours(upload: WeekUploadFigures | null | undefined): number {
  const minutes = upload?.screenTimeMinutes;
  if (typeof minutes === 'number' && Number.isFinite(minutes)) {
    return roundMoney(Math.max(0, minutes) / 60, 1);
  }
  const perDay = upload?.minutesPerDay;
  if (!perDay) return 0;
  const sum = Object.values(perDay).reduce((total, value) => total + (typeof value === 'number' ? value : 0), 0);
  return roundMoney(sum / 60, 1);
}

export type RedeemSettlementInput = {
  startDate: Date;
  weekSunday?: string | null;
  budget: number;
  hourlyRate: number;
  targetHours: number;
  minutesPerDay?: Record<string, number> | null;
  screenTimeMinutes?: number | null;
  pocketMoney?: number | null;
  doneSundays: string[];
  now: Date;
};

export type RedeemSettlementPlan = {
  amount: number;
  measuredHours: number;
  sundays: string[];
  added: number;
};

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

/**
 * Which Sundays a parent approval pays, and how much.
 * A named Sunday pays once. An older upload with no Sunday still uses the two-week loop.
 */
export function planRedeemSettlement(input: RedeemSettlementInput): RedeemSettlementPlan {
  const pinnedSunday = input.weekSunday?.slice(0, 10) || null;
  const weeksToSettle = pinnedSunday
    ? 1
    : redeemSaturdaysSinceStart(input.startDate, input.now) >= 2
      ? 2
      : 1;
  const done = new Set(input.doneSundays);
  const measuredMinutes = input.screenTimeMinutes ?? 0;
  const measuredHours = roundMoney(measuredMinutes / 60, 1);
  const perDay = input.minutesPerDay;
  const amount =
    input.pocketMoney != null
      ? input.pocketMoney
      : perDay && CHALLENGE_WEEK_DAYS.some((day) => typeof perDay[day] === 'number')
        ? remainingAfterDayMinutes(
            input.budget,
            input.hourlyRate,
            input.targetHours,
            CHALLENGE_WEEK_DAYS.map((day) => perDay[day])
          )
        : remainingOnCard(input.budget, measuredHours, input.hourlyRate);
  const sundays: string[] = [];
  // TODO: Review before the next dealing fix. This walk stops at 8 Sundays
  // from startDate. Ops can publish a later week, but parent approval then
  // finds no matching Sunday and refuses to close it. An ongoing deal breaks at week 9.
  for (let i = 0; sundays.length < weeksToSettle && i < 8; i += 1) {
    const sunday = addDays(input.startDate, i * 7);
    const id = formatIsoDate(sunday);
    if (sunday.getTime() > input.now.getTime()) break;
    if (pinnedSunday && id !== pinnedSunday) continue;
    if (done.has(id)) continue;
    sundays.push(id);
  }
  return {
    amount,
    measuredHours,
    sundays,
    added: amount * sundays.length,
  };
}

/** Cash choice adds the pocket to cash. Savings choice adds it to earns. */
export function applyRedeemBalance(
  choice: 'cash' | 'earn',
  cash: number,
  earns: number,
  added: number
): { cashBalance: number; earnsBalance: number } {
  if (choice === 'cash') {
    return { cashBalance: roundMoney(cash + added), earnsBalance: earns };
  }
  return { cashBalance: cash, earnsBalance: roundMoney(earns + added) };
}
