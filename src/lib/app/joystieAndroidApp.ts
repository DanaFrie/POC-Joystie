/** Bridge the Android app adds to its wallet WebView (`mobile/android`, `WalletBridge`). */
type JoystieAndroidBridge = {
  openSync: () => void;
  signOut?: () => void;
};

declare global {
  interface Window {
    JoystieApp?: JoystieAndroidBridge;
  }
}

/** True only inside the Android app's wallet. iOS and the browser keep the web-only wallet. */
export function isJoystieAndroidApp(): boolean {
  return typeof window !== 'undefined' && typeof window.JoystieApp?.openSync === 'function';
}

/** Opens the native screen-time sync screens. No-op outside the app. */
export function openAndroidAppSync(): void {
  if (isJoystieAndroidApp()) window.JoystieApp?.openSync();
}

/** True when the app build can end its session from the wallet. */
export function canSignOutAndroidApp(): boolean {
  return isJoystieAndroidApp() && typeof window.JoystieApp?.signOut === 'function';
}

/** Ends the app session and returns to the native email login. Usage access stays granted. */
export function signOutAndroidApp(): void {
  if (canSignOutAndroidApp()) window.JoystieApp?.signOut?.();
}
