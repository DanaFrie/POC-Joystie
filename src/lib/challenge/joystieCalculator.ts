import { roundMoney } from '@/lib/challenge/v03ChallengeMath';

/** Figma weekly example pattern (avg 2.5h) - scaled to the current average. */
const WEEK_PATTERN_HOURS = [2.5, 2, 1.5, 3.5, 3, 2.5, 2.5] as const;
const WEEK_PATTERN_AVG = 2.5;

export const JOYSTIE_CALCULATOR_DAY_LABELS = [
  'יום א׳',
  'יום ב׳',
  'יום ג׳',
  'יום ד׳',
  'יום ה׳',
  'יום ו׳',
  'שבת',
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

/** Same week the calculator table uses - setup copy must read this remaining. */
export function joystieCalculatorWeek(input: CalculatorSnapshot): {
  rows: CalculatorWeekRow[];
  finalRemaining: number;
} {
  const scale = input.averageHours > 0 ? input.averageHours / WEEK_PATTERN_AVG : 1;
  const dayHours = WEEK_PATTERN_HOURS.map((h) => roundMoney(h * scale, 1));

  let remaining = input.weeklyBudget;
  const rows = dayHours.map((hours, i) => {
    const excess = Math.max(0, roundMoney(hours - input.targetHours, 1));
    const burn = roundMoney(excess * input.hourlyRate, 0);
    remaining = Math.max(0, roundMoney(remaining - burn, 0));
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
