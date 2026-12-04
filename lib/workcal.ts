/**
 * Working-time calculator. Pure functions, no database access, all in IST (UTC+05:30, no DST).
 *
 * Working day  = any date that is not a Sunday, not the 2nd or 4th Saturday of the month,
 *                and not in the holiday list.
 * Day mode     = deadlines fall at the END (23:59:59.999 IST) of the Nth working day after the
 *                start day. The start day is the submission date if it is a working day and the
 *                submission was at or before 18:00 IST; otherwise the next working day.
 *                e.g. raised Mon 10:00, 2 working days -> due end of Wed.
 *                     raised Mon 18:30, 2 working days -> start Tue -> due end of Thu.
 * Hours mode   = (Variant B) the SLA counts working minutes inside 09:30–18:00 windows on
 *                working days. 1 working day = 8.5 working hours.
 */

export const IST_OFFSET_MS = 330 * 60_000;
export const CUTOFF_MINUTES = 18 * 60; // 18:00 IST
export const WINDOW_START_MIN = 9 * 60 + 30; // 09:30
export const WINDOW_END_MIN = 18 * 60; // 18:00
export const MINUTES_PER_WORKING_DAY = WINDOW_END_MIN - WINDOW_START_MIN; // 510
const DAY_MS = 86_400_000;

export interface Calendar {
  holidays: Set<string>;
}

export const makeCalendar = (holidays: Iterable<string> = []): Calendar => ({
  holidays: new Set(holidays),
});

/** YYYY-MM-DD of the instant in IST. */
export function istDateKey(d: Date): string {
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Minutes since IST midnight (fractional, includes seconds/ms). */
export function istMinutesOfDay(d: Date): number {
  const ms = (d.getTime() + IST_OFFSET_MS) % DAY_MS;
  return (ms < 0 ? ms + DAY_MS : ms) / 60_000;
}

/** The instant of IST midnight at the start of the given date key. */
export function istMidnight(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) - IST_OFFSET_MS);
}

/** Build an instant from an IST date key and IST wall-clock time. */
export function istTime(key: string, hh: number, mm = 0, ss = 0, ms = 0): Date {
  return new Date(istMidnight(key).getTime() + ((hh * 60 + mm) * 60 + ss) * 1000 + ms);
}

export function endOfIstDay(key: string): Date {
  return new Date(istMidnight(key).getTime() + DAY_MS - 1);
}

export function addCalendarDays(key: string, n: number): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

function weekday(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
}

export function isSecondOrFourthSaturday(key: string): boolean {
  if (weekday(key) !== 6) return false;
  const dom = Number(key.slice(8, 10));
  const nth = Math.ceil(dom / 7);
  return nth === 2 || nth === 4;
}

export function isWorkingDate(key: string, cal: Calendar): boolean {
  const wd = weekday(key);
  if (wd === 0) return false;
  if (isSecondOrFourthSaturday(key)) return false;
  return !cal.holidays.has(key);
}

export function nextWorkingDate(key: string, cal: Calendar): string {
  let k = addCalendarDays(key, 1);
  for (let i = 0; i < 400 && !isWorkingDate(k, cal); i++) k = addCalendarDays(k, 1);
  return k;
}

/** The working date n working days after `key` (key itself is day 0). */
export function addWorkingDates(key: string, n: number, cal: Calendar): string {
  let k = key;
  for (let i = 0; i < n; i++) k = nextWorkingDate(k, cal);
  return k;
}

/** Day on which counting starts for something raised at instant `d` (applies the 18:00 rule). */
export function startDay(d: Date, cal: Calendar): string {
  const key = istDateKey(d);
  if (isWorkingDate(key, cal) && istMinutesOfDay(d) <= CUTOFF_MINUTES) return key;
  return nextWorkingDate(key, cal);
}

/** Number of working dates in the half-open range (fromKey, toKey]. */
export function workingDatesBetween(fromKey: string, toKey: string, cal: Calendar): number {
  if (toKey <= fromKey) return 0;
  let n = 0;
  let k = fromKey;
  for (let i = 0; i < 20_000 && k < toKey; i++) {
    k = addCalendarDays(k, 1);
    if (isWorkingDate(k, cal)) n++;
  }
  return n;
}

/** Working days elapsed between two instants (used for ageing and resolution time). */
export function workingDaysBetween(a: Date, b: Date, cal: Calendar): number {
  return workingDatesBetween(startDay(a, cal), istDateKey(b), cal);
}

// ---------------------------------------------------------------- hours mode (Variant B)

function inWindow(d: Date, cal: Calendar): boolean {
  const m = istMinutesOfDay(d);
  return isWorkingDate(istDateKey(d), cal) && m >= WINDOW_START_MIN && m < WINDOW_END_MIN;
}

/** Earliest instant >= d that is inside a working window. */
export function nextWindowStart(d: Date, cal: Calendar): Date {
  if (inWindow(d, cal)) return d;
  const key = istDateKey(d);
  if (isWorkingDate(key, cal) && istMinutesOfDay(d) < WINDOW_START_MIN) {
    return istTime(key, 9, 30);
  }
  return istTime(nextWorkingDate(key, cal), 9, 30);
}

export function addWorkingMinutes(start: Date, minutes: number, cal: Calendar): Date {
  let t = start;
  let remaining = minutes;
  if (remaining <= 0) return t;
  for (let i = 0; i < 100_000; i++) {
    t = nextWindowStart(t, cal);
    const windowEnd = istTime(istDateKey(t), 18, 0);
    const avail = (windowEnd.getTime() - t.getTime()) / 60_000;
    if (remaining <= avail) return new Date(t.getTime() + remaining * 60_000);
    remaining -= avail;
    t = windowEnd;
  }
  throw new Error("addWorkingMinutes did not converge");
}

export function workingMinutesBetween(a: Date, b: Date, cal: Calendar): number {
  if (b <= a) return 0;
  let total = 0;
  let t = a;
  for (let i = 0; i < 100_000; i++) {
    t = nextWindowStart(t, cal);
    if (t >= b) break;
    const windowEnd = istTime(istDateKey(t), 18, 0);
    const end = windowEnd < b ? windowEnd : b;
    total += (end.getTime() - t.getTime()) / 60_000;
    if (end >= b) break;
    t = windowEnd;
  }
  return Math.round(total * 1000) / 1000;
}

// ---------------------------------------------------------------- unified SLA helpers

export type Unit = "days" | "hours";

/** Deadline for an SLA of `days` working days starting at instant `start`. */
export function computeDue(start: Date, days: number, unit: Unit, cal: Calendar): Date {
  if (unit === "hours") return addWorkingMinutes(start, days * MINUTES_PER_WORKING_DAY, cal);
  return endOfIstDay(addWorkingDates(startDay(start, cal), days, cal));
}

/**
 * How much working time a pause consumed.
 * Day mode: working days d with pauseDay < d <= resumeDay (pause and resume on the same day = 0).
 * Hours mode: working minutes between the two instants.
 */
export function pausedAmount(pausedAt: Date, resumedAt: Date, unit: Unit, cal: Calendar): number {
  if (unit === "hours") return workingMinutesBetween(pausedAt, resumedAt, cal);
  return workingDatesBetween(istDateKey(pausedAt), istDateKey(resumedAt), cal);
}

/** Push a deadline forward by a paused amount (working days, or working minutes in hours mode). */
export function extendDue(due: Date, amount: number, unit: Unit, cal: Calendar): Date {
  if (amount <= 0) return due;
  if (unit === "hours") {
    // A deadline sitting exactly on 18:00 is the end of that day's window.
    return addWorkingMinutes(due, amount, cal);
  }
  return endOfIstDay(addWorkingDates(istDateKey(due), amount, cal));
}

export function formatPaused(amount: number, unit: Unit): string {
  if (unit === "hours") {
    const h = Math.floor(amount / 60);
    const m = Math.round(amount % 60);
    return `${h}h ${m}m working time`;
  }
  return `${amount} working day${amount === 1 ? "" : "s"}`;
}

export function ageingBucket(days: number): "0–7" | "8–15" | "16–30" | "30+" {
  if (days <= 7) return "0–7";
  if (days <= 15) return "8–15";
  if (days <= 30) return "16–30";
  return "30+";
}
