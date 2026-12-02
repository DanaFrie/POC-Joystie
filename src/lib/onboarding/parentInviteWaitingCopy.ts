import type { SignupChildInviteWaitingVariant } from '@/constants/signup-child-invite-layout';

/** Parent invite waiting headlines — single copy source for each variant. */
export function parentInviteWaitingHeadline(
  childName: string,
  variant: SignupChildInviteWaitingVariant,
  childGender: 'boy' | 'girl' = 'boy'
): string {
  const isGirl = childGender === 'girl';
  if (variant === 'doriReady') {
    return isGirl
      ? `מחכים ש${childName} תמשיך למשחק`
      : `מחכים ש${childName} ימשיך למשחק`;
  }
  if (variant === 'companionPick') {
    return isGirl
      ? `מחכים ש${childName} תעיר את דורי הדרקון`
      : `מחכים ש${childName} יעיר את דורי הדרקון`;
  }
  return isGirl
    ? `מחכים ש${childName} תפתח את הלינק`
    : `מחכים ש${childName} יפתח את הלינק`;
}

export function parentInviteWaitingAriaLabel(
  variant: SignupChildInviteWaitingVariant
): string {
  if (variant === 'doriReady') return 'ממתינים שהילד/ה ימשיך/תמשיך למשחק';
  return variant === 'companionPick'
    ? 'ממתינים שהילד/ה יעיר/תעיר את דורי הדרקון'
    : 'ממתינים לפתיחת הלינק';
}

export function inviteWaitingVariantFromProgress(progress: {
  linkOpened: boolean;
  eggComplete?: boolean;
  doriRevealed?: boolean;
}): SignupChildInviteWaitingVariant {
  if (progress.doriRevealed || progress.eggComplete) return 'doriReady';
  if (progress.linkOpened) return 'companionPick';
  return 'linkOpen';
}
