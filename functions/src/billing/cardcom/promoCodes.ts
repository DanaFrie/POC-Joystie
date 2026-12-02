import { jerusalemDayString } from './pricing';

/**
 * Promotion codes. Add a row here to let a parent open the app without a card.
 * `expiresOn` is a Jerusalem calendar day `YYYY-MM-DD`. Null means no end date.
 * Changing this list does not move an end date already copied onto a parent.
 */
export type PromoCodeEntry = {
  code: string;
  expiresOn: string | null;
};

export const PROMO_CODES: readonly PromoCodeEntry[] = [
  { code: 'JOYDORI', expiresOn: null }
];
export function findPromoCode(raw: unknown, at = new Date()): PromoCodeEntry | null {
  const code = String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  if (!code || code.length > 40) return null;
  const entry = PROMO_CODES.find((item) => item.code.trim().toUpperCase() === code);
  if (!entry) return null;
  if (entry.expiresOn && jerusalemDayString(at) >= entry.expiresOn) return null;
  return { code: entry.code.trim().toUpperCase(), expiresOn: entry.expiresOn };
}
