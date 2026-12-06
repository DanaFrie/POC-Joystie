import { CHALLENGE_WEEK_DAY_COUNT, dayOverTargetBurn, roundMoney } from '@/lib/challenge/v03ChallengeMath';

/**
 * One example week, Sunday through Saturday. Each day keeps its own hours.
 * The average does not scale these days.
 */
const EXAMPLE_DAY_HOURS = [2.5, 2, 1.5, 3.5, 3, 2.5, 2.5] as const;

export const JOYSTIE_CALCULATOR_DAY_LABELS = [
  'יום א׳',
  'יום ב׳',
  'יום ג׳',
  'יום ד׳',
  'יום ה׳',
  'יום ו׳',
  'יום ש׳',
] as const;

export type CalculatorSnapshot = {
  targetHours: number;
  weeklyBudget: number;
  hourlyRate: number;
  averageHours: number;
};

export type CalculatorWeekRow = {
  day: (typeof JOYSTIE_CALCULATOR_DAY_LABELS)[number];
  hours: number;
  burn: number;
  remaining: number;
};

/** Same week the calculator table uses. Each row spends only its own hours over the target. */
export function joystieCalculatorWeek(input: CalculatorSnapshot): {
  rows: CalculatorWeekRow[];
  finalRemaining: number;
} {
  let remaining = input.weeklyBudget;
  const rows = EXAMPLE_DAY_HOURS.map((hours, i) => {
    const burn = roundMoney(dayOverTargetBurn(hours, input.targetHours, input.hourlyRate), 1);
    remaining = Math.max(0, roundMoney(remaining - burn, 1));
    return {
      day: JOYSTIE_CALCULATOR_DAY_LABELS[i],
      hours,
      burn,
      remaining,
    };
  });

  return {
    rows,
    finalRemaining: rows[rows.length - 1]?.remaining ?? input.weeklyBudget,
  };
}

/** "If every day is the same" — seven separate days, not one charge on the week's total. */
export function remainingIfEachDayIs(input: {
  targetHours: number;
  weeklyBudget: number;
  hourlyRate: number;
  eachDayHours: number;
}): number {
  const burn = dayOverTargetBurn(input.eachDayHours, input.targetHours, input.hourlyRate) * CHALLENGE_WEEK_DAY_COUNT;
  return Math.max(0, roundMoney(input.weeklyBudget - burn, 1));
}
