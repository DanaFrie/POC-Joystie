/** Temp UX review funnel — Figma Screen 802→833 (15121:50593…50622). Not production. */

export const TEMP_DEAL_SETUP_ASSETS = {
  introBg: '/deals/intro-bg.webp',
  timelineDot: '/deals/timeline-dot.svg',
  timelineLine: '/deals/timeline-line.svg',
  clock: '/deals/clock.webp',
  chart: '/deals/chart.webp',
  coins: '/deals/coins.webp',
  phone: '/deals/phone.webp',
  check: '/deals/check.svg',
  circleQuestion: '/deals/circle-question-mark.svg',
  dealJar: '/deals/deal-jar.webp',
  dealDori: '/deals/deal-dori.webp',
  dealTimer: '/deals/redeem-phone-timer.webp',
  waDori: '/deals/wa-hero.webp',
  waPhone: '/deals/wa-phone.webp',
  waSkipDori: '/deals/wa-skip-dori.webp',
  whatsappIcon: '/onboarding/signup/invite/whatsapp.png',
  dealCreatedCheck: '/deals/deal-created-check.svg',
} as const;

export const TEMP_DEAL_CHILD_NAME = 'יואב';

export const TEMP_DEAL_WEEK_LABEL = '12-19 באוגוסט';

export const TEMP_DEAL_SETUP_STEPS = [
  {
    id: 'intro',
    figma: '15121:50616',
    name: 'Screen 802',
  },
  {
    id: 'current-hours',
    figma: '15121:50597',
    name: 'Screen 794',
  },
  {
    id: 'target-hours',
    figma: '15121:50595',
    name: 'Screen 795',
  },
  {
    id: 'celebrate',
    figma: '15121:50587',
    name: 'Screen 804',
  },
  {
    id: 'budget',
    figma: '15121:50590',
    name: 'Screen 796',
  },
  {
    id: 'hourly-rate',
    figma: '15121:50599',
    name: 'Screen 797',
  },
  {
    id: 'wait-preview',
    figma: '15121:50614',
    name: 'Screen 824',
  },
  {
    id: 'deal-preview',
    figma: '15121:50613',
    name: 'Screen 823',
  },
  {
    id: 'wait-create',
    figma: '15121:50619',
    name: 'Screen 829',
  },
  {
    id: 'deal-created',
    figma: '15121:50620',
    name: 'Screen 830',
  },
  {
    id: 'whatsapp',
    figma: '15121:50621',
    name: 'Screen 832',
  },
] as const;

export type TempDealSetupStepId = (typeof TEMP_DEAL_SETUP_STEPS)[number]['id'];
