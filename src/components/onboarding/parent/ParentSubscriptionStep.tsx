'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { OnboardingLazyImage } from '@/components/onboarding/OnboardingLazyImage';
import { FunnelStepRoot } from '@/components/ui/funnel-layout';
import { ONBOARDING_PARENT_SUBSCRIPTION_HERO_IMAGE } from '@/constants/onboarding-figma';
import {
  ONBOARDING_SUBSCRIPTION_PLAN_CARDS,
  SUBSCRIPTION_PLAN_CHECK,
  SUBSCRIPTION_SCREEN_BG,
  type OnboardingSubscriptionPlan,
} from '@/constants/onboarding-subscription-layout';

const HEADLINE = 'הצטרפו למשפחות שכבר מנהלות את המסכים נכון';
const CTA_LABEL = 'מתחילים עם ג׳ויסטי';
const MENTOR_PORTRAIT = '/landing/about/meir-portrait.webp';

type ParentSubscriptionStepProps = {
  selectedPlan: OnboardingSubscriptionPlan | null;
  onPlanChange: (plan: OnboardingSubscriptionPlan) => void;
  onContinue?: (plan: OnboardingSubscriptionPlan) => void;
  onClose?: () => void;
  preview?: boolean;
  promoError?: string | null;
  onRedeemPromo?: (code: string) => Promise<void> | void;
  /**
   * Dashboard gate: lay the stack out in the real 100dvh viewport.
   * Onboarding keeps the scaled 812 canvas.
   */
  fitScreen?: boolean;
};

function activePlan(selected: OnboardingSubscriptionPlan | null): OnboardingSubscriptionPlan {
  return selected === 'personal' ? 'personal' : 'whatsapp';
}

export function ParentSubscriptionStep({
  selectedPlan,
  onPlanChange,
  onContinue,
  onClose,
  preview = false,
  promoError = null,
  onRedeemPromo,
  fitScreen = false,
}: ParentSubscriptionStepProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Partial<Record<OnboardingSubscriptionPlan, HTMLElement>>>({});
  const centeringRef = useRef(false);
  const [promoOpen, setPromoOpen] = useState(false);
  const [promoCode, setPromoCode] = useState('');
  const promoInputRef = useRef<HTMLInputElement>(null);
  const [promoBusy, setPromoBusy] = useState(false);
  const [mentorOpen, setMentorOpen] = useState(false);
  const shown = activePlan(selectedPlan);

  useEffect(() => {
    if (!promoOpen) return;
    promoInputRef.current?.focus();
  }, [promoOpen]);

  const centerPlan = (plan: OnboardingSubscriptionPlan, behavior: ScrollBehavior) => {
    const root = scrollerRef.current;
    const card = cardRefs.current[plan];
    if (!root || !card) return;
    const cardLeft = card.offsetLeft;
    const left = cardLeft - (root.clientWidth - card.offsetWidth) / 2;
    centeringRef.current = true;
    root.scrollTo({ left: Math.max(0, left), behavior });
    window.setTimeout(() => {
      centeringRef.current = false;
    }, behavior === 'smooth' ? 480 : 0);
  };

  useLayoutEffect(() => {
    const plan = activePlan(selectedPlan);
    centerPlan(plan, 'auto');
    if (selectedPlan == null) onPlanChange(plan);
    // Center the opening card once. Later swipes update the plan themselves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const nearestPlan = (): OnboardingSubscriptionPlan => {
    const root = scrollerRef.current;
    if (!root) return 'whatsapp';
    const mid = root.scrollLeft + root.clientWidth / 2;
    let best: OnboardingSubscriptionPlan = 'whatsapp';
    let bestDist = Number.POSITIVE_INFINITY;
    for (const card of ONBOARDING_SUBSCRIPTION_PLAN_CARDS) {
      const el = cardRefs.current[card.id];
      if (!el) continue;
      const center = el.offsetLeft + el.offsetWidth / 2;
      const dist = Math.abs(center - mid);
      if (dist < bestDist) {
        bestDist = dist;
        best = card.id;
      }
    }
    return best;
  };

  return (
    <FunnelStepRoot
      fillViewport={!fitScreen}
      aria-label="בחירת מנוי"
      className={fitScreen ? 'flex h-full min-h-0 w-full flex-col overflow-hidden' : undefined}
      style={{ background: SUBSCRIPTION_SCREEN_BG }}
    >
      <div className="relative flex h-full min-h-0 w-full flex-col">
        <OnboardingLazyImage
          src={ONBOARDING_PARENT_SUBSCRIPTION_HERO_IMAGE}
          alt=""
          priority
          className="pointer-events-none absolute inset-x-0 top-0 h-[72%] w-full object-cover object-[center_20%]"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(5,22,26,0.15) 0%, rgba(5,22,26,0.05) 28%, rgba(5,22,26,0.72) 62%, #05161a 78%)',
          }}
          aria-hidden
        />

        <div className="v03-scroll-hidden relative z-[1] flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-y-contain">
          <div className="mx-auto flex w-full max-w-[375px] flex-col pb-[max(16px,env(safe-area-inset-bottom))]">
            <div
              className="relative"
              style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}
            >
              <div
                className="pointer-events-none absolute inset-x-0 flex justify-center"
                style={{ top: 'max(12px, env(safe-area-inset-top))' }}
              >
                <img
                  src="/onboarding/parent/subscription-wordmark.svg"
                  alt=""
                  width={86}
                  height={43}
                />
              </div>
              <div dir="ltr" className="relative flex items-center px-[13px]">
                {onClose ? (
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="סגירה"
                    className="flex size-9 items-center justify-center rounded-full bg-white/30 p-1.5 backdrop-blur-[10px]"
                  >
                    <img
                      src="/onboarding/parent/subscription-icon-close.svg"
                      alt=""
                      width={24}
                      height={24}
                    />
                  </button>
                ) : null}
              </div>
            </div>

            <h1
              id="subscription-gate-title"
              className="mx-auto mt-3 w-[332px] max-w-[calc(100%-32px)] text-center font-rubik text-[28px] font-semibold leading-[1.1] tracking-[-0.84px] text-white"
              style={{ textShadow: '0px 0px 10px rgba(0, 0, 0, 0.30)' }}
            >
              {HEADLINE}
            </h1>

            <div
              ref={scrollerRef}
              dir="ltr"
              className="v03-scroll-hidden relative mt-4 flex w-full snap-x snap-mandatory items-center gap-3 overflow-x-auto overscroll-x-contain px-9 pb-1"
              onScroll={() => {
                if (centeringRef.current) return;
                const plan = nearestPlan();
                if (plan !== shown) onPlanChange(plan);
              }}
            >
              {ONBOARDING_SUBSCRIPTION_PLAN_CARDS.map((card) => {
                const focused = shown === card.id;
                return (
                  <article
                    key={card.id}
                    ref={(node) => {
                      if (node) cardRefs.current[card.id] = node;
                    }}
                    dir="rtl"
                    className="relative flex w-[min(301px,calc(100%+72px-40px))] shrink-0 snap-center flex-col justify-between overflow-hidden rounded-[27px] border border-[#f0f0f0] bg-[rgba(137,137,137,0.2)] px-[18px] pb-5 pt-10 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.04)] backdrop-blur-[25px] transition-transform duration-300"
                    style={{
                      minHeight: focused ? 464 : 400,
                      transform: focused ? 'none' : 'scale(0.9)',
                      transformOrigin: card.id === 'personal' ? 'right center' : 'left center',
                    }}
                  >
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(5,22,26,0.05) 0%, rgba(5,22,26,0.45) 55%, rgba(5,22,26,0.82) 100%)',
                      }}
                      aria-hidden
                    />
                    <div
                      className={`absolute left-1/2 top-0 flex h-[25px] -translate-x-1/2 items-center gap-1 rounded-b-[14px] py-[5px] pl-4 pr-[18px] ${
                        card.badgeTone === 'value' ? 'bg-white text-[#05161a]' : 'bg-[#05161a] text-white'
                      }`}
                    >
                      <span className="font-rubik text-[12px] font-semibold leading-[1.1] tracking-[-0.36px]">
                        {card.badge}
                      </span>
                      <img src={card.badgeIcon} alt="" width={16} height={16} />
                    </div>

                    <div className="relative flex flex-col gap-5">
                      <div className="flex flex-col items-center gap-2">
                        <h2 className="w-full text-center font-rubik text-[26px] font-extrabold leading-[1.1] tracking-[-0.78px] text-white">
                          {card.title}
                        </h2>
                        <div className="flex h-[25px] max-w-full items-center gap-1.5 rounded-full bg-white/15 px-3 text-center font-rubik text-[12px] leading-[1.1] tracking-[-0.36px] text-white">
                          <span className="whitespace-nowrap">
                            <span className="font-semibold">{card.priceAmount} </span>
                            <span className="font-normal">{card.pricePeriod}</span>
                          </span>
                          <span className="h-[13px] w-px shrink-0 bg-white/80" aria-hidden />
                          <span className="whitespace-nowrap font-normal">
                            לאחר מכן <span className="font-bold">{card.laterAmount}</span> לחודש
                          </span>
                        </div>
                      </div>
                      <div className="h-px w-full bg-white/35" />
                      <ul className="flex flex-col gap-4">
                        {card.features.map((feature) => (
                          <li key={feature.label} className="flex items-start gap-3">
                            <img
                              src={feature.icon}
                              alt=""
                              width={20}
                              height={20}
                              className="mt-0.5 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-right font-rubik text-[16px] font-normal leading-[1.28] tracking-[-0.32px] text-white">
                                {feature.label}
                              </p>
                              {feature.mentorLink ? (
                                <button
                                  type="button"
                                  onClick={() => setMentorOpen(true)}
                                  className="mt-1.5 inline-flex items-center gap-2 text-right font-rubik text-[16px] font-normal leading-[1.28] tracking-[-0.32px] text-white underline"
                                >
                                  הכירו את המלווה שלכם
                                  <span className="flex size-5 items-center justify-center rounded-full bg-white/20">
                                    <img
                                      src="/onboarding/parent/subscription-icon-chevron-sm.svg"
                                      alt=""
                                      width={5}
                                      height={8}
                                    />
                                  </span>
                                </button>
                              ) : null}
                            </div>
                            <img
                              src={SUBSCRIPTION_PLAN_CHECK}
                              alt=""
                              width={18}
                              height={18}
                              className="mt-0.5 shrink-0"
                            />
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="relative mt-4 flex flex-col items-center gap-1.5">
                      <button
                        type="button"
                        disabled={preview}
                        onClick={() => {
                          onPlanChange(card.id);
                          onContinue?.(card.id);
                        }}
                        className="flex h-12 w-full items-center justify-center rounded-[18px] bg-[#00FFB3] font-rubik text-[16px] font-bold leading-[1.28] tracking-[-0.32px] text-[#092125] shadow-[2px_2px_20px_rgba(109,109,109,0.15)] disabled:opacity-50"
                      >
                        {CTA_LABEL}
                      </button>
                      <p className="w-full text-center font-rubik text-[13px] font-normal leading-[1.28] tracking-[-0.26px] text-[#abbec3]">
                        {card.disclaimer}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="mx-auto mt-3 flex w-[301px] max-w-[calc(100%-48px)] flex-col items-center gap-3.5">
              {promoOpen ? (
                <form
                  className="flex w-full flex-col gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (preview || promoBusy || !onRedeemPromo || !promoCode.trim()) return;
                    setPromoBusy(true);
                    void Promise.resolve(onRedeemPromo(promoCode.trim())).finally(() =>
                      setPromoBusy(false)
                    );
                  }}
                >
                  <div className="flex w-full gap-2">
                    <input
                      ref={promoInputRef}
                      id="promo-code"
                      value={promoCode}
                      disabled={preview || promoBusy}
                      onChange={(event) => setPromoCode(event.target.value)}
                      autoComplete="off"
                      aria-label="קוד קופון"
                      placeholder="קוד קופון"
                      className="min-w-0 flex-1 rounded-2xl border border-white/20 bg-white/10 px-3 py-2 text-right font-rubik text-[16px] text-white outline-none placeholder:text-white/50"
                    />
                    <button
                      type="submit"
                      disabled={preview || promoBusy || !promoCode.trim()}
                      className="shrink-0 rounded-2xl bg-white/15 px-3 font-rubik text-[14px] font-bold text-white disabled:opacity-40"
                    >
                      הפעלה
                    </button>
                  </div>
                  {promoError ? (
                    <p className="text-right font-rubik text-[13px] text-red-300" role="alert">
                      {promoError}
                    </p>
                  ) : null}
                </form>
              ) : (
                <button
                  type="button"
                  className="font-rubik text-[14px] font-normal leading-[1.28] tracking-[-0.28px] text-white underline"
                  onClick={() => setPromoOpen(true)}
                >
                  יש לכם קופון? הזינו אותו כאן
                </button>
              )}
              <div className="h-px w-[285px] max-w-full bg-white/25" />
              <div className="flex w-full items-start gap-3">
                <img
                  src="/onboarding/parent/subscription-icon-shield.svg"
                  alt=""
                  width={30}
                  height={30}
                  className="mt-0.5 shrink-0"
                />
                <div className="min-w-0 flex-1 text-right">
                  <p className="font-rubik text-[13px] font-bold tracking-[-0.26px] text-white">
                    לא קיבלתם ערך? 100% החזר כספי.
                  </p>
                  <p className="font-rubik text-[13px] font-normal leading-[1.28] tracking-[-0.26px] text-[#abbec3]">
                    התחייבות להחזר כספי מלא על החודש הראשון, בלי שאלות ובלי אותיות קטנות.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {mentorOpen ? (
          <div className="absolute inset-0 z-40" role="dialog" aria-modal="true" aria-labelledby="mentor-drawer-title">
            <button
              type="button"
              className="deal-drawer-scrim is-enter absolute inset-0 bg-black/50 backdrop-blur-[25px]"
              aria-label="סגור"
              onClick={() => setMentorOpen(false)}
            />
            <div className="deal-drawer-sheet is-enter absolute inset-x-0 bottom-0 top-[38px] flex min-h-0 flex-col justify-end">
              <div className="relative flex h-full min-h-0 w-full flex-col overflow-hidden rounded-t-[32px] border-t border-white bg-[#092125] pt-10">
                <div
                  className="pointer-events-none absolute bottom-[-40px] left-[-63px] size-[176px] rounded-full"
                  style={{ background: 'rgba(0, 231, 162, 0.55)', filter: 'blur(100px)' }}
                  aria-hidden
                />
                <button
                  type="button"
                  onClick={() => setMentorOpen(false)}
                  aria-label="סגור"
                  className="absolute left-[17px] top-3.5 z-[2]"
                >
                  <img
                    src="/onboarding/parent/subscription-drawer-close.svg"
                    alt=""
                    width={28}
                    height={28}
                  />
                </button>
                <div className="v03-scroll-hidden relative flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 pb-8">
                  <h2
                    id="mentor-drawer-title"
                    className="text-right font-rubik text-[30px] font-bold leading-[1.15] tracking-[-0.9px] text-white"
                  >
                    ליווי מקצועי בדרך שמתאימה לכם
                  </h2>
                  <div className="flex items-start gap-6 rounded-[24px] bg-white/5 px-5 py-[15px] backdrop-blur-[7.5px]">
                    <img
                      src={MENTOR_PORTRAIT}
                      alt=""
                      width={76}
                      height={76}
                      className="size-[76px] shrink-0 rounded-full object-cover"
                    />
                    <div className="min-w-0 flex-1 text-right">
                      <p className="font-rubik text-[14px] font-normal leading-[1.25] tracking-[-0.28px] text-[#abbec3]">
                        תוכניות ליווי
                      </p>
                      <p className="font-rubik text-[18px] font-bold leading-[1.2] tracking-[-0.36px] text-white">
                        בהובלת מאיר ניצן
                      </p>
                      <p className="mt-1.5 font-rubik text-[14px] font-normal leading-[1.25] tracking-[-0.28px] text-[#bcc8cb]">
                        מדריך הורים לרווחה דיגיטלית וממייסדי Joystie, שעבד עם הורים ביותר מ-<span className="font-bold">65</span> קהילות ברחבי ישראל. מתמחה בבניית הרגלי מסך בריאים וביצירת שגרה דיגיטלית שמתאימה לחיים של משפחות בעידן הנוכחי
                      </p>
                    </div>
                  </div>
                  <p className="text-right font-rubik text-[16px] font-normal leading-[1.28] tracking-[-0.32px] text-white">
                    לצד הליווי הדיגיטלי של ג׳ויסטי, אנחנו מציעים פגישות ייעוץ אישיות שיעזרו לכם
                    להתאים את השיטה לאופי, לשגרה ולאתגרים הייחודיים של המשפחה שלכם.
                  </p>
                  <p className="text-right font-rubik text-[18px] font-bold leading-[1.2] tracking-[-0.36px] text-white">
                    חודש ראשון:
                  </p>
                  <p className="text-right font-rubik text-[18px] font-bold leading-[1.2] tracking-[-0.36px] text-white">
                    חודש שני:
                  </p>
                  <p className="text-right font-rubik text-[18px] font-bold leading-[1.2] tracking-[-0.36px] text-white">
                    חודש שלישי:
                  </p>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </FunnelStepRoot>
  );
}
