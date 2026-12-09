import type { DashboardState, WeekDay } from '@/types/dashboard';
import { PLACEHOLDER_CHILD } from '@/constants/placeholder-child';

/** `/wallet?mock=` states for UI review. Dev server only (`next dev`). */
export const WALLET_MOCK_SCENARIOS = ['running', 'redeem', 'ended', 'before'] as const;
export type WalletMockScenario = (typeof WALLET_MOCK_SCENARIOS)[number];

export const WALLET_MOCK_LABELS: Record<WalletMockScenario, string> = {
  running: 'דיל פעיל',
  redeem: 'סגירת דיל',
  ended: 'בין דילים',
  before: 'לפני תשלום',
};

export function walletMockEnabled(): boolean {
  return process.env.NODE_ENV !== 'production';
}

export function parseWalletMock(value: string | null | undefined): WalletMockScenario | null {
  if (!walletMockEnabled() || !value) return null;
  return (WALLET_MOCK_SCENARIOS as readonly string[]).includes(value)
    ? (value as WalletMockScenario)
    : 'running';
}

const DAY_NAMES = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const LAST_WEEK_MINUTES = [190, 150, 210, 120, 175, 240, 0];

function daysAgoIso(days: number): string {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - days);
  return date.toISOString();
}

function mockWeek(withMinutes: boolean): WeekDay[] {
  return DAY_NAMES.map((dayName, index) => ({
    dayName,
    date: daysAgoIso(7 - index),
    status: withMinutes ? 'success' : 'future',
    coinsEarned: 0,
    screenTimeUsed: withMinutes ? LAST_WEEK_MINUTES[index] / 60 : 0,
    screenTimeMinutes: withMinutes ? LAST_WEEK_MINUTES[index] : 0,
    screenTimeGoal: 3,
    isRedemptionDay: index === 6,
  }));
}

export function walletMockState(scenario: WalletMockScenario): {
  dashboardData: DashboardState;
  challengeEnabled: boolean;
  noChallengeExists: boolean;
} {
  const startDaysAgo = scenario === 'redeem' ? 7 : 2;
  const dealActive = scenario === 'running' || scenario === 'redeem';
  const dashboardData: DashboardState = {
    parent: { name: 'דנה', id: 'mock-parent', googleAuth: {}, profilePicture: '', gender: 'female' },
    child: {
      name: PLACEHOLDER_CHILD.name,
      id: 'mock-child',
      profilePicture: '',
      gender: PLACEHOLDER_CHILD.gender,
      cashBalance: scenario === 'before' ? 0 : 84,
      earnsBalance: scenario === 'before' ? 0 : 36,
      shareCardUrl: null,
    },
    challenge: {
      selectedBudget: 50,
      weeklyBudget: 50,
      dailyBudget: 10,
      dailyScreenTimeGoal: 3,
      hourlyRate: 2.5,
      targetDailyHours: 3,
      weekNumber: 3,
      startDate: daysAgoIso(startDaysAgo),
      challengeDays: 6,
      isActive: dealActive,
    },
    today: {
      date: daysAgoIso(0),
      hebrewDate: '',
      screenshotStatus: 'pending',
      screenTimeUsed: 0,
      screenTimeGoal: 3,
      coinsEarned: 0,
      coinsMaxPossible: 0,
      requiresApproval: false,
      uploadedAt: '',
      apps: [],
    },
    week: mockWeek(scenario === 'ended'),
    weeklyTotals: {
      coinsEarned: scenario === 'ended' ? 22 : 0,
      coinsMaxPossible: 50,
      redemptionDate: '',
      redemptionDay: '',
    },
    activeChallengeId: dealActive ? 'mock-challenge' : undefined,
  };
  return {
    dashboardData,
    challengeEnabled: scenario !== 'before',
    noChallengeExists: !dealActive,
  };
}
