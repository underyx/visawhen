// Date helpers shared by the pages and the logic behind them. The dates in
// the data are UTC calendar days as ISO strings ("2026-07-13"), and
// everything here works on those strings, so no visitor's time zone can shift
// a date by a day. This module has no React in it, so the pure logic modules
// (and their tests) can import it; today's date comes from Freshness.tsx.

const DAY_MS = 24 * 60 * 60 * 1000;

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeZone: "UTC",
});
const shortDateFormatter = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UTC",
});
const monthYearFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const monthOnlyFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  timeZone: "UTC",
});
const monthDayFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/** The average length of a month in days. */
export const MONTH_DAYS = 30.44;

/** Whole days from one ISO date to another: ("2026-07-13", "2026-09-24") is
 * 73, and it is negative when `to` is the earlier one. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
}

/** The ISO date some days after another: ("2026-07-13", -33) is
 * "2026-06-10". */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** An ISO date as "July 13, 2026". */
export function formatDate(date: string): string {
  return dateFormatter.format(new Date(date));
}

/** An ISO date as "Jul 13, 2026". */
export function formatShortDate(date: string): string {
  return shortDateFormatter.format(new Date(date));
}

/** An ISO date as "Jul 13", for a date whose year the text around it
 * gives, such as a reading a week before the newest */
export function formatMonthDay(date: string): string {
  return monthDayFormatter.format(new Date(date));
}

/** Two ISO dates as the months they fall in when they are far apart ("Aug
 * 2027 – Jul 2028"), else as days ("Nov 3 – Nov 24, 2026"). Non-breaking
 * spaces keep each date whole and the dash with the start, so that a range
 * too long for its line, as in a stamp on a phone, breaks only after the
 * dash. */
export function formatDateRange({
  low,
  high,
}: {
  low: string;
  high: string;
}): string {
  if (daysBetween(low, high) > 90) return formatMonthRange(low, high);
  if (low === high) return formatShortDate(low);
  const whole = (date: string) => date.replace(/ /g, " ");
  const start =
    low.slice(0, 4) === high.slice(0, 4)
      ? formatShortDate(low).replace(/, \d{4}$/, "")
      : formatShortDate(low);
  return `${whole(start)} – ${whole(formatShortDate(high))}`;
}

/** The ISO date some months after another, counting average months of
 * 30.44 days, rounded to a whole day: ("2026-09-24", 11.2) is 341 days later,
 * "2027-08-31". */
export function addMonths(date: string, months: number): string {
  return addDays(date, Math.round(months * MONTH_DAYS));
}

/** An ISO date as "Aug 2027". */
export function formatMonthYear(date: string): string {
  return monthYearFormatter.format(new Date(date));
}

/** Two ISO dates as a range of months: "Aug 2027 – Jul 2028", "Apr – Sep
 * 2027" within a year, or "Apr 2027" when both fall in the same month. The
 * en dash is the one the quarters' labels use ("Apr–Jun 2026"), spaced since
 * its ends have spaces in them. Non-breaking spaces keep each month with its
 * year and the dash with the start, so a narrow table cell wraps the range
 * only between its ends. */
export function formatMonthRange(from: string, to: string): string {
  const start = formatMonthYear(from).replace(" ", " ");
  const end = formatMonthYear(to).replace(" ", " ");
  if (start === end) return start;
  if (from.slice(0, 4) === to.slice(0, 4))
    return `${monthOnlyFormatter.format(new Date(from))} – ${end}`;
  return `${start} – ${end}`;
}

/** A change in a cutoff date or an interview month, as the line under a
 * figure (Stat): the signed text and its Mantine colour. A month or a date
 * moving forward (later) is good news for those waiting, so "+2 months" is
 * teal and "−3 months" red, with a real minus sign; no change is dimmed and
 * unsigned. NVC's days are the opposite, since a longer time is worse
 * (pages/nvc.tsx): neither is a mistake, so do not "fix" one to match the
 * other. `amount` gives only the direction; `text` is the size without a
 * sign, "2 months". */
export function signedChange(
  amount: number,
  text: string,
): { text: string; color: string } {
  if (amount === 0) return { text, color: "dimmed" };
  return {
    text: `${amount > 0 ? "+" : "−"}${text}`,
    color: amount > 0 ? "teal.9" : "red.9",
  };
}
