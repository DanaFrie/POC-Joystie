export const ANDROID_APP_ID = 'joystie.child.app';
export const PROD_PROJECT_ID = 'joystie-poc-prod';
export const DEVICE_ROLE = 'child_device';

export type DevicePairingStatus = 'pending' | 'claimed' | 'replaced';

/** `device_pairings/{code}` — server-only. */
export interface FirestoreDevicePairing {
  code: string;
  childId: string;
  parentId: string;
  challengeId: string | null;
  createdBy: 'parent' | 'operator';
  status: DevicePairingStatus;
  createdAt: string;
  expiresAt: FirebaseFirestore.Timestamp;
  claimedAt?: string;
}

/** `children/{childId}/device_usage/{yyyy-mm-dd}` — one local day on the child's phone. */
export interface FirestoreDeviceUsageDay {
  date: string;
  minutes: number;
  tz: string;
  computedAt: string;
  appVersion: string;
}

/** `children/{childId}.screenTimeDevice` */
export interface FirestoreScreenTimeDevice {
  platform: 'android' | 'ios';
  pairedAt: string;
  lastSyncAt?: string;
  permissionGranted: boolean;
  tz?: string;
  appVersion?: string;
}
