import * as admin from 'firebase-admin';
import * as functions from 'firebase-functions/v2';
import { DEVICE_CALLABLE } from './pairing';
import { DEVICE_ROLE, type FirestoreDeviceUsageDay } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Uploads cover the last 7 days; one day of slack for time zones. */
const MAX_DAYS_BACK = 8;
const MAX_DAYS_PER_UPLOAD = 8;

type IngestRequest = {
  days?: Array<{ date?: string; minutes?: number }>;
  tz?: string;
  appVersion?: string;
  permissionGranted?: boolean;
};

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

/** Android app — per-day foreground minutes for the paired child. Idempotent per date. */
export const ingestDeviceUsage = functions.https.onCall(
  { ...DEVICE_CALLABLE },
  async (request) => {
    const claims = request.auth?.token as { role?: string; childId?: string } | undefined;
    if (claims?.role !== DEVICE_ROLE || !claims.childId) {
      throw new functions.https.HttpsError('permission-denied', 'Paired device required');
    }
    const childId = claims.childId;
    const { days = [], tz = '', appVersion = '', permissionGranted } = request.data as IngestRequest;
    if (!Array.isArray(days) || days.length > MAX_DAYS_PER_UPLOAD) {
      throw new functions.https.HttpsError('invalid-argument', 'Too many days');
    }

    const now = Date.now();
    const valid: FirestoreDeviceUsageDay[] = [];
    const computedAt = new Date(now).toISOString();
    for (const day of days) {
      const date = String(day?.date ?? '');
      const minutes = Number(day?.minutes);
      if (!isIsoDate(date)) continue;
      const age = now - Date.parse(`${date}T00:00:00Z`);
      if (age < -DAY_MS || age > MAX_DAYS_BACK * DAY_MS) continue;
      if (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440) continue;
      valid.push({
        date,
        minutes,
        tz: String(tz).slice(0, 64),
        computedAt,
        appVersion: String(appVersion).slice(0, 32),
      });
    }

    const db = admin.firestore();
    const childRef = db.collection('children').doc(childId);
    const batch = db.batch();
    valid.forEach((day) => batch.set(childRef.collection('device_usage').doc(day.date), day));
    batch.update(childRef, {
      'screenTimeDevice.lastSyncAt': computedAt,
      'screenTimeDevice.tz': String(tz).slice(0, 64),
      'screenTimeDevice.appVersion': String(appVersion).slice(0, 32),
      ...(typeof permissionGranted === 'boolean'
        ? { 'screenTimeDevice.permissionGranted': permissionGranted }
        : {}),
    });
    await batch.commit();

    return { ok: true, saved: valid.map((day) => day.date) };
  }
);
