export type OnboardingChildDeviceType = 'ios' | 'android';

const DEVICE_TYPE_STORAGE_KEY = 'onboardingChildDeviceType';

export function setOnboardingChildDeviceType(value: OnboardingChildDeviceType) {
  sessionStorage.setItem(DEVICE_TYPE_STORAGE_KEY, value);
}

export function getOnboardingChildDeviceType(): OnboardingChildDeviceType {
  const value = sessionStorage.getItem(DEVICE_TYPE_STORAGE_KEY);
  return value === 'ios' ? 'ios' : 'android';
}
