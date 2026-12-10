/** Child deal-redeem assets and step ids (Figma 15282:76707 → finals). */

export const CHILD_DEAL_REDEEM_ASSETS = {
  /** Hills/flag only — no baked UI or status chrome. */
  introBg: '/deals/intro-bg.webp',
  connector: '/deals/redeem-connector.svg',
  doriGame: '/deals/redeem-dori-game.webp',
  doriWin: '/deals/redeem-dori-win.webp',
  winCheck: '/deals/redeem-check.svg',
  /** Teal success check — finals 15391:94792 / 15282:76728. */
  finalCheck: '/deals/redeem-check-teal.svg',
  chestHero: '/deals/redeem-chest-hero.webp',
  doriCash: '/deals/redeem-dori-cash.webp',
  doriSavings: '/deals/redeem-dori-savings.webp',
  doriPeek: '/deals/redeem-dori-peek.webp',
  /** Standing Dori — zero-ILS final (15391:94792). */
  doriFinalZero: '/deals/redeem-dori-zero.webp',
  /** Dori + bag — above-zero final (15282:76728). */
  doriFinalPositive: '/deals/redeem-dori-final-bag.webp',
  /** Same asset as deal-setup badge (`deal-jar.webp`) — tight crop, reads larger. */
  jar: '/deals/deal-jar.webp',
  mysteryQ: '/deals/redeem-mystery-q.svg',
  phoneTimer: '/deals/redeem-phone-timer.webp',
  cardDivider: '/deals/redeem-card-divider.svg',
  wallet: '/deals/redeem-wallet.webp',
  savingsRing: '/deals/redeem-savings-ring.svg',
  /** Coin traveling the savings ring. Figma 15391:94791. */
  savingsCoin: '/deals/savings-coin.gif',
  arrowUp: '/deals/redeem-arrow-up.svg',
  arrowDown: '/deals/redeem-arrow-down.svg',
  arrowLeft: '/deals/redeem-arrow-left.svg',
  arrowRight: '/deals/redeem-arrow-right.svg',
} as const;

export const CHILD_DEAL_REDEEM_CHILD_NAME = 'יואב';
export const CHILD_DEAL_REDEEM_PARENT_LABEL = 'אבא';
/** Admin preview goal. The live goal still comes from /ops. */
export const REDEEM_PREVIEW_GOAL_NAME = 'פלייסטיישן';
export const REDEEM_PREVIEW_GOAL_AMOUNT = 200;
/** Positive path demo amount. Zero path: `?zero=1` → 0. */
export const CHILD_DEAL_REDEEM_AMOUNT = 39.2;
export const CHILD_DEAL_REDEEM_GOAL_LABEL = 'בחירת מטרה';
export const CHILD_DEAL_REDEEM_SCREEN_HOURS = '1:34';
/** Zero-ILS jar reveal (Figma 15391:94789). */
export const CHILD_DEAL_REDEEM_SCREEN_HOURS_ZERO = '3:22';
export const CHILD_DEAL_REDEEM_SAVED_HOURS = 8;

export const CHILD_DEAL_REDEEM_STEPS = [
  { id: 'roadmap', figma: '15282:76707', name: 'Screen 843' },
  { id: 'stage1-intro', figma: '15282:76708', name: 'Screen 834' },
  { id: 'snake-invite', figma: '15282:76709', name: 'Screen 835' },
  { id: 'waiting', figma: '15282:76710', name: 'Screen 866' },
  { id: 'game', figma: '15282:76712', name: 'Screen 836' },
  /** Parent turn is a sub-state of `game` (Figma 15282:76713 Screen 863). */
  { id: 'win', figma: '15282:76714', name: 'Screen 839' },
  { id: 'stage2-intro', figma: '15282:76715', name: 'Screen 840' },
  /** 76716→76718 / zero 94790→94789 — two cards reveal via tap phases. */
  { id: 'jar-reveal', figma: '15282:76718', name: 'Screen 838' },
  { id: 'stage3-intro', figma: '15282:76719', name: 'Screen 849' },
  { id: 'payout', figma: '15282:76720', name: 'Screen 842' },
  { id: 'cash-waiting', figma: 'cash-waiting', name: 'Cash waiting' },
  { id: 'savings', figma: '15391:94791', name: 'Screen 907' },
  /** Video 15282:76727, then bucket still 15282:76728. Zero 15391:94792 keeps the clip. */
  { id: 'final', figma: '15282:76728', name: 'Deal closed' },
] as const;

export type ChildDealRedeemStepId = (typeof CHILD_DEAL_REDEEM_STEPS)[number]['id'];
