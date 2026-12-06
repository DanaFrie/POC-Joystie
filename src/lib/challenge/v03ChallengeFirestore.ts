import {
  createChallenge,
  getActiveChallenge,
  getChallenge,
  getUserChallenges,
  listDealWeeks,
  updateChallenge,
  upsertDealWeek,
} from '@/lib/api/challenges';
import type { ParentRedemptionConfirmResult } from '@/components/dashboard/challenge/ParentRedemptionConfirmOverlay';
import {
  formatIsoDate,
  nextDealStartSunday,
  redeemSaturdaysSinceStart,
  CHALLENGE_WEEK_DAYS,
  remainingAfterDayMinutes,
  remainingOnCard,
  roundMoney,
  V03_CHALLENGE_DAYS,
} from '@/lib/challenge/v03ChallengeMath';
import type { FirestoreChallenge } from '@/types/firestore';
import { updateChild } from '@/lib/api/children';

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
 *
 * TODO(code-review): this is the only trigger. Saving a change only stores a
 * scheduled deal; the old deal stays active until the next getDashboardData
 * call on or after effectiveFrom. There is no Sunday job, so a family that
 * never opens the dashboard keeps the previous deal. Review whether the
 * handoff should stay on dashboard load.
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

function sundayId(date: Date): string {
  return formatIsoDate(date);
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

/** Parent approval adds the week remainder to cash or goal money and leaves the deal active. */
export async function persistParentRedeemApproval(parentId: string): Promise<void> {
  const deal = await getActiveChallenge(parentId, false);
  if (!deal?.startDate) return;
  // TODO(bugbot): do not default missing pendingRedeemChoice to 'cash' — refuse until
  // Firestore has 'earn' | 'cash' (child may still be writing choice after RTDB payout).
  const choice = deal.pendingRedeemChoice === 'earn' ? 'earn' : 'cash';
  // An operator week names its Sunday. Those minutes stay on that Sunday.
  // Older uploads have no Sunday, so they keep the previous two-week loop.
  const pinnedSunday = deal.weeklyUpload?.weekSunday?.slice(0, 10);
  const weeksToSettle = pinnedSunday
    ? 1
    : redeemSaturdaysSinceStart(new Date(deal.startDate)) >= 2
      ? 2
      : 1;
  const existing = await listDealWeeks(deal.id);
  const done = new Set(existing.filter((w) => w.status === 'done').map((w) => w.sunday));
  const hourly = deal.hourlyRate ?? 0;
  const budget = deal.selectedBudget ?? 0;
  const perDay = deal.weeklyUpload?.processedData?.minutesPerDay;
  const explicitPocket = deal.weeklyUpload?.processedData?.pocketMoney;
  const targetHours = deal.targetDailyHours ?? deal.dailyScreenTimeGoal ?? deal.baselineDailyHours ?? 0;
  const measuredMinutes = deal.weeklyUpload?.processedData?.screenTimeMinutes ?? 0;
  const measuredHours = roundMoney(measuredMinutes / 60, 1);
  const dayNames = CHALLENGE_WEEK_DAYS;
  const amount =
    explicitPocket != null
      ? explicitPocket
      : perDay && dayNames.some((day) => typeof perDay[day] === 'number')
        ? remainingAfterDayMinutes(budget, hourly, targetHours, dayNames.map((day) => perDay[day]))
        : remainingOnCard(budget, measuredHours, hourly);
  const start = new Date(deal.startDate);
  let added = 0;
  let settled = 0;
  for (let i = 0; settled < weeksToSettle && i < 8; i += 1) {
    const sunday = addDays(start, i * 7);
    const id = sundayId(sunday);
    if (sunday.getTime() > Date.now()) break;
    if (pinnedSunday && id !== pinnedSunday) continue;
    if (done.has(id)) continue;
    await upsertDealWeek(deal.id, {
      id,
      dealId: deal.id,
      sunday: id,
      status: 'done',
      choice,
      measuredHours,
      settlementAmount: amount,
      redeemedAt: new Date().toISOString(),
    });
    added += amount;
    settled += 1;
  }
  // TODO(bugbot): settled === 0 still resolves as success — throw so redeem UI does not
  // advance to deal-running when no week was settled / no balance update ran.
  if (settled === 0) return;
  const fresh = await getChallenge(deal.id, false);
  const childId = fresh?.childId || deal.childId;
  if (!childId) return;
  const { getChild } = await import('@/lib/api/children');
  const child = await getChild(childId, false);
  const cash = child?.cashBalance ?? 0;
  const earns = child?.earnsBalance ?? 0;
  await updateChild(
    childId,
    choice === 'cash' ? { cashBalance: roundMoney(cash + added) } : { earnsBalance: roundMoney(earns + added) },
    parentId
  );
  await updateChallenge(deal.id, { pendingRedeemChoice: undefined });
  invalidateDashboardCache(parentId);
}

/** Parent approves redemption — deactivates challenge for next weekly cycle. */
export async function persistParentRedemptionConfirm(
  parentId: string,
  challengeId: string,
  result: ParentRedemptionConfirmResult,
  redemptionChoice?: 'cash' | 'donation' | 'activity' | 'save'
): Promise<void> {
  const challenge = await getActiveChallenge(parentId, false);
  if (!challenge?.weeklyUpload) return;

  await updateChallenge(challengeId, {
    weeklyUpload: {
      ...challenge.weeklyUpload,
      status: 'approved',
      approvedAt: new Date().toISOString(),
      processedData: {
        ...challenge.weeklyUpload.processedData,
        screenTimeMinutes: Math.round(result.totalScreenHours * 60),
      },
    },
  });

  await updateChallenge(challengeId, {
    redemptionAmount: result.redeemAmount,
    redemptionChoice,
    redeemedAt: new Date().toISOString(),
    pendingRedeemChoice: redemptionChoice === 'save' ? 'earn' : 'cash',
  });
  await persistParentRedeemApproval(parentId);

  invalidateDashboardCache(parentId);
}
