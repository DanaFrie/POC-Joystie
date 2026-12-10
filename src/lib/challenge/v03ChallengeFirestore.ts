import {
  createChallenge,
  getActiveChallenge,
  getChallenge,
  getUserChallenges,
  listDealWeeks,
  updateChallenge,
  upsertDealWeek,
} from '@/lib/api/challenges';
import {
  formatIsoDate,
  nextDealStartSunday,
  roundMoney,
  V03_CHALLENGE_DAYS,
} from '@/lib/challenge/v03ChallengeMath';
import {
  applyRedeemBalance,
  planRedeemSettlement,
  weekPocketShekels,
  weekSavedHours,
} from '@/lib/challenge/redeemSettlement';
import type { FirestoreChallenge } from '@/types/firestore';
import { getChildrenByParent, updateChild } from '@/lib/api/children';

export type ParentChallengeSetupResult = {
  weeklyBudget: number;
  hourlyRate: number;
  estimatedDailyHours: number;
  projectedRemaining: number;
  startDateIso: string;
  redemptionOpenIso: string;
};

export type ChildChallengeSetupResult = {
  moneyGoals: string[];
  customGoal?: string;
};

/** First savings goal written in /ops, plus its evaluated cost. */
export function storedSavingsGoal(
  source: {
    goalText?: string | null;
    moneyGoals?: string[] | null;
    goalAmount?: number | null;
  } | null | undefined
): { name: string; amount: number | null } {
  const name =
    source?.goalText?.trim() ||
    source?.moneyGoals?.find((goal) => goal.trim())?.trim() ||
    '';
  const amount =
    typeof source?.goalAmount === 'number' && Number.isFinite(source.goalAmount)
      ? source.goalAmount
      : null;
  return { name, amount };
}

export function formatGoalAmount(amount: number): string {
  return new Intl.NumberFormat('he-IL', {
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 1,
  }).format(amount);
}

/** Pocket still open on this deal: explicit amount, else the day-by-day remainder. */
function openWeekPocket(deal: FirestoreChallenge): number {
  return weekPocketShekels(
    deal.selectedBudget ?? 0,
    deal.hourlyRate ?? 0,
    deal.targetDailyHours ?? deal.dailyScreenTimeGoal ?? deal.baselineDailyHours ?? 0,
    deal.weeklyUpload?.processedData
  );
}

export type ChildRedeemSavings = {
  childName: string;
  goalName: string;
  goalAmount: number | null;
  /** Goal savings already kept, plus this week's pocket when that week is not settled yet. */
  savedTotal: number;
  /** Pocket ops saved for the open week. The child chooses cash or savings against this. */
  weekPocket: number;
  /** Screen hours ops entered for the open week. 0 when that week has no minutes. */
  weekHours: number;
  /** This close: redeemed deals so far, plus one when this close is not stored yet. */
  redeemedDealNumber: number;
};

const HEBREW_DEAL_ORDINALS = [
  'ראשון',
  'שני',
  'שלישי',
  'רביעי',
  'חמישי',
  'שישי',
  'שביעי',
  'שמיני',
  'תשיעי',
  'עשירי',
] as const;

/** Masculine ordinal for דיל. Definite form is הראשון, השני, השלישי. */
export function hebrewDealOrdinal(dealNumber: number, definite = false): string {
  const n = Math.max(1, Math.floor(dealNumber));
  const word = HEBREW_DEAL_ORDINALS[n - 1];
  if (!word) return definite ? `ה-${n}` : String(n);
  return definite ? `ה${word}` : word;
}

/** Goal written in /ops, and the child's aggregated goal savings for the redeem ring. */
export async function loadChildRedeemSavings(parentId: string): Promise<ChildRedeemSavings> {
  const [challenges, kids] = await Promise.all([
    getUserChallenges(parentId),
    getChildrenByParent(parentId),
  ]);
  const ranked = [...challenges].sort((a, b) => {
    const active = Number(Boolean(b.isActive)) - Number(Boolean(a.isActive));
    if (active !== 0) return active;
    return (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '');
  });

  let goalName = '';
  let goalAmount: number | null = null;
  for (const deal of ranked) {
    const goal = storedSavingsGoal(deal);
    if (!goalName && goal.name) goalName = goal.name;
    if (goalAmount == null && goal.amount != null) goalAmount = goal.amount;
    if (goalName && goalAmount != null) break;
  }

  const active = ranked.find((deal) => deal.isActive) ?? ranked[0];
  const child =
    kids.find((kid) => active && kid.id === active.childId) ??
    kids.find((kid) => kid.name.trim()) ??
    kids[0];

  const weekLists = await Promise.all(
    challenges.map(async (deal) => {
      try {
        return await listDealWeeks(deal.id);
      } catch {
        return [];
      }
    })
  );

  let settledEarn = 0;
  for (const weeks of weekLists) {
    for (const week of weeks) {
      if (week.status !== 'done' || week.choice !== 'earn') continue;
      if (typeof week.settlementAmount === 'number' && Number.isFinite(week.settlementAmount)) {
        settledEarn += week.settlementAmount;
      }
    }
  }

  const activeIndex = active ? challenges.findIndex((deal) => deal.id === active.id) : -1;
  const activeWeeks = activeIndex >= 0 ? weekLists[activeIndex] : [];
  const pinned = active?.weeklyUpload?.weekSunday?.slice(0, 10);
  const pinnedDone = Boolean(
    pinned &&
      activeWeeks.some((week) => week.status === 'done' && week.sunday.slice(0, 10) === pinned)
  );
  const anyEarnSettled = weekLists.some((weeks) =>
    weeks.some((week) => week.status === 'done' && week.choice === 'earn')
  );
  const pending =
    active && !pinnedDone && (Boolean(pinned) || !anyEarnSettled) ? openWeekPocket(active) : 0;
  const earns = child?.earnsBalance ?? 0;
  let redeemedDeals = 0;
  challenges.forEach((deal, index) => {
    const doneWeeks = (weekLists[index] ?? []).filter((week) => week.status === 'done');
    if (doneWeeks.length > 0) redeemedDeals += doneWeeks.length;
    else if (isAccomplishedChallenge(deal)) redeemedDeals += 1;
  });
  const thisCloseAlreadyStored = Boolean(
    active &&
      ((pinned && pinnedDone) ||
        (!pinned &&
          activeWeeks.length === 0 &&
          isAccomplishedChallenge(active)))
  );

  return {
    childName: child?.name?.trim() ?? '',
    goalName,
    goalAmount,
    savedTotal: roundMoney(Math.max(earns, roundMoney(settledEarn, 1)) + pending, 1),
    weekPocket: active ? openWeekPocket(active) : 0,
    weekHours: weekSavedHours(active?.weeklyUpload?.processedData),
    redeemedDealNumber: thisCloseAlreadyStored ? Math.max(1, redeemedDeals) : redeemedDeals + 1,
  };
}

function invalidateDashboardCache(parentId: string) {
  void import('@/utils/data-cache').then(({ dataCache, cacheKeys }) => {
    dataCache.invalidate(cacheKeys.dashboard(parentId));
    dataCache.invalidate(cacheKeys.challenge(parentId));
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('joystie_challenge_updated'));
  }
}

function isAccomplishedChallenge(challenge: FirestoreChallenge): boolean {
  return Boolean(challenge.redeemedAt) || challenge.weeklyUpload?.status === 'approved';
}

/** Next weekNumber = last accomplished challenge week + 1 (or 1). */
export async function resolveNextChallengeWeekNumber(parentId: string): Promise<number> {
  const all = await getUserChallenges(parentId);
  const accomplished = all
    .filter(isAccomplishedChallenge)
    .sort((a, b) => (b.redeemedAt || b.updatedAt || '').localeCompare(a.redeemedAt || a.updatedAt || ''));
  const last = accomplished[0];
  if (!last?.weekNumber) return 1;
  return last.weekNumber + 1;
}

export type DealSetupWrite = ParentChallengeSetupResult & {
  targetDailyHours?: number;
  baselineDailyHours?: number;
  challengeId?: string;
  badge?: { storagePath: string; createdAt: string };
};

/**
 * Flip a scheduled deal on when its Sunday has arrived. Returns true if a doc changed.
 * The Sunday job does this for every open wallet. Dashboard load still runs it
 * so a family that subscribes later, or before that job is deployed, catches up.
 */
export async function promoteScheduledDeal(parentId: string): Promise<boolean> {
  const all = await getUserChallenges(parentId);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = all
    .filter((c) => c.status === 'scheduled' && c.effectiveFrom && new Date(c.effectiveFrom) <= today)
    .sort((a, b) => (b.effectiveFrom || '').localeCompare(a.effectiveFrom || ''));
  const next = due[0];
  if (!next) return false;
  const active = all.find((c) => c.isActive && c.id !== next.id);
  if (active) {
    await updateChallenge(active.id, { isActive: false, status: 'replaced' });
  }
  for (const old of due.slice(1)) {
    await updateChallenge(old.id, { isActive: false, status: 'replaced' });
  }
  await updateChallenge(next.id, { isActive: true, status: 'active' });
  invalidateDashboardCache(parentId);
  return true;
}

/** Parent confirms the deal. A change keeps the current week on the old deal until Sunday. */
export async function persistParentChallengeSetup(
  parentId: string,
  childId: string | undefined,
  result: DealSetupWrite
): Promise<string> {
  const { ensureChildForParent } = await import('@/lib/api/children');
  const resolvedChildId = childId || (await ensureChildForParent(parentId)).id;
  const existing = await getActiveChallenge(parentId, false);
  const weekNumber = await resolveNextChallengeWeekNumber(parentId);
  const start = nextDealStartSunday();
  const effectiveFrom = formatIsoDate(start);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const existingStarted =
    Boolean(existing?.startDate) && new Date(existing!.startDate!) <= today && existing!.isActive;
  const schedule = Boolean(existingStarted && start.getTime() > today.getTime());

  const payload = {
    parentId,
    childId: resolvedChildId,
    selectedBudget: result.weeklyBudget,
    hourlyRate: result.hourlyRate,
    targetDailyHours: result.targetDailyHours,
    baselineDailyHours: result.baselineDailyHours ?? result.estimatedDailyHours,
    goalText: existing?.goalText || '',
    goalAmount: typeof existing?.goalAmount === 'number' ? existing.goalAmount : null,
    weekNumber,
    startDate: start.toISOString(),
    effectiveFrom,
    challengeDays: V03_CHALLENGE_DAYS,
    isActive: !schedule,
    status: schedule ? ('scheduled' as const) : ('active' as const),
    replacesDealId: schedule ? existing?.id : undefined,
    badge: result.badge,
  };

  const challengeId = await createChallenge(payload, result.challengeId);
  const created = true;
  if (!schedule && existing) {
    await updateChallenge(existing.id, { isActive: false, status: 'replaced' });
  }

  // Refresh parent-facing child share URL with this challenge id (30-day token).
  void import('@/lib/api/users')
    .then(({ updateUser }) =>
      updateUser(parentId, {
        primaryChildId: resolvedChildId,
      })
    )
    .catch(() => {
      // non-critical
    });

  if (created) {
    void import('@/utils/analytics')
      .then(({ logEventOnce, AnalyticsEvents }) =>
        logEventOnce(
          `challenge_created:${challengeId}`,
          AnalyticsEvents.CHALLENGE_CREATED,
          { week_number: weekNumber }
        )
      )
      .catch(() => {
        // non-critical
      });
  }

  invalidateDashboardCache(parentId);
  return challengeId;
}

/** Child accepts deal — money goals live on the challenge (week-scoped). */
export async function persistChildChallengeAccept(
  parentId: string,
  result: ChildChallengeSetupResult
): Promise<void> {
  const goals = [
    ...result.moneyGoals,
    ...(result.customGoal?.trim() ? [result.customGoal.trim()] : []),
  ];

  const active = await getActiveChallenge(parentId, false);
  if (!active) {
    throw new Error('אין דיל פעיל לשמירת מטרות.');
  }

  await updateChallenge(active.id, {
    moneyGoals: goals,
  });

  invalidateDashboardCache(parentId);
}

/** Child records cash vs goal. The parent route is what adds the balance. */
export async function persistChildRedeemChoice(
  parentId: string,
  choice: 'cash' | 'earn'
): Promise<void> {
  const active = await getActiveChallenge(parentId, false);
  if (!active) throw new Error('אין דיל פעיל.');
  await updateChallenge(active.id, { pendingRedeemChoice: choice });
  invalidateDashboardCache(parentId);
}

/** Parent approval adds the week remainder to cash or goal money and leaves the deal active. */
export async function persistParentRedeemApproval(parentId: string): Promise<void> {
  const deal = await getActiveChallenge(parentId, false);
  if (!deal?.startDate) {
    throw new Error('אין דיל פעיל לסגירה.');
  }
  const rawChoice = deal.pendingRedeemChoice;
  const pinnedSundayEarly = deal.weeklyUpload?.weekSunday?.slice(0, 10);
  if (rawChoice !== 'cash' && rawChoice !== 'earn') {
    // A finished approval clears the choice. Retrying that same week must not pay again.
    if (pinnedSundayEarly) {
      const prior = await listDealWeeks(deal.id);
      if (prior.some((week) => week.status === 'done' && week.sunday === pinnedSundayEarly)) {
        await closePublishedRedeem(deal, pinnedSundayEarly);
        return;
      }
    }
    throw new Error('הבחירה של הילד עוד לא נשמרה.');
  }
  const choice = rawChoice;
  if (!deal.childId) {
    throw new Error('אין ילד לדיל הזה.');
  }
  // An operator week names its Sunday. Those minutes stay on that Sunday.
  // Older uploads have no Sunday, so they keep the previous two-week loop.
  const pinnedSunday = deal.weeklyUpload?.weekSunday?.slice(0, 10);
  const existing = await listDealWeeks(deal.id);
  const plan = planRedeemSettlement({
    startDate: new Date(deal.startDate),
    weekSunday: pinnedSunday,
    budget: deal.selectedBudget ?? 0,
    hourlyRate: deal.hourlyRate ?? 0,
    targetHours: deal.targetDailyHours ?? deal.dailyScreenTimeGoal ?? deal.baselineDailyHours ?? 0,
    minutesPerDay: deal.weeklyUpload?.processedData?.minutesPerDay,
    screenTimeMinutes: deal.weeklyUpload?.processedData?.screenTimeMinutes,
    pocketMoney: deal.weeklyUpload?.processedData?.pocketMoney,
    doneSundays: existing.filter((w) => w.status === 'done').map((w) => w.sunday),
    now: new Date(),
  });
  if (plan.sundays.length === 0) {
    throw new Error('אין שבוע פתוח לסגירה.');
  }
  // TODO: Review before the next dealing fix. This is not a transaction.
  // The week is marked done before the child's balance is updated. If the
  // balance write fails, a retry finds no open Sunday and throws
  // "אין שבוע פתוח לסגירה", so the week stays closed and the child is never paid.
  // Two overlapping approvals can both pass the done-check and add the pocket twice.
  const redeemedAt = new Date().toISOString();
  for (const id of plan.sundays) {
    await upsertDealWeek(deal.id, {
      id,
      dealId: deal.id,
      sunday: id,
      status: 'done',
      choice,
      measuredHours: plan.measuredHours,
      settlementAmount: plan.amount,
      redeemedAt,
    });
  }
  const added = plan.added;
  const fresh = await getChallenge(deal.id, false);
  const childId = fresh?.childId || deal.childId;
  if (!childId) {
    throw new Error('אין ילד לדיל הזה.');
  }
  const { getChild } = await import('@/lib/api/children');
  const child = await getChild(childId, false);
  const cash = child?.cashBalance ?? 0;
  const earns = child?.earnsBalance ?? 0;
  const balances = applyRedeemBalance(choice, cash, earns, added);
  await updateChild(
    childId,
    choice === 'cash' ? { cashBalance: balances.cashBalance } : { earnsBalance: balances.earnsBalance },
    parentId
  );
  await closePublishedRedeem(fresh ?? deal, pinnedSunday);
  invalidateDashboardCache(parentId);
}

/** Ops publish leaves status pending. Parent settlement closes redeem. */
async function closePublishedRedeem(
  deal: { id: string; weeklyUpload?: FirestoreChallenge['weeklyUpload']; opsWeeks?: FirestoreChallenge['opsWeeks'] },
  pinnedSunday?: string
): Promise<void> {
  const upload = deal.weeklyUpload;
  const opsWeeks = { ...(deal.opsWeeks ?? {}) };
  const pinnedWeek = pinnedSunday ? opsWeeks[pinnedSunday] : undefined;
  const pinnedUpload = pinnedWeek?.weeklyUpload;
  if (pinnedSunday && pinnedWeek && pinnedUpload) {
    opsWeeks[pinnedSunday] = {
      ...pinnedWeek,
      weeklyUpload: { ...pinnedUpload, status: 'approved' },
    };
  }
  const { deleteField } = await import('firebase/firestore');
  await updateChallenge(deal.id, {
    pendingRedeemChoice: deleteField() as unknown as undefined,
    ...(upload ? { weeklyUpload: { ...upload, status: 'approved' } } : {}),
    ...(Object.keys(opsWeeks).length > 0 ? { opsWeeks } : {}),
  });
}
