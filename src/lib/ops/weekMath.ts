import { V03_CHALLENGE_DEFAULT_DAILY_HOURS } from '@/constants/v03-challenge';
import {
  CHALLENGE_WEEK_DAYS,
  formatIsoDate,
  remainingAfterDayMinutes,
  remainingOnCard,
  roundMoney,
  type ChallengeWeekDay,
} from '@/lib/challenge/v03ChallengeMath';
import type {
  FamilyOps,
  FamilyOpsFollowUp,
  FamilyOpsStage,
  FirestoreChallenge,
  WeeklyUpload,
} from '@/types/firestore';

/** Sunday through Saturday. Screen time is read on all seven days. */
export const MEASURED_DAYS = CHALLENGE_WEEK_DAYS;
export type MeasuredDay = ChallengeWeekDay;

export const DAY_LABELS: Record<MeasuredDay, string> = {
  ראשון: 'יום ראשון',
  שני: 'יום שני',
  שלישי: 'יום שלישי',
  רביעי: 'יום רביעי',
  חמישי: 'יום חמישי',
  שישי: 'יום שישי',
  שבת: 'יום שבת',
};

export const STAGE_LABELS: Record<FamilyOpsStage, string> = {
  waiting_group: 'מחכה לקבוצה',
  waiting_child: 'מחכה לילד',
  deal_active: 'דיל פעיל',
  paused: 'מושהה',
  ended: 'הסתיים',
};

export const FOLLOW_UP_LABELS: Record<FamilyOpsFollowUp, string> = {
  redeem_open: 'המימוש עדיין פתוח',
  needs_look: 'צריך מבט',
  at_risk: 'בסיכון',
  child_only: 'רק הילד עונה',
  parent_only: 'רק ההורה עונה',
  technical: 'בעיה טכנית',
};

export const SCREEN_LABELS = {
  missing: 'חסר',
  entered: 'הוזן',
  approved: 'אושר',
  needs_screenshot: 'צריך צילום נוסף',
  before_deal: 'הדיל עוד לא התחיל',
} as const;

export type ScreenTimeState = 'missing' | 'entered' | 'approved' | 'needs_screenshot';

export type DealTerms = {
  selectedBudget: number;
  hourlyRate?: number;
  targetDailyHours?: number;
  baselineDailyHours?: number;
  goalText?: string;
  goalAmount?: number | null;
  moneyGoals?: string[];
  effectiveFrom?: string;
  status?: FirestoreChallenge['status'];
  startDate?: string;
};

export type OpsWeekView = {
  sunday: string;
  saturday: string;
  rangeLabel: string;
  ceremonyOpen: boolean;
  done: boolean;
  screen: ScreenTimeState;
  published: boolean;
  held: boolean;
  legacyPlacement: boolean;
  minutesPerDay: Partial<Record<MeasuredDay, number>> | null;
  totalMinutes: number | null;
  pocketMoney: number | null;
  source: WeeklyUpload['source'] | null;
  canEdit: boolean;
  canPublish: boolean;
};

export type OpsFamilyView = {
  challengeId: string;
  parentId: string;
  childId: string;
  parentName: string;
  parentEmail: string;
  childName: string;
  device?: 'ios' | 'android';
  deviceLabel: string;
  deviceHint: string;
  terms: DealTerms;
  scheduled: (DealTerms & { id: string }) | null;
  goalText: string;
  /** Hours printed on the deal badge. Same fallback the parent dashboard uses. */
  badgeTargetHours: number;
  badgeStoragePath?: string;
  familyOps: FamilyOps;
  revision: string;
  currentSunday: string;
  currentSundayLabel: string;
  currentScreen: ScreenTimeState | 'before_deal';
  ceremonyOpen: boolean;
  openWeekCount: number;
  weeks: OpsWeekView[];
};

type WeekDoc = { id?: string; sunday?: string; status?: string };

function startOfDay(date: Date): Date {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

export function startOfSunday(date: Date): Date {
  const next = startOfDay(date);
  next.setDate(next.getDate() - next.getDay());
  return next;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function parseIsoDate(iso: string): Date {
  const [year, month, day] = iso.slice(0, 10).split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

export function formatHebrewDate(iso: string): string {
  const date = parseIsoDate(iso);
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}.${mm}.${date.getFullYear()}`;
}

/** Local Sunday the deal counts from. Prefers `effectiveFrom` over a UTC `startDate`. */
export function dealAnchorSunday(challenge: {
  startDate?: string;
  effectiveFrom?: string;
}): Date | null {
  if (challenge.effectiveFrom && /^\d{4}-\d{2}-\d{2}/.test(challenge.effectiveFrom)) {
    return parseIsoDate(challenge.effectiveFrom);
  }
  if (!challenge.startDate) return null;
  const parsed = new Date(challenge.startDate);
  if (Number.isNaN(parsed.getTime())) return null;
  return startOfSunday(parsed);
}

export function measuredSundays(
  challenge: { startDate?: string; effectiveFrom?: string },
  now: Date
): string[] {
  const current = startOfSunday(now);
  const anchor = dealAnchorSunday(challenge);
  if (!anchor) return [formatIsoDate(current)];
  if (anchor.getTime() > current.getTime()) return [formatIsoDate(anchor)];
  const out: string[] = [];
  for (let cursor = new Date(anchor); cursor.getTime() <= current.getTime(); cursor = addDays(cursor, 7)) {
    out.push(formatIsoDate(cursor));
  }
  return out.length > 0 ? out : [formatIsoDate(current)];
}

export function ceremonyIsOpen(sundayIso: string, done: boolean, now: Date): boolean {
  if (done) return false;
  const saturday = addDays(parseIsoDate(sundayIso), 6);
  return startOfDay(now).getTime() >= saturday.getTime();
}

export function pocketMoneyFromMinutes(budget: number, minutes: number, hourlyRate: number): number {
  const measuredHours = roundMoney(Math.max(0, minutes) / 60, 1);
  return remainingOnCard(budget, measuredHours, hourlyRate);
}

/** Pocket money from each measured day's own minutes. Missing days are not treated as zero spend of an average. */
export function pocketMoneyFromDays(
  budget: number,
  hourlyRate: number,
  targetHours: number,
  minutesByDay: Partial<Record<MeasuredDay, number>>
): number {
  return remainingAfterDayMinutes(
    budget,
    hourlyRate,
    targetHours,
    MEASURED_DAYS.map((day) => minutesByDay[day])
  );
}

/** Minutes whose ceremony remainder is as close as possible to the shekel figure. */
export function minutesForPocketMoney(
  budget: number,
  hourlyRate: number,
  pocket: number
): number | null {
  if (!(hourlyRate > 0)) return null;
  const target = Math.max(0, Math.min(budget, pocket));
  const guess = Math.max(0, Math.round(((budget - target) / hourlyRate) * 60));
  let best = guess;
  let bestDiff = Infinity;
  for (let minutes = Math.max(0, guess - 90); minutes <= guess + 90; minutes += 1) {
    const diff = Math.abs(pocketMoneyFromMinutes(budget, minutes, hourlyRate) - target);
    if (diff < bestDiff - 1e-9 || (Math.abs(diff - bestDiff) < 1e-9 && minutes < best)) {
      bestDiff = diff;
      best = minutes;
    }
  }
  return best;
}

export function formatShekels(amount: number): string {
  const rounded = roundMoney(amount, 1);
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  return `₪${text}`;
}

export function deviceLabel(device?: string | null): string {
  if (device === 'ios') return 'אייפון';
  if (device === 'android') return 'אנדרואיד';
  return 'לא ידוע';
}

export function deviceHint(device?: string | null): string {
  if (device === 'ios') {
    return 'צילום המסך של אייפון הוא שבוע קלנדרי. אחרי יום ראשון צריך לבחור בשבוע שעבר.';
  }
  if (device === 'android') {
    return 'צילום המסך של אנדרואיד הוא 7 הימים האחרונים, לא שבוע קלנדרי. רק ההורה יכול לפתוח את הסיכום השבועי.';
  }
  return 'סוג המכשיר לא שמור על הילד. לפני הזנת הדקות צריך לדעת אם זה אייפון או אנדרואיד, כי השבוע בצילום לא זהה.';
}

const OCR_DAY_ALIASES: Record<string, MeasuredDay> = {
  ראשון: 'ראשון',
  'יום ראשון': 'ראשון',
  sun: 'ראשון',
  sunday: 'ראשון',
  שני: 'שני',
  'יום שני': 'שני',
  mon: 'שני',
  monday: 'שני',
  שלישי: 'שלישי',
  'יום שלישי': 'שלישי',
  tue: 'שלישי',
  tuesday: 'שלישי',
  רביעי: 'רביעי',
  'יום רביעי': 'רביעי',
  wed: 'רביעי',
  wednesday: 'רביעי',
  חמישי: 'חמישי',
  'יום חמישי': 'חמישי',
  thu: 'חמישי',
  thursday: 'חמישי',
  שישי: 'שישי',
  'יום שישי': 'שישי',
  fri: 'שישי',
  friday: 'שישי',
  שבת: 'שבת',
  'יום שבת': 'שבת',
  sat: 'שבת',
  saturday: 'שבת',
};

/** Sunday-Saturday minutes from a weekly screenshot read. */
export function measuredMinutesFromOcr(
  minutesPerDay: Record<string, number> | undefined
): Partial<Record<MeasuredDay, number>> {
  const out: Partial<Record<MeasuredDay, number>> = {};
  if (!minutesPerDay) return out;
  for (const [raw, minutes] of Object.entries(minutesPerDay)) {
    const day = OCR_DAY_ALIASES[raw.trim().toLowerCase()] ?? OCR_DAY_ALIASES[raw.trim()];
    if (!day || !Number.isFinite(minutes) || minutes < 0) continue;
    out[day] = Math.round(minutes);
  }
  return out;
}

export function collectDayMinutes(
  values: Record<MeasuredDay, string>
): { ok: true; minutesPerDay: Record<string, number>; total: number } | { ok: false; message: string } {
  const minutesPerDay: Record<string, number> = {};
  for (const day of MEASURED_DAYS) {
    const raw = values[day].trim();
    if (raw === '') {
      return {
        ok: false,
        message: 'חסרות דקות ליום אחד או יותר. אם הצילום לא מכסה את שבעת הימים, סמנו שצריך צילום מסך נוסף.',
      };
    }
    if (!/^\d+$/.test(raw)) {
      return { ok: false, message: 'דקות צריכות להיות מספר שלם שאינו שלילי.' };
    }
    minutesPerDay[day] = Number(raw);
  }
  const total = MEASURED_DAYS.reduce((sum, day) => sum + minutesPerDay[day], 0);
  return { ok: true, minutesPerDay, total };
}

export function collectTotalMinutes(
  raw: string
): { ok: true; total: number } | { ok: false; message: string } {
  const text = raw.trim();
  if (text === '') {
    return {
      ok: false,
      message: 'חסר סה״כ דקות. אם הצילום לא ברור, סמנו שצריך צילום מסך נוסף.',
    };
  }
  if (!/^\d+$/.test(text)) {
    return { ok: false, message: 'דקות צריכות להיות מספר שלם שאינו שלילי.' };
  }
  return { ok: true, total: Number(text) };
}

export function collectPocket(
  raw: string,
  budget: number
): { ok: true; value: number } | { ok: false; message: string } {
  const text = raw.trim().replace(',', '.');
  if (text === '') return { ok: false, message: 'חסר סכום דמי כיס.' };
  if (!/^\d+(\.\d+)?$/.test(text)) {
    return { ok: false, message: 'דמי כיס צריכים להיות מספר שאינו שלילי.' };
  }
  const value = Number(text);
  if (value > budget + 0.001) {
    return { ok: false, message: 'דמי הכיס לא יכולים להיות גבוהים מהתקציב השבועי.' };
  }
  return { ok: true, value };
}

export function collectTermNumber(raw: string, label: string): { ok: true; value: number } | { ok: false; message: string } {
  const text = raw.trim().replace(',', '.');
  if (text === '') return { ok: false, message: `חסר ${label}.` };
  if (!/^\d+(\.\d+)?$/.test(text)) {
    return { ok: false, message: `${label} צריך להיות מספר שאינו שלילי.` };
  }
  return { ok: true, value: Number(text) };
}

function doneSundaySet(weeks: WeekDoc[]): Set<string> {
  const done = new Set<string>();
  for (const week of weeks) {
    if (week.status !== 'done') continue;
    if (week.sunday) done.add(week.sunday.slice(0, 10));
    if (week.id) done.add(week.id.slice(0, 10));
  }
  return done;
}

function hasAcceptedNumbers(upload?: WeeklyUpload): boolean {
  if (!upload || upload.status === 'rejected') return false;
  if (upload.processedData?.screenTimeMinutes != null) return true;
  return Boolean(upload.processedData?.minutesPerDay && Object.keys(upload.processedData.minutesPerDay).length > 0);
}

export function publishedSundayOf(challenge: FirestoreChallenge, now: Date): string | null {
  const upload = challenge.weeklyUpload;
  if (!upload) return null;
  const usable = hasAcceptedNumbers(upload) || upload.status === 'approved' || Boolean(upload.weekSunday);
  if (!usable) return null;
  if (upload.weekSunday) return upload.weekSunday.slice(0, 10);
  const sundays = measuredSundays(challenge, now);
  return sundays[sundays.length - 1] ?? null;
}

function dayMap(upload?: WeeklyUpload): Partial<Record<MeasuredDay, number>> | null {
  const source = upload?.processedData?.minutesPerDay;
  if (!source) return null;
  const out: Partial<Record<MeasuredDay, number>> = {};
  let found = false;
  for (const day of MEASURED_DAYS) {
    const value = source[day];
    if (typeof value === 'number' && Number.isFinite(value)) {
      out[day] = value;
      found = true;
    }
  }
  return found ? out : null;
}

/** Hours on the deal badge: saved target, then the older goal field, then the child's baseline. */
export function badgeDailyHours(
  challenge: Pick<FirestoreChallenge, 'targetDailyHours' | 'dailyScreenTimeGoal'>,
  baselineDailyMinutes?: number
): number {
  if (challenge.targetDailyHours != null) return challenge.targetDailyHours;
  if (challenge.dailyScreenTimeGoal != null) return challenge.dailyScreenTimeGoal;
  if (typeof baselineDailyMinutes === 'number' && baselineDailyMinutes > 0) {
    return roundMoney(baselineDailyMinutes / 60, 1);
  }
  return V03_CHALLENGE_DEFAULT_DAILY_HOURS;
}

function screenOf(done: boolean, upload: WeeklyUpload | undefined, needsScreenshot: boolean): ScreenTimeState {
  if (done || upload?.status === 'approved') return 'approved';
  if (upload?.status === 'pending' && hasAcceptedNumbers(upload)) return 'entered';
  if (needsScreenshot) return 'needs_screenshot';
  return 'missing';
}

export function describeOpsFamily(input: {
  challenge: FirestoreChallenge;
  parent: { firstName?: string; lastName?: string; email?: string } | null;
  child: { name?: string; deviceType?: 'ios' | 'android' | string; baselineDailyMinutes?: number } | null;
  weeks: WeekDoc[];
  scheduled: FirestoreChallenge | null;
  tags: FamilyOps;
  now?: Date;
}): OpsFamilyView {
  const now = input.now ?? new Date();
  const challenge = input.challenge;
  const done = doneSundaySet(input.weeks);
  const sundays = measuredSundays(challenge, now);
  const publishedSunday = publishedSundayOf(challenge, now);
  const legacy = Boolean(challenge.weeklyUpload && !challenge.weeklyUpload.weekSunday && publishedSunday);
  const budget = challenge.selectedBudget ?? 0;
  const rate = challenge.hourlyRate ?? 0;
  const anchor = dealAnchorSunday(challenge);
  const currentSunday = formatIsoDate(startOfSunday(now));
  const beforeDeal = Boolean(anchor && anchor.getTime() > startOfSunday(now).getTime());

  const weeks: OpsWeekView[] = sundays.map((sunday) => {
    const entry = challenge.opsWeeks?.[sunday];
    const published = publishedSunday === sunday && Boolean(challenge.weeklyUpload);
    const upload = entry?.weeklyUpload ?? (published ? challenge.weeklyUpload : undefined);
    const doneWeek = done.has(sunday);
    const screen = screenOf(doneWeek, upload, Boolean(entry?.needsScreenshot));
    const minutesPerDay = dayMap(upload);
    const totalMinutes =
      upload?.processedData?.screenTimeMinutes ??
      (minutesPerDay
        ? MEASURED_DAYS.reduce((sum, day) => sum + (minutesPerDay[day] ?? 0), 0)
        : null);
    const targetHours =
      challenge.targetDailyHours ?? challenge.dailyScreenTimeGoal ?? challenge.baselineDailyHours ?? 0;
    const storedPocket = upload?.processedData?.pocketMoney;
    const pocketMoney =
      storedPocket != null
        ? storedPocket
        : minutesPerDay
          ? pocketMoneyFromDays(budget, rate, targetHours, minutesPerDay)
          : totalMinutes == null
            ? null
            : pocketMoneyFromMinutes(budget, totalMinutes, rate);
    const earliestOpen = sundays.find((item) => !done.has(item));
    return {
      sunday,
      saturday: formatIsoDate(addDays(parseIsoDate(sunday), 6)),
      rangeLabel: `${formatHebrewDate(sunday)} - ${formatHebrewDate(formatIsoDate(addDays(parseIsoDate(sunday), 6)))}`,
      ceremonyOpen: ceremonyIsOpen(sunday, doneWeek, now),
      done: doneWeek,
      screen,
      published: published && screen !== 'missing' && screen !== 'needs_screenshot',
      held: screen === 'entered' && !published,
      legacyPlacement: legacy && published,
      minutesPerDay,
      totalMinutes,
      pocketMoney,
      source: upload?.source ?? null,
      canEdit: !doneWeek && screen !== 'approved',
      canPublish: screen === 'entered' && !published && earliestOpen === sunday,
    };
  });

  const currentWeek = weeks.find((week) => week.sunday === currentSunday);
  const parentName = [input.parent?.firstName, input.parent?.lastName].filter(Boolean).join(' ').trim();
  const device = input.child?.deviceType === 'ios' || input.child?.deviceType === 'android'
    ? input.child.deviceType
    : undefined;

  const terms: DealTerms = {
    selectedBudget: challenge.selectedBudget,
    hourlyRate: challenge.hourlyRate,
    targetDailyHours: challenge.targetDailyHours,
    baselineDailyHours: challenge.baselineDailyHours,
    goalText: challenge.goalText,
    goalAmount: challenge.goalAmount,
    moneyGoals: challenge.moneyGoals,
    effectiveFrom: challenge.effectiveFrom,
    status: challenge.status,
    startDate: challenge.startDate,
  };

  const scheduled = input.scheduled
    ? {
        id: input.scheduled.id,
        selectedBudget: input.scheduled.selectedBudget,
        hourlyRate: input.scheduled.hourlyRate,
        targetDailyHours: input.scheduled.targetDailyHours,
        baselineDailyHours: input.scheduled.baselineDailyHours,
        goalText: input.scheduled.goalText,
        goalAmount: input.scheduled.goalAmount,
        moneyGoals: input.scheduled.moneyGoals,
        effectiveFrom: input.scheduled.effectiveFrom,
        status: input.scheduled.status,
        startDate: input.scheduled.startDate,
      }
    : null;

  return {
    challengeId: challenge.id,
    parentId: challenge.parentId,
    childId: challenge.childId,
    parentName: parentName || 'הורה בלי שם',
    parentEmail: input.parent?.email ?? '',
    childName: input.child?.name?.trim() || 'ילד',
    device,
    deviceLabel: deviceLabel(device),
    deviceHint: deviceHint(device),
    terms,
    scheduled,
    goalText: challenge.goalText?.trim() || challenge.moneyGoals?.find((goal) => goal.trim())?.trim() || '',
    badgeTargetHours: badgeDailyHours(challenge, input.child?.baselineDailyMinutes),
    badgeStoragePath: challenge.badge?.storagePath,
    familyOps: input.tags,
    revision: `${challenge.updatedAt ?? ''}|${input.tags.updatedAt ?? ''}|${challenge.goalText ?? ''}|${challenge.goalAmount ?? ''}|${challenge.hourlyRate ?? ''}|${publishedSunday ?? ''}`,
    currentSunday,
    currentSundayLabel: formatHebrewDate(currentSunday),
    currentScreen: beforeDeal ? 'before_deal' : currentWeek?.screen ?? 'missing',
    ceremonyOpen: weeks.some((week) => week.ceremonyOpen),
    openWeekCount: weeks.filter((week) => !week.done && week.ceremonyOpen).length,
    weeks,
  };
}

export function defaultEntrySunday(family: OpsFamilyView, now: Date = new Date()): string {
  const openMissing = family.weeks.filter(
    (week) => week.ceremonyOpen && (week.screen === 'missing' || week.screen === 'needs_screenshot')
  );
  if (openMissing.length > 0) return openMissing[0].sunday;
  const current = formatIsoDate(startOfSunday(now));
  if (family.weeks.some((week) => week.sunday === current)) return current;
  return family.weeks[family.weeks.length - 1]?.sunday ?? current;
}

export function statusLabel(status?: FirestoreChallenge['status']): string {
  switch (status) {
    case 'active':
      return 'פעיל';
    case 'scheduled':
      return 'מתוזמן';
    case 'paused':
      return 'מושהה';
    case 'ended':
      return 'הסתיים';
    case 'replaced':
      return 'הוחלף';
    default:
      return 'פעיל';
  }
}
