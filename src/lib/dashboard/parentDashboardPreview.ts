import {
  CHILD_DEAL_REDEEM_CHILD_NAME,
  REDEEM_PREVIEW_GOAL_AMOUNT,
  REDEEM_PREVIEW_GOAL_NAME,
} from '@/constants/child-deal-redeem';
import type { Challenge, DashboardState } from '@/types/dashboard';
import type { FirestoreChallenge, WeeklyUpload } from '@/types/firestore';

export const PARENT_DASHBOARD_STATE_PREVIEWS = [
  'before-payment',
  'after-payment',
  'deal-week',
  'week-three',
] as const;

export type ParentDashboardStatePreview = (typeof PARENT_DASHBOARD_STATE_PREVIEWS)[number];

export function isParentDashboardStatePreview(
  value: string | null | undefined
): value is ParentDashboardStatePreview {
  return (PARENT_DASHBOARD_STATE_PREVIEWS as readonly string[]).includes(value ?? '');
}

export type ParentDashboardPreview = {
  dashboard: DashboardState;
  challenges: FirestoreChallenge[];
  /** False only for the unpaid dashboard. */
  challengeEnabled: boolean;
  noChallengeExists: boolean;
  /** Opens the subscription sheet so the unpaid state is visible. */
  subscriptionOpen: boolean;
};

function atMidnight(date: Date): Date {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function sundayOnOrBefore(date: Date): Date {
  const day = atMidnight(date);
  day.setDate(day.getDate() - day.getDay());
  return day;
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function isoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const blankToday: DashboardState['today'] = {
  date: '',
  screenshotStatus: 'pending',
  screenTimeUsed: 0,
  screenTimeGoal: 0,
  coinsEarned: 0,
  coinsMaxPossible: 0,
  requiresApproval: false,
  uploadedAt: '',
  apps: [],
};

const blankTotals: DashboardState['weeklyTotals'] = {
  coinsEarned: 0,
  coinsMaxPossible: 0,
  redemptionDate: '',
  redemptionDay: '',
};

function dashboard(challenge: Challenge, earnsBalance: number): DashboardState {
  return {
    parent: { name: 'הורה', id: '' },
    child: {
      name: CHILD_DEAL_REDEEM_CHILD_NAME,
      id: '',
      gender: 'boy',
      baselineDailyMinutes: 90,
      cashBalance: 0,
      earnsBalance,
    },
    challenge,
    today: blankToday,
    week: [],
    weeklyTotals: blankTotals,
  };
}

const unsetChallenge: Challenge = {
  selectedBudget: 0,
  weeklyBudget: 0,
  weekNumber: 0,
  startDate: '',
  isActive: false,
  challengeDays: 6,
};

function liveChallenge(start: Date, weekNumber: number): Challenge {
  return {
    selectedBudget: 40,
    weeklyBudget: 40,
    hourlyRate: 1.5,
    targetDailyHours: 2,
    dailyScreenTimeGoal: 2,
    goalText: REDEEM_PREVIEW_GOAL_NAME,
    goalAmount: REDEEM_PREVIEW_GOAL_AMOUNT,
    weekNumber,
    startDate: isoDate(start),
    isActive: true,
    challengeDays: 6,
  };
}

function approvedUpload(sunday: string, screenTimeMinutes: number): WeeklyUpload {
  return {
    screenshotUrl: '',
    uploadedAt: sunday,
    uploadedBy: 'operator',
    source: 'manual',
    status: 'approved',
    weekSunday: sunday,
    processedData: { screenTimeMinutes },
  };
}

function pastWeek(
  id: string,
  start: Date,
  weekNumber: number,
  screenTimeMinutes: number,
  pocket: number
): FirestoreChallenge {
  const sunday = isoDate(start);
  return {
    id,
    parentId: '',
    childId: '',
    selectedBudget: 40,
    hourlyRate: 1.5,
    targetDailyHours: 2,
    weekNumber,
    challengeDays: 6,
    isActive: false,
    status: 'replaced',
    startDate: sunday,
    redeemedAt: isoDate(addDays(start, 6)),
    redemptionAmount: pocket,
    weeklyUpload: approvedUpload(sunday, screenTimeMinutes),
    createdAt: sunday,
    updatedAt: sunday,
  };
}

function liveRecord(start: Date, weekNumber: number): FirestoreChallenge {
  const challenge = liveChallenge(start, weekNumber);
  return {
    id: 'preview-live',
    parentId: '',
    childId: '',
    selectedBudget: challenge.selectedBudget,
    hourlyRate: challenge.hourlyRate,
    targetDailyHours: challenge.targetDailyHours,
    goalText: challenge.goalText,
    goalAmount: challenge.goalAmount,
    weekNumber,
    challengeDays: 6,
    isActive: true,
    status: 'active',
    startDate: challenge.startDate,
    createdAt: challenge.startDate ?? '',
    updatedAt: challenge.startDate ?? '',
  };
}

/** Admin walkthrough data. Nothing here is read from or written to Firestore. */
export function parentDashboardPreview(
  kind: ParentDashboardStatePreview,
  now: Date = new Date()
): ParentDashboardPreview {
  if (kind === 'before-payment' || kind === 'after-payment') {
    return {
      dashboard: dashboard(unsetChallenge, 0),
      challenges: [],
      challengeEnabled: kind === 'after-payment',
      noChallengeExists: true,
      subscriptionOpen: kind === 'before-payment',
    };
  }

  const thisSunday = sundayOnOrBefore(now);
  if (kind === 'deal-week') {
    return {
      dashboard: dashboard(liveChallenge(thisSunday, 1), 0),
      challenges: [liveRecord(thisSunday, 1)],
      challengeEnabled: true,
      noChallengeExists: false,
      subscriptionOpen: false,
    };
  }

  const weekTwo = addDays(thisSunday, -7);
  const weekOne = addDays(thisSunday, -14);
  return {
    dashboard: dashboard(liveChallenge(thisSunday, 3), 64),
    challenges: [
      pastWeek('preview-week-1', weekOne, 1, 420, 36),
      pastWeek('preview-week-2', weekTwo, 2, 294, 28),
      liveRecord(thisSunday, 3),
    ],
    challengeEnabled: true,
    noChallengeExists: false,
    subscriptionOpen: false,
  };
}
