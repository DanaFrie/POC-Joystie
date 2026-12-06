import { getFirestoreInstance } from '@/lib/firebase';
import {
  getChallenge,
  getUserChallenges,
  listDealWeeks,
  updateChallenge,
} from '@/lib/api/challenges';
import { getChild } from '@/lib/api/children';
import { getUser } from '@/lib/api/users';
import {
  describeOpsFamily,
  measuredSundays,
  pocketMoneyFromDays,
  pocketMoneyFromMinutes,
  publishedSundayOf,
  type OpsFamilyView,
} from '@/lib/ops/weekMath';
import type { FamilyOps, FamilyOpsFollowUp, FamilyOpsStage, FirestoreChallenge, OpsWeekEntry, WeeklyUpload } from '@/types/firestore';
import { createContextLogger } from '@/utils/logger';

const logger = createContextLogger('OpsConsole');
const CHALLENGES = 'challenges';
const OPS_TAGS = 'ops_tags';

export type OperatorWeekNumbers = {
  totalMinutes: number;
  minutesPerDay?: Record<string, number>;
  /** Set when the operator edited the shekel figure away from the minute total. */
  pocketOverride?: number | null;
  source: 'manual' | 'screenshot';
};

async function invalidate(parentId: string, challengeId: string) {
  const { dataCache, cacheKeys } = await import('@/utils/data-cache');
  dataCache.invalidate(cacheKeys.dashboard(parentId));
  dataCache.invalidate(cacheKeys.challenge(parentId));
  dataCache.invalidate(cacheKeys.challengeById(challengeId));
}

function clean<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

async function patchChallenge(challengeId: string, data: Record<string, unknown>) {
  const { doc, updateDoc } = await import('firebase/firestore');
  const db = await getFirestoreInstance();
  await updateDoc(doc(db, CHALLENGES, challengeId), {
    ...data,
    updatedAt: new Date().toISOString(),
  });
}

function hebrewError(error: unknown, fallback: string): Error {
  const code = (error as { code?: string })?.code;
  if (code === 'permission-denied') {
    return new Error('אין הרשאה לשמור. צריך להיכנס עם admin@joystie.com.');
  }
  if (error instanceof Error && /[\u0590-\u05FF]/.test(error.message)) return error;
  logger.error(fallback, error);
  return new Error(fallback);
}

async function loadOpsTags(parentId: string): Promise<FamilyOps> {
  const { doc, getDoc } = await import('firebase/firestore');
  const db = await getFirestoreInstance();
  const snap = await getDoc(doc(db, OPS_TAGS, parentId));
  if (!snap.exists()) return {};
  return snap.data() as FamilyOps;
}

async function loadView(challenge: FirestoreChallenge): Promise<OpsFamilyView> {
  const [parent, child, weeks, deals, tags] = await Promise.all([
    getUser(challenge.parentId, false).catch(() => null),
    challenge.childId ? getChild(challenge.childId, false).catch(() => null) : Promise.resolve(null),
    listDealWeeks(challenge.id).catch(() => []),
    getUserChallenges(challenge.parentId).catch(() => []),
    loadOpsTags(challenge.parentId).catch(() => ({})),
  ]);
  const scheduled =
    deals
      .filter((deal) => deal.status === 'scheduled' && !deal.isActive)
      .sort((a, b) => (b.effectiveFrom || '').localeCompare(a.effectiveFrom || ''))[0] ?? null;
  return describeOpsFamily({
    challenge,
    parent,
    child,
    weeks,
    scheduled,
    tags,
  });
}

export async function listOpsFamilies(): Promise<OpsFamilyView[]> {
  const { collection, getDocs, query, where } = await import('firebase/firestore');
  const db = await getFirestoreInstance();
  const snap = await getDocs(query(collection(db, CHALLENGES), where('isActive', '==', true)));
  const views = await Promise.all(
    snap.docs.map(async (item) => {
      const challenge = { ...(item.data() as FirestoreChallenge), id: item.id };
      return loadView(challenge);
    })
  );
  const rank = (row: OpsFamilyView) => {
    if (row.ceremonyOpen && (row.currentScreen === 'missing' || row.currentScreen === 'needs_screenshot')) return 0;
    if (row.openWeekCount > 1) return 1;
    if (row.ceremonyOpen) return 2;
    if (row.currentScreen === 'needs_screenshot') return 3;
    return 4;
  };
  views.sort((a, b) => rank(a) - rank(b) || a.parentName.localeCompare(b.parentName, 'he'));
  return views;
}

export async function reloadOpsFamily(challengeId: string): Promise<OpsFamilyView | null> {
  const challenge = await getChallenge(challengeId, false);
  if (!challenge?.isActive) return null;
  return loadView(challenge);
}

/** Writes the child's phone. Admin-only in the security rules. */
export async function saveChildDeviceType(childId: string, device: 'ios' | 'android'): Promise<void> {
  try {
    const { doc, updateDoc } = await import('firebase/firestore');
    const db = await getFirestoreInstance();
    await updateDoc(doc(db, 'children', childId), {
      deviceType: device,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    throw hebrewError(error, 'שגיאה בשמירת סוג המכשיר.');
  }
}

export async function saveFamilyOps(
  parentId: string,
  stage: FamilyOpsStage | '',
  followUp: FamilyOpsFollowUp | ''
): Promise<void> {
  try {
    const { doc, setDoc } = await import('firebase/firestore');
    const db = await getFirestoreInstance();
    const familyOps: FamilyOps = { updatedAt: new Date().toISOString() };
    if (stage) familyOps.stage = stage;
    if (followUp) familyOps.followUp = followUp;
    await setDoc(doc(db, OPS_TAGS, parentId), familyOps);
  } catch (error) {
    throw hebrewError(error, 'שגיאה בשמירת התגיות.');
  }
}

/** Writes the first savings goal and its evaluated cost. Does not change the hourly rate. */
export async function saveSavingsGoalAndCost(
  parentId: string,
  challengeId: string,
  goalText: string,
  goalAmount: number | null
): Promise<void> {
  try {
    const text = goalText.trim();
    await updateChallenge(challengeId, {
      goalText: text,
      moneyGoals: text ? [text] : [],
      goalAmount,
    });
    await invalidate(parentId, challengeId);
  } catch (error) {
    throw hebrewError(error, 'שגיאה בשמירת יעד החיסכון והעלות.');
  }
}

function weekIsLocked(challenge: FirestoreChallenge, sunday: string, now: Date): boolean {
  const upload = challenge.opsWeeks?.[sunday]?.weeklyUpload ?? (
    publishedSundayOf(challenge, now) === sunday ? challenge.weeklyUpload : undefined
  );
  return upload?.status === 'approved';
}

export async function saveOperatorWeek(
  challengeId: string,
  sunday: string,
  input: { needsScreenshot: true } | { needsScreenshot?: false; numbers: OperatorWeekNumbers }
): Promise<{ published: boolean; pocketMoney: number | null }> {
  try {
    const fresh = await getChallenge(challengeId, false);
    if (!fresh) throw new Error('הדיל לא נמצא.');
    const weekDocs = await listDealWeeks(challengeId);
    const done = weekDocs.some(
      (week) => week.status === 'done' && (week.sunday?.slice(0, 10) === sunday || week.id === sunday)
    );
    const now = new Date();
    if (done || weekIsLocked(fresh, sunday, now)) {
      throw new Error('מפגש הדיל כבר נסגר לשבוע הזה.');
    }

    const opsWeeks: Record<string, OpsWeekEntry> = { ...(fresh.opsWeeks ?? {}) };
    const publishedSunday = publishedSundayOf(fresh, now);
    const { deleteField } = await import('firebase/firestore');

    if ('needsScreenshot' in input && input.needsScreenshot) {
      opsWeeks[sunday] = { needsScreenshot: true };
      const patch: Record<string, unknown> = { opsWeeks: clean(opsWeeks) };
      if (publishedSunday === sunday) patch.weeklyUpload = deleteField();
      await patchChallenge(challengeId, patch);
      await invalidate(fresh.parentId, challengeId);
      return { published: false, pocketMoney: null };
    }

    const numbers = 'numbers' in input ? input.numbers : null;
    if (!numbers) throw new Error('אין מספרים לשמירה.');
    const budget = fresh.selectedBudget ?? 0;
    const rate = fresh.hourlyRate ?? 0;
    const targetHours = fresh.targetDailyHours ?? fresh.dailyScreenTimeGoal ?? fresh.baselineDailyHours ?? 0;
    const screenTimeMinutes = numbers.totalMinutes;
    const computedPocket = numbers.minutesPerDay
      ? pocketMoneyFromDays(budget, rate, targetHours, numbers.minutesPerDay)
      : pocketMoneyFromMinutes(budget, screenTimeMinutes, rate);
    const pocketOverride =
      numbers.pocketOverride != null && Math.abs(numbers.pocketOverride - computedPocket) > 0.05
        ? numbers.pocketOverride
        : null;

    const weeklyUpload: WeeklyUpload = {
      screenshotUrl: '',
      uploadedAt: new Date().toISOString(),
      uploadedBy: 'operator',
      source: numbers.source,
      status: 'pending',
      weekSunday: sunday,
      processedData: {
        screenTimeMinutes,
        ...(numbers.minutesPerDay ? { minutesPerDay: numbers.minutesPerDay } : {}),
        ...(pocketOverride != null ? { pocketMoney: pocketOverride } : {}),
      },
    };
    opsWeeks[sunday] = { weeklyUpload };
    const earliestOpen = measuredSundays(fresh, now).find(
      (item) => !weekDocs.some((week) => week.status === 'done' && (week.sunday?.slice(0, 10) === item || week.id === item))
    );
    const alreadyPublished =
      fresh.weeklyUpload?.status === 'pending' && publishedSunday === sunday;
    const shouldPublish = earliestOpen === sunday || alreadyPublished;
    const patch: Record<string, unknown> = { opsWeeks: clean(opsWeeks) };
    if (shouldPublish) patch.weeklyUpload = clean(weeklyUpload);
    await patchChallenge(challengeId, patch);
    await invalidate(fresh.parentId, challengeId);
    return {
      published: shouldPublish,
      pocketMoney: pocketOverride ?? computedPocket,
    };
  } catch (error) {
    throw hebrewError(error, 'שגיאה בשמירת זמן המסך.');
  }
}

export async function publishStoredWeek(challengeId: string, sunday: string): Promise<void> {
  try {
    const fresh = await getChallenge(challengeId, false);
    if (!fresh) throw new Error('הדיל לא נמצא.');
    const stored = fresh.opsWeeks?.[sunday]?.weeklyUpload;
    if (!stored || stored.status === 'approved') {
      throw new Error('אין מספרים שמורים לשבוע הזה.');
    }
    const weekDocs = await listDealWeeks(challengeId);
    const now = new Date();
    const earliestOpen = measuredSundays(fresh, now).find(
      (item) => !weekDocs.some((week) => week.status === 'done' && (week.sunday?.slice(0, 10) === item || week.id === item))
    );
    if (earliestOpen !== sunday) {
      throw new Error('שבוע מוקדם יותר עדיין פתוח. המספרים נשארים כאן ולא מתאחדים.');
    }
    await patchChallenge(challengeId, { weeklyUpload: clean({ ...stored, weekSunday: sunday, status: 'pending' }) });
    await invalidate(fresh.parentId, challengeId);
  } catch (error) {
    throw hebrewError(error, 'שגיאה בהצגת השבוע למימוש.');
  }
}
