import { CHALLENGE_WEEK_DAY_COUNT, dayOverTargetBurn, roundMoney } from '@/lib/challenge/v03ChallengeMath';

/**
 * Sample week, Sunday through Saturday. The shape stays; the mean follows
 * the edited daily average. Each day then spends only its own hours.
 */
const EXAMPLE_DAY_HOURS = [2.5, 2, 1.5, 3.5, 3, 2.5, 2.5] as const;

const EXAMPLE_DAY_MEAN =
  EXAMPLE_DAY_HOURS.reduce((sum, hours) => sum + hours, 0) / EXAMPLE_DAY_HOURS.length;

function roundHalfHour(hours: number): number {
  return Math.round(hours * 2) / 2;
}

/** Scale the sample week so its mean is `averageHours`, in half-hour steps. */
function exampleDayHours(averageHours: number): number[] {
  const safeAvg = Number.isFinite(averageHours) ? Math.max(0, averageHours) : EXAMPLE_DAY_MEAN;
  const scale = EXAMPLE_DAY_MEAN > 0 ? safeAvg / EXAMPLE_DAY_MEAN : 1;
  const hours = EXAMPLE_DAY_HOURS.map((day) => roundHalfHour(day * scale));
  const target = roundHalfHour(safeAvg * hours.length);
  for (let guard = 0; guard < hours.length * 2; guard++) {
    const sum = hours.reduce((total, day) => total + day, 0);
    const drift = roundHalfHour(target - sum);
    if (Math.abs(drift) < 0.25) break;
    const step = drift > 0 ? 0.5 : -0.5;
    let index = 0;
    for (let i = 1; i < hours.length; i++) {
      if (step > 0 ? hours[i] > hours[index] : hours[i] < hours[index]) index = i;
    }
    const next = Math.max(0, roundHalfHour(hours[index] + step));
    if (next === hours[index]) break;
    hours[index] = next;
  }
  return hours;
}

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
  /** Mean of the example days — the daily screen time the footer shows. */
  dailyAverage: number;
} {
  let remaining = input.weeklyBudget;
  const dayHours = exampleDayHours(input.averageHours);
  const rows = dayHours.map((hours, i) => {
    const burn = roundMoney(dayOverTargetBurn(hours, input.targetHours, input.hourlyRate), 1);
    remaining = Math.max(0, roundMoney(remaining - burn, 1));
    return {
      day: JOYSTIE_CALCULATOR_DAY_LABELS[i],
      hours,
      burn,
      remaining,
    };
  });

  const dailyAverage =
    rows.length > 0
      ? rows.reduce((sum, row) => sum + row.hours, 0) / rows.length
      : input.averageHours;

  return {
    rows,
    finalRemaining: rows[rows.length - 1]?.remaining ?? input.weeklyBudget,
    dailyAverage,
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
