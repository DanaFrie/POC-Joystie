import { defineSecret } from 'firebase-functions/params';

export const cardcomTerminal = defineSecret('CARDCOM_TERMINAL_NUMBER');
export const cardcomApiName = defineSecret('CARDCOM_API_NAME');
export const cardcomApiPassword = defineSecret('CARDCOM_API_PASSWORD');
export const baseUrlSecret = defineSecret('SERVICE_FUNCTION_BASE_URL');
/**
 * TODO(code-review): Ask CardCom "Is this terminal מסוף הוראת קבע?"
 * If yes, set CARDCOM_RECURRING_TERMINAL to true. That only marks the monthly
 * token charge so the slip can say הוראת קבע and card-replacement files
 * (מוחלפים) can work. It does not create a standing order in CardCom.
 * If the terminal is a normal no-CVV terminal, leave the secret false.
 */
export const cardcomRecurringTerminal = defineSecret('CARDCOM_RECURRING_TERMINAL');

export const cardcomSecrets = [
  cardcomTerminal,
  cardcomApiName,
  cardcomApiPassword,
  baseUrlSecret,
] as const;

export function getCreds() {
  return {
    terminalNumber: Number(cardcomTerminal.value()),
    apiName: cardcomApiName.value(),
    apiPassword: cardcomApiPassword.value() || undefined,
  };
}

export function recurringTerminalEnabled(): boolean {
  return cardcomRecurringTerminal.value().trim().toLowerCase() === 'true';
}

export function getBaseUrl(): string {
  let raw = (baseUrlSecret.value() || 'https://joystie.com').trim().replace(/\/$/, '');
  if (!/^https?:\/\//i.test(raw)) {
    raw = `https://${raw}`;
  }
  return raw;
}

/**
 * URL sent to Cardcom on each checkout. Host is SERVICE_FUNCTION_BASE_URL
 * (joystie.com or intgr.joystie.com), never the Cloud Functions project host.
 * `src/app/api/cardcom/webhook` forwards the POST to `cardcomWebhook`.
 */
export function getCardcomWebhookUrl(): string {
  return `${getBaseUrl()}/api/cardcom/webhook`;
}
