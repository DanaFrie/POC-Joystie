'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { DisappointedDoriNotice } from '@/components/onboarding/game/DisappointedDoriNotice';
import { SignupWhatsAppIcon } from '@/components/onboarding/signup/SignupChildInviteIcons';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { useUserSubscription } from '@/hooks/useUserSubscription';
import {
  buyPersonalSession,
  cancelSubscription,
  createCardUpdateCheckout,
  deleteMyAccount,
  setDoriAddon,
} from '@/lib/api/billing';
import { billingCallableErrorMessage } from '@/lib/api/billingErrors';
import { signOutUser } from '@/utils/auth';
import { clearSession } from '@/utils/session';
import {
  DORI_WHATSAPP_CONSULT_MESSAGE,
  DORI_WHATSAPP_PHONE,
} from '@/constants/whatsapp';
import { openWhatsAppWithMessage } from '@/lib/share/whatsapp';

const BODY =
  'font-rubik text-[clamp(14px,2.4dvh,18px)] text-right text-[#DCE4E6]';
const SECTION_GAP = 'gap-[clamp(8px,1.8dvh,12px)]';

const PLAN_LABEL: Record<string, string> = {
  whatsapp: 'ליווי בוואטסאפ',
  personal: 'ליווי אישי',
  annual: 'מנוי שנתי',
  monthly: 'מנוי חודשי',
};

function formatWhen(iso?: string): string {
  if (!iso) return 'לא נקבע';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'לא נקבע';
  return date.toLocaleDateString('he-IL', { timeZone: 'Asia/Jerusalem' });
}

export default function ManageSubscriptionPage() {
  const router = useRouter();
  const { uid, ready } = useRequireAuth();
  const { subscription, loading } = useUserSubscription(ready ? uid : null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const status = subscription?.status ?? null;
  const paid = status === 'active' || status === 'past_due';
  const promoted = status === 'promoted';

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await action();
    } catch (err) {
      setError(billingCallableErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (!ready || loading) return null;

  const statusLabel = promoted
    ? 'קוד הטבה'
    : paid
      ? PLAN_LABEL[subscription?.plan || ''] || 'מנוי'
      : 'אין מנוי פעיל';
  const statusBody = promoted
    ? `קוד ${subscription?.promoCode || ''}. ${
        subscription?.promoExpiresOn
          ? `בתוקף עד ${subscription.promoExpiresOn}`
          : 'ללא תאריך סיום'
      }`
    : paid
      ? `חיוב הבא: ${formatWhen(subscription?.nextChargeAt)}${
          subscription?.amountShekels ? ` · ₪${subscription.amountShekels}` : ''
        }${subscription?.cardLast4 ? ` · כרטיס ${subscription.cardLast4}` : ''}${
          subscription?.cancelAtPeriodEnd ? ' · הביטול ייכנס לתוקף בסוף החודש ששולם' : ''
        }`
      : null;

  return (
    <div
      dir="rtl"
      aria-label="ניהול מנוי"
      className="v03-funnel-root m-screen-enter fixed inset-0 flex h-dvh flex-col overflow-hidden overscroll-none bg-v03-green-900 text-white"
    >
      <div
        className="pointer-events-none absolute left-0 top-0 z-[2] w-[375px] origin-top-left"
        style={{ transform: 'scale(calc(100vw / 375px))' }}
      >
        <button
          type="button"
          aria-label="חזרה"
          onClick={() => router.back()}
          className="pointer-events-auto absolute right-6 top-[clamp(40px,7dvh,58.5px)] flex size-6 items-center justify-center text-white before:absolute before:-inset-[10px] before:content-['']"
        >
          <span
            aria-hidden
            className="absolute"
            style={{ inset: 'calc((24px - 44px / (100vw / 375px)) / 2)' }}
          />
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path
              d="M9 6l6 6-6 6"
              stroke="white"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <h1 className="pointer-events-none mt-[clamp(40px,8dvh,91px)] w-[375px] text-center font-rubik text-[clamp(32px,5.5dvh,40px)] font-bold leading-[1.1] tracking-[-1.2px] text-white">
          ניהול מנוי
        </h1>
      </div>

      <div className={`mx-auto flex min-h-0 w-[327px] max-w-[calc(100%-48px)] flex-1 flex-col ${SECTION_GAP}`}>
        <div
          className="shrink-0"
          style={{
            height:
              'calc((clamp(40px, 8dvh, 91px) + 1.1 * clamp(32px, 5.5dvh, 40px)) * (100vw / 375px))',
          }}
          aria-hidden
        />

        <div className="flex flex-col rounded-2xl bg-white/[0.08] p-[clamp(12px,2dvh,16px)] gap-[clamp(8px,1.8dvh,12px)]">
          <span className="inline-flex w-fit items-center justify-center rounded-full bg-white/20 px-2 py-1.5 font-rubik text-[12px] font-bold leading-[1.1] tracking-[-0.36px] text-white">
            {statusLabel}
          </span>
          {statusBody ? <p className={BODY}>{statusBody}</p> : null}
          {status === 'past_due' ? (
            <p className="text-right font-rubik text-[clamp(14px,2.4dvh,18px)] text-red-300">
              החיוב האחרון נכשל. ננסה שוב בימים הקרובים.
            </p>
          ) : null}
          {error ? (
            <p className="text-right font-rubik text-[clamp(14px,2.4dvh,18px)] text-red-300">{error}</p>
          ) : null}
          {message ? <p className={`${BODY}`}>{message}</p> : null}
        </div>

        {paid ? (
          <div className={`flex flex-col ${SECTION_GAP}`}>
            <button
              type="button"
              disabled={busy || subscription?.cancelAtPeriodEnd}
              className="rounded-2xl bg-white/10 px-4 py-3 text-[16px] font-bold disabled:opacity-40"
              onClick={() =>
                void run(async () => {
                  await cancelSubscription();
                  setMessage('המנוי יבוטל בסוף החודש ששולם. אין דמי ביטול.');
                })
              }
            >
              ביטול מנוי
            </button>
            <button
              type="button"
              disabled={busy}
              className="rounded-2xl bg-white/10 px-4 py-3 text-[16px] font-bold disabled:opacity-40"
              onClick={() =>
                void run(async () => {
                  const { checkoutUrl } = await createCardUpdateCheckout();
                  window.location.href = checkoutUrl;
                })
              }
            >
              עדכון כרטיס
            </button>
            <button
              type="button"
              disabled={busy}
              className="rounded-2xl bg-white/10 px-4 py-3 text-[16px] font-bold disabled:opacity-40"
              onClick={() =>
                void run(async () => {
                  const next = !subscription?.doriAddon;
                  await setDoriAddon(next);
                  setMessage(next ? 'דורי יתווסף לחיוב הבא, ₪40.' : 'דורי יוסר מהחיוב הבא.');
                })
              }
            >
              {subscription?.doriAddon ? 'הסרת דורי מהחיוב הבא' : 'המשך עם דורי, ₪40 לחודש'}
            </button>
            <button
              type="button"
              disabled={busy}
              className="rounded-2xl bg-white/10 px-4 py-3 text-[16px] font-bold disabled:opacity-40"
              onClick={() =>
                void run(async () => {
                  const result = await buyPersonalSession();
                  if (!result.charged) {
                    setMessage('נשמרה פגישה מהמכסה החודשית.');
                    return;
                  }
                  window.location.href = result.checkoutUrl;
                })
              }
            >
              פגישה אישית
            </button>
          </div>
        ) : null}

        <div
          className="mt-auto w-full shrink-0"
          style={{
            paddingBottom: 'calc(clamp(12px, 3dvh, 32px) + env(safe-area-inset-bottom))',
          }}
        >
          <button
            type="button"
            disabled={busy}
            className="min-h-11 w-full rounded-v03-button border border-red-300/40 font-simpler text-[16px] font-bold text-red-200 disabled:opacity-40"
            style={{ minHeight: 44 }}
            onClick={() => setDeleteOpen(true)}
          >
            מחיקת חשבון
          </button>
        </div>
      </div>
      {deleteOpen ? (
        <DisappointedDoriNotice
          detail="מחיקת החשבון מעבירה את כל הנתונים לארכיון."
          title="בטוחים שרוצים לעזוב?"
          primaryLabel="בטוחים"
          primaryBusy={busy}
          onPrimary={() =>
            void (async () => {
              setBusy(true);
              setError(null);
              setMessage(null);
              try {
                await deleteMyAccount();
                try {
                  await signOutUser();
                } catch {
                  /* Auth user is already deleted. */
                }
                clearSession();
                router.replace('/');
              } catch (err) {
                setError(billingCallableErrorMessage(err));
                setDeleteOpen(false);
              } finally {
                setBusy(false);
              }
            })()
          }
          secondaryLabel="כן, בואו נדבר בוואטספ"
          secondaryIcon={<SignupWhatsAppIcon />}
          onSecondary={() =>
            openWhatsAppWithMessage(DORI_WHATSAPP_CONSULT_MESSAGE, DORI_WHATSAPP_PHONE)
          }
          onClose={() => {
            if (busy) return;
            setDeleteOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}
