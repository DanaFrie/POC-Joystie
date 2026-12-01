/** Temp UX review — parent deal redeem. Figma Closing-a-deal parent row. Not production. */

export const TEMP_DEAL_REDEEM_ASSETS = {
  doriPlaystation: '/deals/dori-playstation.webp',
  progressRing: '/deals/redeem-progress-ring.svg',
  close: '/deals/redeem-close.svg',
  check: '/deals/redeem-check.svg',
  /** Teal success check — celebrations / finals. */
  checkTeal: '/deals/redeem-check-teal.svg',
  edit: '/deals/redeem-edit.svg',
  dealJar: '/deals/deal-jar.webp',
  dealDori: '/deals/deal-dori.webp',
  dealTimer: '/deals/redeem-phone-timer.webp',
  /** Cash request wallet (Figma 15282:76693). */
  cashWallet: '/deals/redeem-cash-wallet.webp',
  /** Frosted check — hours celebration (Figma 15282:76696). Same pixels as deal-setup. */
  celebrateCheck: '/deals/check.svg',
} as const;

/** PlayStation goal snapshot on the savings reveal (Figma 15282:76694). */
export const TEMP_DEAL_REDEEM_SAVED_LABEL = '39.2';
export const TEMP_DEAL_REDEEM_GOAL_LABEL = '2,000';
/** Screen-time win copy (Figma 15282:76696). */
export const TEMP_DEAL_REDEEM_HOURS_SAVED = '7.2';

/**
 * Parent closing-deal sequence.
 * After savings (76694): cash confirm → glow → hours → running deal.
 * `?cash=1` skips savings and starts that tail at cash-confirm.
 * 76695 is a glow beat — the "יעד מעולה" copy in that component is hidden.
 */
export const TEMP_DEAL_REDEEM_STEPS = [
  { id: 'wait-enter', figma: '15282:76702', name: 'Screen 860' },
  { id: 'snake-invite', figma: '15282:76703', name: 'Screen 858' },
  { id: 'wait-ready', figma: '15282:76704', name: 'Screen 865' },
  /** 76705 score 5 · 76706 score 6 — same court, flipped active snake. */
  { id: 'game', figma: '15282:76705', name: 'Screen 861/864' },
  { id: 'wait-discover', figma: '15282:76730', name: 'Screen 876' },
  { id: 'wait-payout', figma: '15282:76729', name: 'Screen 851' },
  { id: 'savings', figma: '15282:76694', name: 'Screen 869' },
  { id: 'cash-confirm', figma: '15282:76693', name: 'Screen 845' },
  { id: 'celebrate-goal', figma: '15282:76695', name: 'Screen 854' },
  { id: 'celebrate-hours', figma: '15282:76696', name: 'Screen 855' },
  { id: 'deal-running', figma: '15282:76697', name: 'Screen 853' },
] as const;

export type TempDealRedeemStepId = (typeof TEMP_DEAL_REDEEM_STEPS)[number]['id'];
