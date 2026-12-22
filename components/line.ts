import type { Form, Period } from "../api/uscis";
import { daysBetween, MONTH_DAYS } from "./dates";
import {
  CALIBRATION,
  type CategoryRange,
  longSlowdown,
  planningRange,
  spreadOf,
} from "./estimate";

// A case that is already filed: its place in the line, and the range for it.
// "If you file today" (categoryRanges in estimate.ts) knows only the median;
// for a filed case two more things are known, how long it has waited and how
// many cases were filed before it.

/** One category's line, by filing date */
export interface FiledLine {
  /** The last day of the newest quarter, which the counts are of */
  asOf: string;
  /** For cases filed on some dates (the ends of quarters, oldest first, the
   * last one `asOf`), how many cases filed before them were still waiting on
   * `asOf` if USCIS decided the oldest first. It does not always, and each
   * newer case it decides leaves one more older case waiting, so the real
   * number is this or higher: "at least". Against the count of cases pending
   * over 6 months in USCIS's monthly report, it was 97% of the N-400s' and
   * 99% of the I-751s' in Jul–Sep 2026 and 92% of the family I-485s', but
   * close to none of the N-400s' in 2023 to 2025, when the line was short:
   * see placeInLine for when the pages leave it out. */
  ahead: [filed: string, cases: number][];
  /** Cases USCIS decided a month, on average over the last four quarters */
  perMonth: number;
  /** USCIS has been in a long slowdown (longSlowdown) */
  slow: boolean;
}

/** The furthest back the line goes: cases older than this are few */
const MAX_QUARTERS = 24;

/** The line of a form's category (Variant.key), or null when the counts of
 * the last four quarters are not all known */
export function filedLine(
  form: Form,
  key: string,
  periods: Period[],
): FiledLine | null {
  const own = periods
    .filter(({ quarter }) => form.quarters[quarter] !== undefined)
    .map(({ quarter, end }) => {
      const variant = form.quarters[quarter].variants.find(
        (each) => each.key === key,
      );
      return {
        end,
        pending: variant?.pending ?? null,
        decided:
          variant === undefined ||
          variant.approved === null ||
          variant.denied === null
            ? null
            : variant.approved + variant.denied,
      };
    });
  const newest = own[own.length - 1];
  const lastYear = own.slice(-4).map(({ decided }) => decided);
  if (
    lastYear.length < 4 ||
    newest.pending === null ||
    lastYear.some((decided) => decided === null)
  )
    return null;
  const perMonth =
    (lastYear as number[]).reduce((sum, decided) => sum + decided, 0) / 12;
  if (perMonth === 0) return null;
  const ahead: FiledLine["ahead"] = [[newest.end, newest.pending]];
  let decidedSince = 0;
  for (
    let index = own.length - 1;
    index > 0 && ahead.length < MAX_QUARTERS && ahead[0][1] > 0;
    index--
  ) {
    const { decided } = own[index];
    const { end, pending } = own[index - 1];
    if (decided === null || pending === null) break;
    decidedSince += decided;
    ahead.unshift([end, Math.max(0, pending - decidedSince)]);
  }
  return {
    asOf: newest.end,
    ahead,
    perMonth,
    slow:
      longSlowdown(
        own.map(({ decided }) => decided),
        own.map(({ pending }) => pending),
      ) !== null,
  };
}

/** The cases filed before a date that were still waiting on `asOf`, at
 * least (FiledLine.ahead). Everyone waiting, for a case filed after it. */
export function casesAhead({ ahead }: FiledLine, filed: string): number {
  const next = ahead.findIndex(([date]) => filed <= date);
  if (next === -1) return ahead[ahead.length - 1][1];
  if (next === 0) return ahead[0][1];
  const [from, before] = ahead[next - 1];
  const [to, after] = ahead[next];
  return (
    before +
    ((after - before) * daysBetween(from, filed)) / daysBetween(from, to)
  );
}

/** A line shorter than this many months of decisions is not shown: USCIS
 * then takes many cases out of order, and the count says little */
const MIN_LINE_MONTHS = 3;

/** What the pages show of a filed case's place in the line: the cases before
 * it, rounded down to two digits, and those USCIS decides a month. Null when
 * the line is too short to say. */
export function placeInLine(
  line: FiledLine,
  filed: string,
): { ahead: number; perMonth: number } | null {
  const ahead = casesAhead(line, filed);
  if (ahead < MIN_LINE_MONTHS * line.perMonth) return null;
  const twoDigits = (count: number, round: (value: number) => number) => {
    const unit = 10 ** Math.max(0, Math.floor(Math.log10(count)) - 1);
    return round(count / unit) * unit;
  };
  return {
    ahead: twoDigits(ahead, Math.floor),
    perMonth: twoDigits(line.perMonth, Math.round),
  };
}

/** How fast the outcome settles while a case waits: CALIBRATION is how much
 * the queue can change over a whole wait, and a case that has waited as long
 * as the median has this share of that change behind it. In
 * data/uscis/calibrate.ts, ranges that settle like this did better in every
 * year than ranges that do not, and were about a sixth shorter. A faster
 * pace makes them shorter still, but they then hold clearly fewer cases than
 * the pages say. */
export const SETTLING = 0.5;

/** The percentiles (as CategoryRange.q, in months from the filing) for a
 * case filed on a date, before what it has already waited is taken into
 * account (rangeAfterWaiting). For a case filed after the newest quarter it
 * is the range of filing today. */
export function filedRange(
  range: CategoryRange,
  form: string,
  line: FiledLine | null,
  filed: string,
  settling = SETTLING,
): number[] {
  const waited =
    line === null ? 0 : Math.max(0, daysBetween(filed, line.asOf) / MONTH_DAYS);
  if (line === null || waited === 0) return range.q;
  const { median, level } = range;
  const change = Math.max(0, 1 - (settling * waited) / median);
  const q = planningRange(median, level, spreadOf(form, range.key), change);
  // as in categoryRanges, but up to when USCIS would get to this case, not
  // to the newest one
  if (line.slow)
    q[3] = Math.max(
      q[3],
      Math.min(
        waited + casesAhead(line, filed) / line.perMonth,
        median * CALIBRATION[level][4] ** change,
      ),
    );
  return q;
}
