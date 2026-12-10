'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { adminLoginPath, isAdminEmail, rememberAdminPreviewReturn } from '@/lib/auth/adminPreview';
import { processScreenshot } from '@/lib/api/screenshot';
import { downloadDesignedDealBadge } from '@/lib/challenge/dealBadge';
import { getAuthInstance } from '@/lib/firebase';
import { formatIsoDate, roundMoney } from '@/lib/challenge/v03ChallengeMath';
import {
  listOpsFamilies,
  publishStoredWeek,
  reloadOpsFamily,
  saveChildDeviceType,
  saveFamilyOps,
  saveOperatorWeek,
  saveSavingsGoalAndCost,
} from '@/lib/ops/opsConsoleApi';
import {
  collectDayMinutes,
  collectPocket,
  collectTermNumber,
  DAY_LABELS,
  defaultEntrySunday,
  FOLLOW_UP_LABELS,
  formatHebrewDate,
  formatShekels,
  MEASURED_DAYS,
  measuredMinutesFromOcr,
  pocketMoneyFromDays,
  SCREEN_LABELS,
  STAGE_LABELS,
  statusLabel,
  type MeasuredDay,
  type OpsFamilyView,
  type OpsWeekView,
} from '@/lib/ops/weekMath';
import type { FamilyOpsFollowUp, FamilyOpsStage } from '@/types/firestore';
import { getCurrentUserId } from '@/utils/auth';
import { generateChildUrl } from '@/utils/url-encoding';

function invalidDayMinutesMessage(days: Record<MeasuredDay, string>): string | null {
  const bad = MEASURED_DAYS.filter((day) => {
    const raw = days[day].trim();
    return raw !== '' && !/^\d+$/.test(raw);
  });
  if (bad.length === 0) return null;
  const names = bad.map((day) => DAY_LABELS[day]).join(', ');
  return `${names}: דקות צריכות להיות מספר שלם שאינו שלילי.`;
}

function emptyDays(): Record<MeasuredDay, string> {
  return { ראשון: '', שני: '', שלישי: '', רביעי: '', חמישי: '', שישי: '', שבת: '' };
}

function daysFromWeek(week: OpsWeekView | undefined): Record<MeasuredDay, string> {
  const days = emptyDays();
  if (!week?.minutesPerDay) return days;
  for (const day of MEASURED_DAYS) {
    const value = week.minutesPerDay[day];
    if (value != null) days[day] = String(value);
  }
  return days;
}

function formatStoredDate(value?: string): string {
  if (!value) return 'לא שמור';
  if (/^\d{4}-\d{2}-\d{2}/.test(value) && value.length === 10) return formatHebrewDate(value);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'לא שמור';
  return formatHebrewDate(formatIsoDate(date));
}

function badgeFileName(childName: string): string {
  const safeName = childName.replace(/[\\/:*?"<>|]/g, '').trim() || 'deal';
  return `תג-דיל-${safeName}.webp`;
}

function termText(value: number | undefined, suffix: string): string {
  if (value == null || Number.isNaN(value)) return 'לא שמור';
  return `${value} ${suffix}`;
}

export function OpsConsole() {
  const router = useRouter();
  const [allowed, setAllowed] = useState(false);
  const [families, setFamilies] = useState<OpsFamilyView[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const uid = await getCurrentUserId();
      const auth = await getAuthInstance();
      if (cancelled) return;
      const user = auth.currentUser;
      if (!uid || !user || user.isAnonymous || !isAdminEmail(user.email)) {
        rememberAdminPreviewReturn('/ops');
        router.replace(adminLoginPath());
        return;
      }
      setAllowed(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const rows = await listOpsFamilies();
      setFamilies(rows);
      setSelectedId((current) => current && rows.some((row) => row.challengeId === current) ? current : rows[0]?.challengeId ?? null);
    } catch {
      setLoadError('לא הצלחנו לטעון את המשפחות.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!allowed) return;
    void load();
  }, [allowed, load]);

  const selected = families.find((row) => row.challengeId === selectedId) ?? null;

  const replaceSelected = useCallback(async (challengeId: string) => {
    const next = await reloadOpsFamily(challengeId);
    setFamilies((current) => {
      if (!next) return current.filter((row) => row.challengeId !== challengeId);
      return current.map((row) => (row.challengeId === challengeId ? next : row));
    });
  }, []);

  if (!allowed) {
    return <p className="p-8 text-text-primary">בודקים הרשאה...</p>;
  }

  return (
    <div className="min-h-screen bg-v03-bg-light text-text-primary">
      <header className="border-b border-black/10 px-6 py-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-medium">ניהול דילים</h1>
            <p className="mt-1 max-w-2xl text-sm text-text-secondary">
              מה שהקבוצה כבר אמרה. כאן רק רושמים. לא שולחים הודעות, והמשפחה רואה את התוצאה רק במסך המימוש אחרי שהמספרים נשמרים.
            </p>
          </div>
          <button
            type="button"
            className="rounded-full bg-white px-4 py-2 text-sm shadow-v03-button"
            onClick={() => void load()}
            disabled={loading}
          >
            רענון
          </button>
        </div>
      </header>

      {loadError ? <p className="px-6 py-4 text-sm text-danger">{loadError}</p> : null}

      <div className="grid min-h-[calc(100vh-96px)] lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="border-l border-black/10 bg-white">
          {loading ? <p className="p-4 text-sm">טוענים משפחות...</p> : null}
          {!loading && families.length === 0 ? <p className="p-4 text-sm">אין דילים פעילים.</p> : null}
          <ul>
            {families.map((family) => {
              const active = family.challengeId === selectedId;
              return (
                <li key={family.challengeId}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(family.challengeId);
                      setNotice('');
                      setFormError('');
                    }}
                    className={`block w-full border-b border-black/5 px-4 py-3 text-right ${active ? 'bg-v03-green-100' : 'hover:bg-black/[0.03]'}`}
                  >
                    <span className="block text-sm font-medium">{family.parentName}</span>
                    <span className="mt-0.5 block text-xs text-text-secondary">
                      {family.childName} · {family.deviceLabel}
                    </span>
                    <span className="mt-1 block text-xs">
                      {family.currentSundayLabel} · {SCREEN_LABELS[family.currentScreen]}
                      {family.ceremonyOpen ? ' · מפגש הדיל פתוח' : ''}
                      {family.openWeekCount > 1 ? ` · ${family.openWeekCount} שבועות פתוחים` : ''}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        <main className="px-6 py-5">
          {selected ? (
            <FamilyDetail
              family={selected}
              busy={busy}
              notice={notice}
              formError={formError}
              onClearMessages={() => {
                setNotice('');
                setFormError('');
              }}
              onBusy={setBusy}
              onNotice={setNotice}
              onError={setFormError}
              onSaved={() => replaceSelected(selected.challengeId)}
            />
          ) : (
            !loading && <p className="text-sm">בחרו משפחה מהתור.</p>
          )}
        </main>
      </div>
    </div>
  );
}

function FamilyDetail({
  family,
  busy,
  notice,
  formError,
  onClearMessages,
  onBusy,
  onNotice,
  onError,
  onSaved,
}: {
  family: OpsFamilyView;
  busy: string;
  notice: string;
  formError: string;
  onClearMessages: () => void;
  onBusy: (value: string) => void;
  onNotice: (value: string) => void;
  onError: (value: string) => void;
  onSaved: () => Promise<void>;
}) {
  const [stage, setStage] = useState<FamilyOpsStage | ''>(family.familyOps.stage ?? '');
  const [followUp, setFollowUp] = useState<FamilyOpsFollowUp | ''>(family.familyOps.followUp ?? '');
  const [goal, setGoal] = useState(family.goalText);
  const [goalAmount, setGoalAmount] = useState(
    family.terms.goalAmount == null ? '' : String(family.terms.goalAmount)
  );
  const [sunday, setSunday] = useState(() => defaultEntrySunday(family));
  const [device, setDevice] = useState<'ios' | 'android' | ''>(family.device ?? '');

  useEffect(() => {
    setStage(family.familyOps.stage ?? '');
    setFollowUp(family.familyOps.followUp ?? '');
    setGoal(family.goalText);
    setGoalAmount(family.terms.goalAmount == null ? '' : String(family.terms.goalAmount));
    setSunday((current) => (family.weeks.some((week) => week.sunday === current) ? current : defaultEntrySunday(family)));
    setDevice(family.device ?? '');
  }, [family]);

  const week = family.weeks.find((item) => item.sunday === sunday) ?? family.weeks[0];

  async function run(key: string, task: () => Promise<string>) {
    onClearMessages();
    onBusy(key);
    try {
      const message = await task();
      await onSaved();
      onNotice(message);
    } catch (error) {
      onError(error instanceof Error ? error.message : 'שגיאה בשמירה.');
    } finally {
      onBusy('');
    }
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <section>
        <h2 className="text-xl font-medium">{family.parentName}</h2>
        <p className="mt-1 text-sm text-text-secondary">
          {family.childName} · {family.deviceLabel}
          {family.parentEmail ? ` · ${family.parentEmail}` : ''}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <CopyLinkButton
            label="העתקת קישור להורה"
            url={`${window.location.origin}/dashboard`}
          />
          <CopyLinkButton
            label="העתקת קישור לילד"
            url={generateChildUrl(family.parentId, family.childId || undefined)}
          />
        </div>
        <p className="mt-2 text-xs text-text-secondary">
          מסך המימוש נפתח רק אחרי שהשבוע נגמר ולוחצים על הצגת השבוע הזה במימוש. שבוע שעוד לא נגמר נשאר סגור.
        </p>
      </section>

      {notice ? <p className="rounded-2xl bg-v03-green-100 px-4 py-3 text-sm">{notice}</p> : null}
      {formError ? <p className="rounded-2xl bg-white px-4 py-3 text-sm text-danger">{formError}</p> : null}

      <section className="rounded-3xl bg-white p-4 shadow-v03-button">
        <h3 className="text-base font-medium">תגיות</h3>
        <p className="mt-1 text-xs text-text-secondary">התגיות נשמרות רק לצוות. הן לא על המשתמש ולא משנות את הדיל.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            שלב
            <select className="mt-1 w-full rounded-xl border border-black/10 bg-v03-bg-light px-3 py-2" value={stage} onChange={(event) => setStage(event.target.value as FamilyOpsStage | '')}>
              <option value="">לא סומן</option>
              {(Object.keys(STAGE_LABELS) as FamilyOpsStage[]).map((key) => (
                <option key={key} value={key}>{STAGE_LABELS[key]}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            מעקב
            <select className="mt-1 w-full rounded-xl border border-black/10 bg-v03-bg-light px-3 py-2" value={followUp} onChange={(event) => setFollowUp(event.target.value as FamilyOpsFollowUp | '')}>
              <option value="">לא סומן</option>
              {(Object.keys(FOLLOW_UP_LABELS) as FamilyOpsFollowUp[]).map((key) => (
                <option key={key} value={key}>{FOLLOW_UP_LABELS[key]}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="mt-3">
          <SaveButton disabled={busy !== ''} label={busy === 'tags' ? 'שומרים...' : 'שמירת תגיות'} onClick={() => void run('tags', async () => {
            await saveFamilyOps(family.parentId, stage, followUp);
            return 'התגיות נשמרו.';
          })} />
        </div>
      </section>

      <section className="rounded-3xl bg-white p-4 shadow-v03-button">
        <h3 className="text-base font-medium">מהדיל</h3>
        <p className="mt-1 text-xs text-text-secondary">הערכים כמו שהם שמורים על המשתמש ועל הדיל שלו.</p>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <TermRow label="תקציב שבועי" value={termText(family.terms.selectedBudget, '₪')} />
          <TermRow label="יעד שעות ביום" value={termText(family.terms.targetDailyHours, 'שעות')} />
          <TermRow label="שעות ביום בתחילת הדיל" value={termText(family.terms.baselineDailyHours, 'שעות')} />
          <TermRow label="סטטוס" value={statusLabel(family.terms.status)} />
          <TermRow label="תחילה" value={formatStoredDate(family.terms.effectiveFrom || family.terms.startDate)} />
          <TermRow label="יעד חיסכון" value={family.goalText || 'לא שמור'} />
          <TermRow
            label="עלות היעד"
            value={family.terms.goalAmount == null ? 'לא שמור' : formatShekels(family.terms.goalAmount)}
          />
          <TermRow label="עלות שעת מסך" value={termText(family.terms.hourlyRate, '₪ לשעה')} />
        </dl>
        {family.scheduled ? (
          <p className="mt-3 text-sm">
            יש דיל מתוזמן ליום ראשון {formatStoredDate(family.scheduled.effectiveFrom)}.
          </p>
        ) : null}
        <div className="mt-3">
          <SaveButton
            disabled={busy !== ''}
            label={busy === 'badge' ? 'מורידים...' : 'הורדת תג הדיל'}
            onClick={() => {
              void (async () => {
                onClearMessages();
                onBusy('badge');
                try {
                  await downloadDesignedDealBadge({
                    childName: family.childName,
                    weeklyBudget: family.terms.selectedBudget ?? 0,
                    targetHours: family.badgeTargetHours,
                    hourlyRate: family.terms.hourlyRate ?? 0,
                    fileName: badgeFileName(family.childName),
                  });
                } catch {
                  onError('לא הצלחנו להוריד את תג הדיל.');
                } finally {
                  onBusy('');
                }
              })();
            }}
          />
        </div>
      </section>

      <section className="rounded-3xl bg-white p-4 shadow-v03-button">
        <h3 className="text-base font-medium">יעד חיסכון ועלות</h3>
        <p className="mt-1 text-xs text-text-secondary">נשמרים על הדיל הפעיל. שאר תנאי הדיל נשארים כמו שההורה קבע.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            יעד חיסכון
            <input
              className="mt-1 w-full rounded-xl border border-black/10 bg-v03-bg-light px-3 py-2"
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
            />
          </label>
          <NumberField label="עלות" value={goalAmount} onChange={setGoalAmount} />
        </div>
        <p className="mt-2 text-xs text-text-secondary">העלות היא הסכום המוערך של היעד. עלות שעת המסך נשארת כמו שההורה קבע.</p>
        <div className="mt-3">
          <SaveButton disabled={busy !== ''} label={busy === 'goal' ? 'שומרים...' : 'שמירת יעד החיסכון והעלות'} onClick={() => void run('goal', async () => {
            const parsed = goalAmount.trim() === '' ? null : collectTermNumber(goalAmount, 'עלות');
            if (parsed && !parsed.ok) throw new Error(parsed.message);
            await saveSavingsGoalAndCost(
              family.parentId,
              family.challengeId,
              goal,
              parsed && parsed.ok ? parsed.value : null
            );
            return 'יעד החיסכון והעלות נשמרו על הדיל.';
          })} />
        </div>
      </section>

      <section className="rounded-3xl bg-white p-4 shadow-v03-button">
        <h3 className="text-base font-medium">זמן מסך</h3>
        <p className="mt-1 text-sm">
          שבוע נמדד מיום ראשון עד יום שבת. שבת הוא גם יום המימוש, והחלון לא נסגר.
        </p>
        <p className="mt-2 text-sm">{family.deviceHint}</p>
        <div className="mt-3 flex max-w-xs flex-col gap-3">
          <label className="text-sm">
            מכשיר
            <select
              className={`mt-1 w-full rounded-xl border border-black/10 bg-v03-bg-light px-3 py-2 ${device ? '' : 'text-[#b42318]'}`}
              value={device}
              onChange={(event) => setDevice(event.target.value as 'ios' | 'android' | '')}
            >
              <option value="">לא שמור</option>
              <option value="ios">אייפון</option>
              <option value="android">אנדרואיד</option>
            </select>
          </label>
          <div>
            <SaveButton
              disabled={busy !== ''}
              label={busy === 'device' ? 'שומרים...' : 'שמירת המכשיר'}
              onClick={() => void run('device', async () => {
                if (device !== 'ios' && device !== 'android') {
                  throw new Error('בחרו אייפון או אנדרואיד.');
                }
                if (!family.childId) throw new Error('אין ילד שמור לדיל הזה.');
                await saveChildDeviceType(family.childId, device);
                return 'סוג המכשיר נשמר על הילד.';
              })}
            />
          </div>
        </div>
        {family.openWeekCount > 1 ? (
          <p className="mt-2 text-sm">
            יש יותר משבוע אחד בלי מפגש הדיל. כל שבוע נשמר לבד. מפגש הדיל סוגר רק את השבוע שהוצב על מסך המימוש.
          </p>
        ) : null}
        <div className="mt-4 flex flex-col gap-6 lg:flex-row lg:items-start">
          <ul className="flex w-full shrink-0 flex-col gap-2 lg:w-72 lg:border-e lg:border-black/10 lg:pe-4">
            {family.weeks.map((item) => (
              <li key={item.sunday}>
                <button
                  type="button"
                  onClick={() => setSunday(item.sunday)}
                  className={`w-full rounded-2xl px-3 py-2 text-right text-sm ${item.sunday === week?.sunday ? 'bg-v03-green-100' : 'bg-v03-bg-light'}`}
                >
                  {item.rangeLabel} · {SCREEN_LABELS[item.screen]}
                  {item.ceremonyOpen ? ' · מפגש הדיל פתוח' : item.done ? ' · מפגש הדיל נסגר' : ' · מפגש הדיל נפתח בשבת'}
                  {item.held ? ' · שמור כאן, לא על מסך המימוש' : ''}
                </button>
              </li>
            ))}
          </ul>
          {week ? (
            <WeekForm
              key={`${family.challengeId}:${week.sunday}:${family.revision}`}
              family={family}
              week={week}
              busy={busy}
              onRun={run}
            />
          ) : null}
        </div>
      </section>
    </div>
  );
}

function WeekForm({
  family,
  week,
  busy,
  onRun,
}: {
  family: OpsFamilyView;
  week: OpsWeekView;
  busy: string;
  onRun: (key: string, task: () => Promise<string>) => Promise<void>;
}) {
  const rate = family.terms.hourlyRate ?? 0;
  const budget = family.terms.selectedBudget ?? 0;
  const targetHours = family.terms.targetDailyHours ?? 0;
  const storedDays = week.minutesPerDay ?? {};
  const hasDays = MEASURED_DAYS.every((day) => storedDays[day] != null);
  const computedFromStored = hasDays ? pocketMoneyFromDays(budget, rate, targetHours, storedDays) : null;
  const overrideOnLoad =
    computedFromStored != null &&
    week.pocketMoney != null &&
    Math.abs(week.pocketMoney - computedFromStored) > 0.05;
  const [days, setDays] = useState(() => daysFromWeek(week));
  const [pocket, setPocket] = useState(week.pocketMoney == null ? '' : String(roundMoney(week.pocketMoney, 1)));
  const [pocketDirty, setPocketDirty] = useState(overrideOnLoad);
  const [daysEdited, setDaysEdited] = useState(false);
  const [fromScreenshot, setFromScreenshot] = useState(week.source === 'screenshot');
  const [reading, setReading] = useState(false);
  const [readNote, setReadNote] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const dayError = useMemo(() => invalidDayMinutesMessage(days), [days]);
  const allDaysNumeric = MEASURED_DAYS.every((day) => /^\d+$/.test(days[day].trim()));
  const parsedDays = useMemo(() => collectDayMinutes(days), [days]);
  const computedPocket = parsedDays.ok
    ? pocketMoneyFromDays(budget, rate, targetHours, parsedDays.minutesPerDay)
    : null;

  useEffect(() => {
    if (pocketDirty) return;
    if (dayError) {
      setPocket('');
      return;
    }
    if (!allDaysNumeric || computedPocket == null) {
      if (daysEdited) setPocket('');
      return;
    }
    setPocket(String(roundMoney(computedPocket, 1)));
  }, [allDaysNumeric, computedPocket, dayError, daysEdited, pocketDirty]);

  return (
    <div className="min-w-0 flex-1">
      <p className="text-sm font-medium">המספרים שייכים ל-{week.rangeLabel}</p>
      {week.legacyPlacement ? (
        <p className="mt-1 text-xs text-text-secondary">ההעלאה הזו נשמרה בלי תאריך שבוע. היא מוצגת על השבוע האחרון של הדיל.</p>
      ) : null}
      {week.held ? (
        <p className="mt-1 text-sm">המספרים שמורים כאן. הם לא על מסך המימוש, כי שבוע מוקדם יותר עדיין פתוח.</p>
      ) : null}
      {!week.canEdit ? (
        <p className="mt-2 text-sm">מפגש הדיל כבר נסגר לשבוע הזה.</p>
      ) : (
        <>
          <div className="mt-3">
            <label className="inline-flex cursor-pointer items-center rounded-full bg-v03-bg-light px-4 py-2 text-sm">
              {reading ? 'קוראים את הצילום...' : 'העלאת צילום מסך'}
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="sr-only"
                disabled={reading || busy !== ''}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (!file) return;
                  void (async () => {
                    setReading(true);
                    setReadNote('');
                    try {
                      const result = await processScreenshot(file, 'weekly');
                      const filled = measuredMinutesFromOcr(result.minutes_per_day);
                      const foundDays = MEASURED_DAYS.filter((day) => filled[day] != null);
                      if (foundDays.length === 0) {
                        setReadNote('לא הצלחנו לקרוא ימים מהצילום. השדות לא השתנו.');
                        return;
                      }
                      setDays((current) => {
                        const next = { ...current };
                        for (const day of foundDays) next[day] = String(filled[day]);
                        return next;
                      });
                      setDaysEdited(true);
                      setPocketDirty(false);
                      setFromScreenshot(true);
                      const missing = MEASURED_DAYS.some((day) => filled[day] == null);
                      if (result.manual_review_required || result.error || missing) {
                        setReadNote('הדקות נכנסו לשדות. הקריאה לא מלאה, כדאי לבדוק לפני שמירה.');
                      } else {
                        setReadNote('הדקות נכנסו לשדות. אפשר לערוך לפני שמירה.');
                      }
                    } catch {
                      setReadNote('לא הצלחנו לקרוא את הצילום. השדות לא השתנו.');
                    } finally {
                      setReading(false);
                      if (fileRef.current) fileRef.current.value = '';
                    }
                  })();
                }}
              />
            </label>
            <p className="mt-1 text-xs text-text-secondary">
              הקריאה ממלאת את ראשון עד שבת לשבוע שנבחר. השמירה נשארת בידיים שלך.
            </p>
            {readNote ? <p className="mt-1 text-sm">{readNote}</p> : null}
          </div>
          <div className="mt-3 flex max-w-xs flex-col gap-3">
            {MEASURED_DAYS.map((day) => (
              <NumberField
                key={day}
                label={DAY_LABELS[day]}
                value={days[day]}
                onChange={(value) => {
                  setDays((current) => ({ ...current, [day]: value }));
                  setDaysEdited(true);
                  setPocketDirty(false);
                }}
                integer
                labelOnRight
              />
            ))}
          </div>
          <div className="mt-4 max-w-xs">
            <NumberField
              label="דמי כיס לשבוע"
              value={pocket}
              onChange={(value) => {
                setPocket(value);
                setPocketDirty(true);
              }}
              disabled={!(rate > 0) || !week.canEdit}
            />
            {dayError ? (
              <p className="mt-1 text-sm text-[#b42318]">{dayError}</p>
            ) : (
              <p className="mt-1 text-xs text-text-secondary">כל יום נשחק לבד, רק השעות שמעבר ליעד. אפס שקלים זו תוצאה תקינה.</p>
            )}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <SaveButton
              disabled={busy !== ''}
              label={busy === 'week' ? 'שומרים...' : 'שמירת המספרים'}
              onClick={() => void onRun('week', async () => {
                const parsed = collectDayMinutes(days);
                if (!parsed.ok) throw new Error(parsed.message);
                const totalMinutes = parsed.total;
                const minutesPerDay = parsed.minutesPerDay;
                let pocketOverride: number | null = null;
                if (rate > 0) {
                  const pocketParsed = collectPocket(pocket, budget);
                  if (!pocketParsed.ok) throw new Error(pocketParsed.message);
                  const computed = pocketMoneyFromDays(budget, rate, targetHours, minutesPerDay);
                  if (Math.abs(pocketParsed.value - computed) > 0.05) pocketOverride = pocketParsed.value;
                }
                const saved = await saveOperatorWeek(family.challengeId, week.sunday, {
                  numbers: {
                    totalMinutes,
                    minutesPerDay,
                    pocketOverride,
                    source: fromScreenshot ? 'screenshot' : 'manual',
                  },
                });
                const figure = saved.pocketMoney == null ? '' : ` דמי כיס לשבוע: ${formatShekels(saved.pocketMoney)}.`;
                if (!saved.published) {
                  return `המספרים נשמרו לשבוע הזה.${figure} הם לא על מסך המימוש, כי שבוע מוקדם יותר עדיין פתוח.`;
                }
                return `המספרים נשמרו.${figure} מסך המימוש של ההורה יכול להיפתח.`;
              })}
            />
            <button
              type="button"
              disabled={busy !== ''}
              className="rounded-full bg-v03-bg-light px-4 py-2 text-sm"
              onClick={() => void onRun('shot', async () => {
                await saveOperatorWeek(family.challengeId, week.sunday, { needsScreenshot: true });
                return 'השבוע נשאר ריק. צריך צילום מסך נוסף.';
              })}
            >
              {busy === 'shot' ? 'שומרים...' : 'צריך צילום מסך נוסף'}
            </button>
            {week.canPublish ? (
              <button
                type="button"
                disabled={busy !== ''}
                className="rounded-full bg-v03-bg-light px-4 py-2 text-sm"
                onClick={() => void onRun('publish', async () => {
                  await publishStoredWeek(family.challengeId, week.sunday);
                  return 'השבוע הזה עכשיו על מסך המימוש.';
                })}
              >
                {busy === 'publish' ? 'שומרים...' : 'הצגת השבוע הזה במימוש'}
              </button>
            ) : null}
          </div>
        </>
      )}
      {!week.canEdit && week.totalMinutes != null ? (
        <p className="mt-2 text-sm">
          דקות שנשמרו: {week.totalMinutes}. דמי כיס לשבוע:{' '}
          {week.pocketMoney == null ? <span className="text-[#b42318]">לא שמור.</span> : `${formatShekels(week.pocketMoney)}.`}
        </p>
      ) : null}
    </div>
  );
}

function TermRow({ label, value }: { label: string; value: string }) {
  const missing = value === 'לא שמור';
  return (
    <div>
      <dt className="text-xs text-text-secondary">{label}</dt>
      <dd className={missing ? 'text-[#b42318]' : undefined}>{value}</dd>
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange,
  integer,
  disabled,
  labelOnRight,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  integer?: boolean;
  disabled?: boolean;
  labelOnRight?: boolean;
}) {
  return (
    <label className={labelOnRight ? 'flex items-center gap-3 text-sm' : 'block text-sm'}>
      <span className={labelOnRight ? 'shrink-0' : undefined}>{label}</span>
      <input
        dir="ltr"
        inputMode="decimal"
        disabled={disabled}
        className={
          labelOnRight
            ? 'w-28 rounded-xl border border-black/10 bg-v03-bg-light px-3 py-2 text-left disabled:opacity-60'
            : 'mt-1 w-full rounded-xl border border-black/10 bg-v03-bg-light px-3 py-2 text-left disabled:opacity-60'
        }
        value={value}
        onChange={(event) => onChange(event.target.value)}
        step={integer ? 1 : 0.1}
        min={0}
      />
    </label>
  );
}

function CopyLinkButton({ label, url }: { label: string; url: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <button
        type="button"
        className="rounded-full bg-v03-bg-light px-4 py-2 text-sm"
        onClick={() => {
          void navigator.clipboard.writeText(url).then(() => {
            setFailed(false);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
          }).catch(() => {
            setCopied(false);
            setFailed(true);
          });
        }}
      >
        {copied ? 'הועתק' : label}
      </button>
      {failed ? (
        <input
          readOnly
          dir="ltr"
          value={url}
          className="w-full max-w-md rounded-xl border border-black/10 bg-v03-bg-light px-3 py-2 text-left text-xs"
          onFocus={(event) => event.currentTarget.select()}
        />
      ) : null}
    </div>
  );
}

function SaveButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="rounded-full bg-v03-accent px-4 py-2 text-sm text-v03-green-900 disabled:opacity-60"
    >
      {label}
    </button>
  );
}
