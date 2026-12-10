import * as admin from 'firebase-admin';
import * as functions from 'firebase-functions/v2';
import { DEVICE_CALLABLE } from './pairing';
import { DEVICE_ROLE, DEVICE_SESSION_MS, type FirestoreDeviceUsageDay } from './types';

/** Two weeks, so a deal meeting later in the following week still covers the open Sunday-Saturday. */
const WINDOW_DAYS = 14;

type IngestRequest = {
  days?: Array<{ date?: string; minutes?: number }>;
  tz?: string;
  appVersion?: string;
  permissionGranted?: boolean;
};

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

function localDate(ms: number, timeZone: string): string {
  const zone = timeZone.trim() || 'UTC';
  const format = (timeZoneName: string) => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timeZoneName,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(ms);
    const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '';
    return `${value('year')}-${value('month')}-${value('day')}`;
  };
  try {
    return format(zone);
  } catch {
    return format('UTC');
  }
}

function shiftIsoDate(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/**
 * Saves the phone's daily log on the child (`device_usage`), up to 14 local days.
 * It does not write the challenge. A published week may copy only `dealDaysForWeek`
 * onto that one Sunday-Saturday (`weeklyUpload.processedData.minutesPerDay`).
 */
export const ingestDeviceUsage = functions.https.onCall(
  { ...DEVICE_CALLABLE },
  async (request) => {
    const claims = request.auth?.token as
      | { role?: string; childId?: string; auth_time?: number }
      | undefined;
    if (claims?.role !== DEVICE_ROLE || !claims.childId) {
      throw new functions.https.HttpsError('permission-denied', 'Paired device required');
    }
    if (!claims.auth_time || Date.now() - claims.auth_time * 1000 > DEVICE_SESSION_MS) {
      throw new functions.https.HttpsError('unauthenticated', 'Device session expired');
    }
    const childId = claims.childId;
    const { days = [], tz = '', appVersion = '', permissionGranted } = request.data as IngestRequest;
    if (!Array.isArray(days) || days.length > WINDOW_DAYS) {
      throw new functions.https.HttpsError('invalid-argument', 'Too many days');
    }

    const now = Date.now();
    const today = localDate(now, String(tz));
    const earliest = shiftIsoDate(today, -(WINDOW_DAYS - 1));
    const latest = shiftIsoDate(today, 1);
    const byDate = new Map<string, FirestoreDeviceUsageDay>();
    const computedAt = new Date(now).toISOString();
    for (const day of days) {
      const date = String(day?.date ?? '');
      const minutes = Number(day?.minutes);
      if (!isIsoDate(date) || date < earliest || date > latest) continue;
      if (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440) continue;
      byDate.set(date, {
        date,
        minutes,
        tz: String(tz).slice(0, 64),
        computedAt,
        appVersion: String(appVersion).slice(0, 32),
      });
    }
    const valid = [...byDate.values()];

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
