import {
  addDays,
  addMonths,
  formatDateRange,
  formatMonthYear,
  MONTH_DAYS,
} from "../dates";
import { formatRangeMonths } from "../estimate";

// Date and duration ranges: their arithmetic and their words.

export interface DateRange {
  low: string;
  high: string;
}

/** A duration in days, as a range */
export interface Days {
  low: number;
  high: number;
}

/** Not rounded: formatDuration rounds once, to days or to months, so that a
 * range reads the same as on the form's own page */
export function monthsToDays(months: number): number {
  return months * MONTH_DAYS;
}

/** A duration: "24–54 days" up to about four months, else "5–9 months" */
export function formatDuration({ low, high }: Days): string {
  if (high <= 120) {
    const [from, to] = [Math.round(low), Math.round(high)];
    return from === to ? `about ${from} days` : `${from}–${to} days`;
  }
  return formatRangeMonths(low / MONTH_DAYS, high / MONTH_DAYS);
}

// formatDateRange, which the /nvc page uses too, lives in dates.ts and is
// re-exported here for the timeline page and its tests.
export { formatDateRange };

export function shift(range: DateRange, days: Days): DateRange {
  return {
    low: addDays(range.low, days.low),
    high: addDays(range.high, days.high),
  };
}

export function shiftMonths(
  range: DateRange,
  low: number,
  high: number,
): DateRange {
  return { low: addMonths(range.low, low), high: addMonths(range.high, high) };
}

/** A range no earlier than today: a step that is not done cannot have ended
 * before today */
export function fromToday(range: DateRange, today: string): DateRange {
  return {
    low: range.low > today ? range.low : today,
    high: range.high > today ? range.high : today,
  };
}

/** A real calendar date in ISO form: "2026-02-30" is not one, though
 * Date.parse reads it as March 2 */
export function isIsoDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = Date.parse(date);
  return (
    !Number.isNaN(parsed) &&
    new Date(parsed).toISOString().slice(0, 10) === date
  );
}

/** The visitor's month, "2026-03", when it is one and not in the future */
export function validMonth(month: string, today: string | null): string | null {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (match === null || Number(match[1]) < 1900) return null;
  if (Number(match[2]) < 1 || Number(match[2]) > 12) return null;
  if (today !== null && month > today.slice(0, 7)) return null;
  return month;
}

/** The days a month the visitor gave can stand for: all of it, up to today
 * ("2026-10" on Oct 10, 2026 is Oct 1–10). The visitor gives months, not
 * days, as the estimates are not precise enough for a day to matter; the
 * month's span carries into the steps' ranges. */
export function monthSpan(month: string, today: string | null): DateRange {
  const [year, number] = month.split("-").map(Number);
  // day 0 of the next month is the last day of this one
  const last = new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10);
  return {
    low: `${month}-01`,
    high: today !== null && last > today ? today : last,
  };
}

/** A step's start as words: "Sep 2026" for a month the visitor gave, else
 * the dates */
export function formatStart(range: DateRange): string {
  return range.low !== range.high &&
    range.low.endsWith("-01") &&
    monthOf(range.low) === monthOf(range.high)
    ? formatMonthYear(range.low)
    : formatDateRange(range);
}

/** The same with what joins it to a verb: "in Sep 2026", "on Oct 10,
 * 2026", or the dates */
export function formatSince(range: DateRange): string {
  const start = formatStart(range);
  if (range.low === range.high) return `on ${start}`;
  return range.low.endsWith("-01") && monthOf(range.low) === monthOf(range.high)
    ? `in ${start}`
    : start;
}

/** The month the interview estimate reads a date's case as documentarily
 * complete in: its month */
export function monthOf(date: string): string {
  return date.slice(0, 7);
}

/** A month counted from year 0, so that two months subtract: "2026-03" is
 * 2026 * 12 + 2 */
export function monthNumber(month: string): number {
  return Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
}
