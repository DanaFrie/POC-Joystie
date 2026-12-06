// Firestore data types - matching the database schema

/** Age, name, gender + daily screen time from parent onboarding (no children collection yet). */
export type UserKidAgeScreenTime = {
  name?: string;
  age: string;
  gender?: 'boy' | 'girl';
  /** Phone the parent picked in onboarding. */
  deviceType?: 'ios' | 'android';
  /** Set only when the parent entered hours. Onboarding does not invent this. */
  dailyScreenTimeHours?: number;
};

export type SubscriptionStatus =
  | 'freemium'
  | 'checkout_pending'
  | 'trialing'
  | 'payment_failed'
  | 'active'
  | 'past_due'
  | 'promoted'
  | 'expired'
  | 'canceled';

export type SubscriptionPlanId = 'whatsapp' | 'personal' | 'annual' | 'monthly';

export type FirestoreUserSubscription = {
  provider: 'cardcom' | 'none';
  status: SubscriptionStatus;
  plan?: SubscriptionPlanId;
  /** Legacy 30-day card trial. New checkouts do not set this. */
  trialEndsAt?: string;
  startedAt?: string;
  currentPeriodEnd?: string;
  nextChargeAt?: string;
  cancelAtPeriodEnd?: boolean;
  doriAddon?: boolean;
  failedAttempts?: number;
  sessionsIncluded?: number;
  sessionsUsed?: number;
  amountShekels?: number;
  promoCode?: string;
  promoRedeemedAt?: string;
  /** Jerusalem calendar day `YYYY-MM-DD`, or null when the code has no end date. */
  promoExpiresOn?: string | null;
  lowProfileId?: string;
  returnValue?: string;
  cardcomVerifiedAt?: string;
  /** True after webhook stored token in `billing_tokens/{uid}` (server-only). */
  hasStoredToken?: boolean;
  /** Last 4 digits for UI — not the charge token. */
  cardLast4?: string;
  lastError?: string;
  updatedAt?: string;
};

/** Server-only — written by `cardcomWebhook`; use Admin SDK / Cloud Functions to charge. */
export type FirestoreBillingToken = {
  provider: 'cardcom';
  token: string;
  tokenExDate?: string;
  cardMonth?: number;
  cardYear?: number;
  tokenApprovalNumber?: string;
  last4?: string;
  lowProfileId?: string;
  createdAt?: string;
  updatedAt?: string;
};

export interface FirestoreUser {
  id: string; // Document ID (same as Firebase Auth UID)
  email: string;
  firstName: string;
  lastName: string;
  gender: 'male' | 'female';
  kidsAges: UserKidAgeScreenTime[];
  termsAccepted: boolean;
  /** When true, parent finished onboarding and can go to dashboard. */
  onboarding?: boolean;
  signupDate: string; // ISO timestamp
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
  /** Cardcom trial / subscription — set after payment gate. */
  subscription?: FirestoreUserSubscription;
  /** Unlocks challenge flows for parent + child after successful trial checkout. */
  challengeUnlocked?: boolean;
  /** Selected / created child after onboarding completion. */
  primaryChildId?: string;
  /** Latest bonding invite id (Firestore `bonding_invites`). */
  bondingInviteId?: string;
}

export interface FirestoreChild {
  id: string; // Document ID
  parentId: string; // Reference to users collection
  name: string;
  age: string;
  gender: 'boy' | 'girl';
  /** Phone picked in onboarding. Written while `onboarding === false`, kept after it is true. */
  deviceType?: 'ios' | 'android';
  /** Screen-time app paired on the child's phone. Written by Cloud Functions. */
  screenTimeDevice?: {
    platform: 'android' | 'ios';
    pairedAt: string;
    lastSyncAt?: string;
    permissionGranted: boolean;
    tz?: string;
    appVersion?: string;
  };
  /** Kept cash from redeem. Separate from goal money. */
  cashBalance?: number;
  /** Kept goal-directed money from redeem. */
  earnsBalance?: number;
  profilePicture?: string;
  nickname?: string;
  /**
   * @deprecated v0.3 — not written; goals live on `challenge.moneyGoals`.
   * May still exist on old child docs; ignore for reads.
   */
  moneyGoals?: string[];
  /** Behavior changes from onboarding (1–2). */
  changes?: string[];
  /**
   * Per-change day checkmarks (7 days, Sun→Sat).
   * Stored as `{ days: boolean[] }[]` — Firestore rejects nested arrays.
   */
  changeDayChecks?: Array<{ days: boolean[] }>;
  /** Onboarding slider assumption — daily screen minutes for dashboard baseline. */
  baselineDailyMinutes?: number;
  /**
   * Final share selfie (agreement + selfie card). Bytes live in Storage;
   * this is the pointer for dashboard view/share.
   */
  shareCard?: {
    source: 'ai' | 'default';
    storagePath: string | null;
    /** @deprecated Permanent token URLs — cleared; use getChildShareCardAccess. */
    downloadUrl: string | null;
    createdAt: string;
  };
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

// Weekly upload data (single upload per week on redemption day)
export interface WeeklyUpload {
  screenshotUrl: string; // Screenshot URL from Firebase Storage. Empty when an operator typed the numbers.
  uploadedAt: string; // ISO timestamp
  uploadedBy: 'operator' | 'device'; // Who entered the week
  /** How the minutes were obtained. Absent on weeks saved before this field existed. */
  source?: 'manual' | 'screenshot' | 'android_usage';
  // TODO(redeemWeek): nothing writes 'approved' or 'rejected' since the parent approves in /deal-redeem,
  // so status stays 'pending' after approval and the dashboard auto-redirect replays. A server-side
  // redeemWeek function should set 'approved'; decide whether 'rejected' is still needed.
  status: 'pending' | 'approved' | 'rejected';
  /** Sunday the minutes belong to, `YYYY-MM-DD`. Set when an operator enters the week. */
  weekSunday?: string;
  // Child's self-assessment before seeing results
  childEstimate?: {
    metGoal: boolean; // Did they think they met the goal?
    estimatedEarnings: number; // How much did they think they earned?
  };
  // OCR processed data
  processedData?: {
    screenTimeMinutes: number; // Total screen time in minutes (sum of all days)
    /** Minutes per day (Hebrew day name -> minutes). From single weekly processing. */
    minutesPerDay?: Record<string, number>;
    /** Operator correction of the week's pocket money. Used instead of recomputing from the days. */
    pocketMoney?: number;
    apps?: Array<{
      name: string;
      timeUsed: number; // Minutes
      icon?: string;
    }>;
  };
  // Approval/rejection data
  approvedAt?: string; // ISO timestamp
  rejectedAt?: string; // ISO timestamp
  rejectionReason?: string;
  /** Set by image processing when manual review is needed (mismatch, all zero, etc.); reason is logged in service only */
  manualReviewRequired?: boolean;
}

/**
 * Operator tags. Stored only in `ops_tags/{parentId}`, which admin@joystie.com can read and write.
 * Pause and end are labels. They do not change the deal.
 */
export type FamilyOpsStage =
  | 'waiting_group'
  | 'waiting_child'
  | 'deal_active'
  | 'paused'
  | 'ended';

export type FamilyOpsFollowUp =
  | 'redeem_open'
  | 'needs_look'
  | 'at_risk'
  | 'child_only'
  | 'parent_only'
  | 'technical';

export type FamilyOps = {
  stage?: FamilyOpsStage;
  followUp?: FamilyOpsFollowUp;
  updatedAt?: string;
};

/** One measured Sunday kept beside `weeklyUpload` so two open weeks are not merged. */
export type OpsWeekEntry = {
  /** Screenshot was unreadable, the wrong week, or not detailed enough for Sunday-Friday. */
  needsScreenshot?: boolean;
  weeklyUpload?: WeeklyUpload;
};

/** One day's upload data – stored inside challenge.weekUploads (no separate collection) */
export interface ChallengeDayUpload {
  date: string; // DD/MM
  dayName: string;
  screenTimeUsed?: number;
  screenTimeMinutes?: number;
  screenTimeGoal?: number;
  coinsEarned?: number;
  coinsMaxPossible?: number;
  success?: boolean;
  screenshotUrl?: string;
  requiresApproval?: boolean;
  parentAction?: 'approved' | null;
  uploadedAt?: string;
  approvedAt?: string;
  apps?: Array<{ name: string; timeUsed: number; icon?: string }>;
}

export interface FirestoreChallenge {
  id: string; // Document ID
  parentId: string; // Reference to users collection
  childId: string; // Reference to children collection
  motivationReason?: 'balance' | 'education' | 'communication';
  selectedBudget: number;
  /** @deprecated v0.3 — not written on new challenges. */
  dailyBudget?: number;
  /** @deprecated v0.3 — not written on new challenges. */
  dailyScreenTimeGoal?: number;
  /** עלות. ₪ per screen hour. */
  hourlyRate?: number;
  /** Daily screen hours the parent is aiming for. */
  targetDailyHours?: number;
  /** Daily screen hours at the moment the deal was set. */
  baselineDailyHours?: number;
  /** יעד חיסכון. Empty is valid. The first goal set in /ops. */
  goalText?: string;
  /** Evaluated cost of that goal, in shekels. Complements `goalText`. */
  goalAmount?: number | null;
  /** Sunday the terms take effect. */
  effectiveFrom?: string;
  status?: 'active' | 'scheduled' | 'paused' | 'ended' | 'replaced';
  replacesDealId?: string;
  /** Child choice waiting for the parent to add the balance. */
  pendingRedeemChoice?: 'cash' | 'earn';
  badge?: {
    storagePath: string;
    createdAt: string;
  };
  /** Child money goals for this weekly deal (can change week to week). */
  moneyGoals?: string[];
  weekNumber: number;
  /** @deprecated v0.3 — not written on new challenges. */
  totalWeeks?: number;
  startDate?: string;
  challengeDays: number; // 6
  isActive: boolean;
  weekUploads?: ChallengeDayUpload[];
  /** Results — weekly OCR / settlement upload. The parent app opens /deal-redeem when status is pending. */
  weeklyUpload?: WeeklyUpload;
  /** Per-Sunday operator entries. The parent ceremony still reads `weeklyUpload` only. */
  opsWeeks?: Record<string, OpsWeekEntry>;
  /** Redemption — set when week is settled. */
  redemptionAmount?: number;
  redemptionChoice?: 'cash' | 'donation' | 'activity' | 'save';
  redeemedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FirestoreDailyUpload {
  id: string; // Document ID
  challengeId: string; // Reference to challenges collection
  parentId: string; // Reference to users collection
  childId: string; // Reference to children collection
  date: string; // Format: "DD/MM"
  dayName: string; // Hebrew day name
  screenTimeUsed: number; // שעות
  screenTimeMinutes?: number; // דקות זמן מסך (לצורך הצגה והכנסה ידנית)
  screenTimeGoal: number; // שעות
  coinsEarned: number; // שקלים
  coinsMaxPossible: number; // שקלים
  success: boolean; // האם עמד ביעד
  screenshotUrl?: string; // Screenshot URL (data URL or external URL)
  requiresApproval: boolean;
  parentAction?: 'approved' | null;
  uploadedAt: string; // ISO timestamp
  approvedAt?: string; // ISO timestamp
  apps?: Array<{
    name: string;
    timeUsed: number;
    icon?: string;
  }>;
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}
