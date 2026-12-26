/**
 * The months a budget runs by. The Nepali (Bikram Sambat) calendar is a port of `bs/` in masanta-api; English
 * months exist only in this app so far.
 *
 * Two simple ideas keep it small:
 *  - a DAY is a whole number (days since 1 Jan 1970), so adding a day is just +1;
 *  - a MONTH is a whole number (year * 12 + index), so the next month is just +1.
 *
 * A month number means nothing without its calendar. Every function takes the person's choice (`calendar()`)
 * unless it is told another one, so nothing else in the app needs to know which it is.
 */
export type Calendar = "nepali" | "english";
let chosen: Calendar = "nepali";
export const calendar = () => chosen;
/** Only for `loadCalendar` in `data/schema.ts`, which keeps it the same as the stored choice. */
export const setCalendar = (c: Calendar) => {
  chosen = c;
};

export const BS_MONTHS = [
  "Baisakh", "Jestha", "Ashadh", "Shrawan", "Bhadra", "Ashwin",
  "Kartik", "Mangsir", "Poush", "Magh", "Falgun", "Chaitra",
];
const ENGLISH_MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
export const monthNames = (cal: Calendar = chosen) => (cal === "english" ? ENGLISH_MONTHS : BS_MONTHS);

const FIRST = 2078;
const LAST = 2089;
const LENGTHS: Record<number, number[]> = {
  2078: [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30],
  2079: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2080: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2081: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2082: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2083: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2084: [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30],
  2085: [31, 32, 31, 32, 30, 31, 30, 30, 29, 30, 30, 30],
  2086: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
  2087: [31, 31, 32, 31, 31, 31, 30, 30, 29, 30, 30, 30],
  2088: [30, 31, 32, 32, 30, 31, 30, 30, 29, 30, 30, 30],
  2089: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
};

/** "2026-12-25" -> day number. NaN when it is not a real date. */
export function toDay(iso: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return NaN;
  const ms = Date.parse(`${iso}T00:00:00Z`);
  return Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== iso ? NaN : ms / 86_400_000;
}
export const toISO = (day: number) => new Date(day * 86_400_000).toISOString().slice(0, 10);
export const isDate = (iso: string) => !Number.isNaN(toDay(iso));
/** The calendar day a moment falls on, where the phone is. */
export const localDay = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
export const localISO = (d: Date) => toISO(localDay(d));
/** 0 = Sunday. 1 Jan 1970 was a Thursday. */
export const weekday = (day: number) => (((day + 4) % 7) + 7) % 7;

const ANCHOR = toDay("2021-04-14"); // 1 Baisakh 2078
// Years outside the table reuse the nearest one: a day off at most, never a crash.
const lengths = (year: number) => LENGTHS[Math.min(LAST, Math.max(FIRST, year))];
const yearDays = (year: number) => lengths(year).reduce((s, d) => s + d, 0);
function yearStart(year: number): number {
  let t = ANCHOR;
  for (let y = FIRST; y < year; y++) t += yearDays(y);
  for (let y = FIRST - 1; y >= year; y--) t -= yearDays(y);
  return t;
}

export const bsMonth = (year: number, index: number) => year * 12 + index;
export const bsYear = (m: number) => Math.floor(m / 12);
export const bsIndex = (m: number) => ((m % 12) + 12) % 12;
export const monthLabel = (m: number, cal: Calendar = chosen) => `${monthNames(cal)[bsIndex(m)]} ${bsYear(m)}`;

/** First and last day of a month, both inside it. */
export function monthRange(m: number, cal: Calendar = chosen): [number, number] {
  if (cal === "english") {
    const first = (n: number) => Date.UTC(bsYear(n), bsIndex(n), 1) / 86_400_000;
    return [first(m), first(m + 1) - 1];
  }
  let start = yearStart(bsYear(m));
  const l = lengths(bsYear(m));
  for (let i = 0; i < bsIndex(m); i++) start += l[i];
  return [start, start + l[bsIndex(m)] - 1];
}
export function monthDays(m: number, cal: Calendar = chosen): number {
  const [first, last] = monthRange(m, cal);
  return last - first + 1;
}

/** The month a day falls in. */
export function monthOfDay(day: number, cal: Calendar = chosen): number {
  const date = new Date(day * 86_400_000);
  if (cal === "english") return bsMonth(date.getUTCFullYear(), date.getUTCMonth());
  let year = date.getUTCFullYear() + 55;
  while (yearStart(year + 1) <= day) year++;
  while (yearStart(year) > day) year--;
  let start = yearStart(year);
  const l = lengths(year);
  let i = 0;
  while (i < 11 && day >= start + l[i]) start += l[i++];
  return bsMonth(year, i);
}

/** The day of its month: 25 Dec 2026 is the 10th of Poush. */
export const dayOfMonth = (day: number, cal: Calendar = chosen) => day - monthRange(monthOfDay(day, cal), cal)[0] + 1;

/** "Mangsir 2083" -> month number, or null. */
export function parseLabel(label: string, cal: Calendar = chosen): number | null {
  const [name, year] = label.split(" ");
  const i = monthNames(cal).findIndex((n) => n.toLowerCase() === name.toLowerCase());
  return i < 0 || !/^\d{4}$/.test(year ?? "") ? null : bsMonth(Number(year), i);
}

// Dashain and Tihar follow the moon: the main Dashain tika and Laxmi Puja of each year.
const FESTIVALS: Record<number, [string, string]> = {
  2078: ["2021-10-15", "2021-11-04"],
  2079: ["2022-10-05", "2022-10-24"],
  2080: ["2023-10-24", "2023-11-12"],
  2081: ["2024-10-12", "2024-11-01"],
  2082: ["2025-10-02", "2025-10-20"],
  2083: ["2026-10-21", "2026-11-08"],
  2084: ["2027-10-10", "2027-10-29"],
  2085: ["2028-09-27", "2028-10-17"],
  2086: ["2029-10-16", "2029-11-05"],
  2087: ["2030-10-06", "2030-10-26"],
  2088: ["2031-10-25", "2031-11-14"],
  2089: ["2032-10-14", "2032-11-02"],
};
const DASHAIN_DAYS = 10;
const TIHAR_DAYS = 5;

/** Share (0 to 1) of the year's Dashain and Tihar days in this month, and what to call them. */
export function festivalOf(m: number): { share: number; name: string } {
  // In autumn the Nepali year is 57 ahead of the English one.
  const days = FESTIVALS[chosen === "english" ? bsYear(m) + 57 : bsYear(m)];
  if (!days) return { share: 0, name: "" };
  const [start, end] = monthRange(m);
  const within = (first: number, n: number) => Math.max(0, Math.min(end, first + n - 1) - Math.max(start, first) + 1);
  const dashain = within(toDay(days[0]) + 1 - DASHAIN_DAYS, DASHAIN_DAYS);
  const tihar = within(toDay(days[1]) - 2, TIHAR_DAYS);
  const names = [dashain >= 3 && "Dashain", tihar >= 3 && "Tihar"].filter(Boolean);
  return { share: (dashain + tihar) / (DASHAIN_DAYS + TIHAR_DAYS), name: names.join(" and ") };
}
