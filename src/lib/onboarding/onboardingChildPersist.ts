import { readOnboardingChildDeviceType } from '@/lib/onboarding/childDeviceType';
import type { OnboardingChildDeviceType } from '@/lib/onboarding/childDeviceType';

/**
 * What onboarding may write onto the child.
 *
 * `onboarding === false` — the funnel is still open. Save the device. Do not
 * invent a daily screen-time baseline.
 * `onboarding === true` — the funnel is finished. Keep the device if it is
 * still missing. Screen time still comes from a real week, not from a guess.
 */
export function childPersistForOnboardingFlag(onboarding: boolean): {
  deviceType?: OnboardingChildDeviceType;
} {
  const deviceType = readOnboardingChildDeviceType() ?? undefined;

  if (onboarding === false) {
    return { deviceType };
  }

  if (onboarding === true) {
    return { deviceType };
  }

  return {};
}
