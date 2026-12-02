/** Monthly prices and Jerusalem billing dates. CardCom does not own the schedule. */

const JERUSALEM = 'Asia/Jerusalem';

export const WHATSAPP_MONTHLY_SHEKELS = 45;
export const PERSONAL_MONTHLY_SHEKELS = 270;
export const APP_MONTHLY_SHEKELS = 20;
export const DORI_ADDON_SHEKELS = 40;
export const SESSION_SHEKELS = 260;
export const COACHING_MONTHS = 3;
export const FIRST_YEAR_MONTHS = 12;

export type PaidPlan = 'whatsapp' | 'personal';

export type Ymd = { year: number; month: number; day: number };

const RETRY_OFFSET_DAYS = [1, 3, 7] as const;

export function isPaidPlan(raw: unknown): raw is PaidPlan {
  return raw === 'whatsapp' || raw === 'personal';
}

export function packageAmount(plan: PaidPlan): number {
  return plan === 'personal' ? PERSONAL_MONTHLY_SHEKELS : WHATSAPP_MONTHLY_SHEKELS;
}

/** Null means month 13 or later: stop charging. */
export function amountForMonth(
  plan: PaidPlan,
  monthIndex: number,
  doriAddon: boolean
): number | null {
  if (monthIndex >= FIRST_YEAR_MONTHS) return null;
  if (monthIndex < COACHING_MONTHS) return packageAmount(plan);
  return APP_MONTHLY_SHEKELS + (doriAddon ? DORI_ADDON_SHEKELS : 0);
}

export function productNameForAmount(plan: PaidPlan, monthIndex: number, amount: number): string {
  if (monthIndex < COACHING_MONTHS) {
    return plan === 'personal' ? 'Joystie ליווי אישי' : 'Joystie ליווי בוואטסאפ';
  }
  if (amount > APP_MONTHLY_SHEKELS) return 'Joystie אפליקציה וליווי דורי';
  return 'Joystie אפליקציה';
}

export function sessionsIncluded(plan: PaidPlan, monthIndex: number): number {
  return plan === 'personal' && monthIndex < COACHING_MONTHS ? 1 : 0;
}

function jerusalemParts(date: Date): Ymd & { hour: number; minute: number; second: number } {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: JERUSALEM,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = fmt.formatToParts(date);
  const pick = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return {
    year: pick('year'),
    month: pick('month'),
    day: pick('day'),
    hour: pick('hour'),
    minute: pick('minute'),
    second: pick('second'),
  };
}

export function jerusalemYmd(date: Date): Ymd {
  const parts = jerusalemParts(date);
  return { year: parts.year, month: parts.month, day: parts.day };
}

export function jerusalemDayString(date: Date): string {
  const ymd = jerusalemYmd(date);
  const month = String(ymd.month).padStart(2, '0');
  const day = String(ymd.day).padStart(2, '0');
  return `${ymd.year}-${month}-${day}`;
}

export function addCalendarMonths(ymd: Ymd, months: number): Ymd {
  const index = ymd.year * 12 + (ymd.month - 1) + months;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { year, month, day: Math.min(ymd.day, lastDay) };
}

/** 08:00 Asia/Jerusalem on the given calendar day, as a UTC instant. */
export function jerusalemMorningUtc(ymd: Ymd): Date {
  let utc = Date.UTC(ymd.year, ymd.month - 1, ymd.day, 8, 0, 0);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const got = jerusalemParts(new Date(utc));
    const gotUtc = Date.UTC(got.year, got.month - 1, got.day, got.hour, got.minute, got.second);
    const want = Date.UTC(ymd.year, ymd.month - 1, ymd.day, 8, 0, 0);
    const delta = want - gotUtc;
    if (delta === 0) break;
    utc += delta;
  }
  return new Date(utc);
}

export function addOneBillingMonth(from: Date): string {
  return jerusalemMorningUtc(addCalendarMonths(jerusalemYmd(from), 1)).toISOString();
}

/** 0 on the first paid month. 12 means the first year is over. */
export function billingMonthIndex(startedAtIso: string, at: Date): number {
  const start = jerusalemYmd(new Date(startedAtIso));
  const now = jerusalemYmd(at);
  let months = (now.year - start.year) * 12 + (now.month - start.month);
  if (now.day < start.day) months -= 1;
  return Math.max(0, months);
}

/** After a failed charge, attempts is 1, 2, or 3. Attempt 4 means the day-7 retry failed. */
export function retryAtIso(anchorIso: string, failedAttempts: number): string | null {
  const offset = RETRY_OFFSET_DAYS[failedAttempts - 1];
  if (offset === undefined) return null;
  return new Date(new Date(anchorIso).getTime() + offset * 24 * 60 * 60 * 1000).toISOString();
}

export function cardExpirationMMYY(month?: number, year?: number): string | null {
  if (!month || !year || month < 1 || month > 12) return null;
  const mm = String(month).padStart(2, '0');
  const yy = String(year).slice(-2).padStart(2, '0');
  if (!/^\d{2}$/.test(yy)) return null;
  return `${mm}${yy}`;
}
