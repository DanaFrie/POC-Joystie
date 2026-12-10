/**
 * WhatsApp share message template for child bonding link.
 * Keep in sync with `functions/src/bonding/whatsapp.ts`.
 */
export const WHATSAPP_CHILD_INVITE_TEMPLATE_HE = `{inviteVerb} אותך לג׳ויסטי!
האפליקציה שתעזור לנו להשקיע את הזמן שלנו בדברים כיפים (ופחות בפלאפון)
וגם לחסוך כסף על הדרך
מתחילים עכשיו 🎮 >>
{childUrl}`;

export const WHATSAPP_INVITE_VERB_FEMALE = 'אני מזמינה';
export const WHATSAPP_INVITE_VERB_MALE = 'אני מזמין';

/** Dori consult line — UI entry only (no WhatsApp infra). */
export const DORI_WHATSAPP_PHONE = '972552630066';
export const DORI_WHATSAPP_CONSULT_MESSAGE = 'היי ג׳ויסטי, אני אשמח להתייעץ איתכם';
/** Deal-setup ending and the Dori group mail. Keep in sync with functions/src/mail/sendLifecycle.ts. */
export const DORI_WHATSAPP_GROUP_MESSAGE =
  'היי דורי, פתחנו דיל בג׳ויסטי. תפתח לנו קבוצה יחד?';
export const DORI_WHATSAPP_CONSULT_MESSAGE_EN = "Hi Joystie, I'd like to get an advice";

/** wa.me base — desktop web handoff; mobile uses `whatsapp://send` in-app. */
export const WHATSAPP_SHARE_BASE_URL = 'https://wa.me/';

/** Native composer — mobile Safari (no wa.me redirect). */
export const WHATSAPP_NATIVE_SEND_SCHEME = 'whatsapp://send' as const;

export function resolveWhatsAppInviteVerb(
  parentGender?: 'female' | 'male' | null
): string {
  return parentGender === 'female'
    ? WHATSAPP_INVITE_VERB_FEMALE
    : WHATSAPP_INVITE_VERB_MALE;
}

/** Plain https URL on its own line — no bidi marks (WhatsApp ignores those for link detection). */
export function formatChildUrlForMessaging(childUrl: string): string {
  return childUrl.trim();
}
