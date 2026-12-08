/** Sunday through Saturday, the only day keys a challenge week may store. */
export const DEAL_DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'] as const;

export type DealDay = (typeof DEAL_DAYS)[number];

/** Minutes for one deal week. Keys are the seven Hebrew day names, nothing else. */
export type DealWeekMinutes = Partial<Record<DealDay, number>>;

function shiftIsoDate(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  return utc.toISOString().slice(0, 10);
}

/** Sunday `YYYY-MM-DD` of the deal week that contains this stored local date. */
export function weekSundayOf(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return shiftIsoDate(isoDate, -utc.getUTCDay());
}

/**
 * The challenge document may receive only these days for one Sunday-Saturday week.
 * Days outside that week are dropped. Missing days are left out rather than stored as zero.
 */
export function dealDaysForWeek(
  days: Array<{ date: string; minutes: number }>,
  weekSunday: string,
): DealWeekMinutes {
  const byDate = new Map(days.map((day) => [day.date, day.minutes]));
  const minutes: DealWeekMinutes = {};
  DEAL_DAYS.forEach((name, index) => {
    const value = byDate.get(shiftIsoDate(weekSunday, index));
    if (value != null) minutes[name] = value;
  });
  return minutes;
}
