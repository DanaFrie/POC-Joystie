export type OnboardingChildDeviceType = 'ios' | 'android';

const DEVICE_TYPE_STORAGE_KEY = 'onboardingChildDeviceType';

export function setOnboardingChildDeviceType(value: OnboardingChildDeviceType) {
  sessionStorage.setItem(DEVICE_TYPE_STORAGE_KEY, value);
}

export function getOnboardingChildDeviceType(): OnboardingChildDeviceType {
  return readOnboardingChildDeviceType() ?? 'android';
}

/** The device the parent picked. Null until that step saves it. */
export function readOnboardingChildDeviceType(): OnboardingChildDeviceType | null {
  if (typeof window === 'undefined') return null;
  const value = sessionStorage.getItem(DEVICE_TYPE_STORAGE_KEY);
  if (value === 'ios' || value === 'android') return value;
  return null;
}
