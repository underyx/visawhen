import type { Form } from "../api/uscis";
import {
  categoryName,
  HEADLINE_CATEGORY,
  type QuarterPoint,
  STALLED_RATIO,
} from "./uscis";

// How long someone filing a USCIS form today should plan for, and when not to
// say. Everything the range rests on is in this file: the two tables behind
// it, and the rules that pick a row or suppress the range.
//
// The range is for one case. It starts from USCIS's own median processing time
// for the visitor's category (the newest quarter's, which is one quarter old by
// the time anyone reads it). Two things take a case away from that median: the
// queue changes while the case waits (CALIBRATION), and cases filed on the
// same day do not take equally long (SPREADS). planningRange puts the two
// together.
//
// data/uscis/calibrate.ts works out both tables from forms.json and
// monthly.json, says how, and checks them against the past. Any change to
// these numbers should come from running it.

/** How the queue changes: the 10th, 25th, 50th, 75th and 90th percentile of
 * the wait of the typical case filed in a quarter ÷ USCIS's median for the
 * quarter before, by the pressure level of the quarter before. From 787
 * categories and quarters filed between 2021 and 2026. Against a table made
 * from the other years, each year's p25-p75 held 44% to 63% of the outcomes
 * and its p10-p90 73% to 86%. */
export const CALIBRATION = {
  low: [0.46, 0.6, 0.79, 1.0, 1.38],
  typical: [0.51, 0.78, 1.03, 1.35, 1.84],
  high: [0.62, 0.89, 1.29, 2.05, 3.96],
} as const;

/** How cases differ: the spread of the waits of the cases USCIS decided in one
 * quarter, as the standard deviation of their logarithm, per form and category
 * (Variant.key). 0.7 means that a case at the 90th percentile waits 2.5 times
 * the median, 0.4 that it waits 1.7 times. From the mean processing time in
 * USCIS's monthly report, which covers only these categories, against the
 * median. */
const SPREADS: Record<string, Record<string, number>> = {
  "I-360": { all: 1.2 },
  "I-485": {
    family: 0.8,
    employment: 1.0,
    asylum: 0.6,
    refugee: 0.75,
    cuban: 0.75,
    other: 0.9,
  },
  "I-751": { all: 0.4 },
  "N-400": { civilian: 0.55 },
};

/** For the other categories: about the middle of SPREADS. It also fits what
 * USCIS's processing times page gave for 2023-24, the time within which it
 * decided 80% of an office's cases: for the larger forms 1.2 to 2.7 times
 * the national median, where 0.7 makes it 1.8 times. */
const DEFAULT_SPREAD = 0.7;

export const spreadOf = (form: string, key: string): number =>
  SPREADS[form]?.[key] ?? DEFAULT_SPREAD;

export type PressureLevel = keyof typeof CALIBRATION;

/** The time to clear the backlog runs at about 1.75x USCIS's median in a
 * normal quarter; pressure is how far from that it is now. */
const TYPICAL_PILE_TO_MEDIAN = 1.75;

/** Which row of the calibration applies: how the time to clear the backlog at
 * the newest quarter's pace compares with USCIS's median, relative to the
 * usual 1.75x. More than 1.5x the usual is high, less than 1/1.5 of it low. */
export function pressureLevel(
  pileMonths: number | null,
  median: number,
): PressureLevel {
  if (pileMonths === null || median <= 0) return "typical";
  const pressure = pileMonths / median / TYPICAL_PILE_TO_MEDIAN;
  if (pressure > 1.5) return "high";
  if (pressure < 1 / 1.5) return "low";
  return "typical";
}

/** Whether decisions just collapsed: the newest quarter's decisions (the last
 * value) fell below 60% of the average of the four quarters before it. All
 * four have to be known. USCIS's median lags a slowdown by a quarter or two,
 * so the pages use the high row when this trips. `ratio` is the newest
 * quarter ÷ that average, or null when it cannot be computed. */
export function decisionShock(history: (number | null)[]): {
  shock: boolean;
  ratio: number | null;
} {
  const latest = history[history.length - 1];
  const previous = history.slice(-5, -1);
  if (
    latest === null ||
    latest === undefined ||
    previous.length < 4 ||
    previous.some((value) => value === null)
  )
    return { shock: false, ratio: null };
  const average =
    (previous as number[]).reduce((sum, value) => sum + value, 0) / 4;
  if (average === 0) return { shock: false, ratio: null };
  const ratio = latest / average;
  return { shock: ratio < 0.6, ratio };
}

/** How many standard deviations from the middle of a normal distribution the
 * 10th, 25th, 50th, 75th and 90th percentile are */
const Z = [-1.2816, -0.6745, 0, 0.6745, 1.2816];

/** The 10th, 25th, 50th, 75th and 90th percentile of one case's wait in
 * months, unrounded: the calibration row, widened by the spread. The two are
 * independent, so their distances from the middle, on a logarithmic scale, add
 * up as the sides of a right triangle do. The pages round each value once,
 * where they show it (formatRangeMonths, and addMonths for the dates), so that
 * no range is rounded twice. `change` is how much of the queue's change is
 * still to come: all of it for a case filed now, less for one that has waited
 * a while (filedRange in line.ts). */
export function planningRange(
  median: number,
  level: PressureLevel,
  spread: number,
  change = 1,
): number[] {
  const row = CALIBRATION[level].map((multiplier) => multiplier ** change);
  return row.map(
    (multiplier, index) =>
      median *
      row[2] *
      Math.exp(
        Math.sign(Z[index]) *
          Math.hypot(Math.log(multiplier / row[2]), Z[index] * spread),
      ),
  );
}

/** The share of a normal distribution below `z` (Abramowitz and Stegun
 * 26.2.17, good to 7 decimals) */
function normalShare(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const tail =
    (Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)) *
    t *
    (0.31938153 +
      t *
        (-0.356563782 +
          t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z > 0 ? 1 - tail : tail;
}

/** y at x on the line through five points. Past an end it goes on along the
 * line from the middle point to that end, since the last two points can be
 * close (a long slowdown moves the 75th percentile towards the 90th). */
function interpolate(xs: number[], ys: number[], x: number): number {
  const line = (from: number, to: number) =>
    ys[from] + ((x - xs[from]) * (ys[to] - ys[from])) / (xs[to] - xs[from]);
  if (x <= xs[0]) return line(2, 0);
  if (x > xs[4]) return line(2, 4);
  const next = xs.findIndex((each) => x <= each);
  return line(next - 1, next);
}

/** The share of cases decided within some months, by a range's percentiles
 * (CategoryRange.q) */
export function shareDecided(q: number[], months: number): number {
  if (months <= 0) return 0;
  return normalShare(interpolate(q.map(Math.log), Z, Math.log(months)));
}

/** The range of a case that has waited some months already and is still
 * undecided: the same percentiles, of only the cases that take longer than
 * that. In months from the filing, like `q`, and all past `waited`. */
export function rangeAfterWaiting(q: number[], waited: number): number[] {
  const decided = shareDecided(q, waited);
  if (decided === 0) return q;
  const logs = q.map(Math.log);
  return Z.map((z) => {
    const share = decided + normalShare(z) * (1 - decided);
    let low = -8;
    let high = 8;
    for (let step = 0; step < 40; step++) {
      const middle = (low + high) / 2;
      if (normalShare(middle) < share) low = middle;
      else high = middle;
    }
    return Math.max(waited, Math.exp(interpolate(Z, logs, high)));
  });
}

/** The newest quarter's decisions, below this share of the average quarter of
 * the two years that ended a year ago, are a long slowdown (longSlowdown) */
const LONG_SLOWDOWN_RATIO = 0.6;

/** How long the queue is in a long slowdown: the months USCIS would need to
 * decide everyone waiting now at the pace of its last four quarters. Null
 * when there is no long slowdown.
 *
 * decisionShock compares a quarter with the four before it, so a slowdown
 * that lasts a year becomes its own "usual", and USCIS's median trails the
 * wait of the people filing now, since it is of the cases it did decide. So
 * the comparison here is with the two years before the last four quarters,
 * and the queue has to have grown over the last year. categoryRanges then
 * moves the later end of the most likely range out to this many months, but
 * no further than the 90th percentile of the typical wait (CALIBRATION).
 *
 * In the 95 long slowdowns data/uscis/calibrate.ts finds, the typical wait
 * came out as in the high row overall, but the ones since Oct-Dec 2024 were
 * longer: half of them over 1.7 times the median before (1.3 in the high
 * row), and most about as long as this queue or somewhat shorter. */
export function longSlowdown(
  history: (number | null)[],
  pending: (number | null)[],
): number | null {
  const lastYear = history.slice(-4);
  const before = history
    .slice(-12, -4)
    .filter((value): value is number => value !== null);
  const now = pending[pending.length - 1] ?? null;
  const yearAgo = pending[pending.length - 5] ?? null;
  if (
    lastYear.length < 4 ||
    lastYear.some((value) => value === null) ||
    before.length < 4 ||
    now === null ||
    yearAgo === null ||
    now <= yearAgo
  )
    return null;
  const usual = before.reduce((sum, value) => sum + value, 0) / before.length;
  const decided = (lastYear as number[]).reduce((sum, value) => sum + value, 0);
  if (decided === 0 || (lastYear[3] as number) >= LONG_SLOWDOWN_RATIO * usual)
    return null;
  return now / (decided / 12);
}

/** Categories (Variant.key, per form) whose wait depends on the visitor's
 * priority date and the Visa Bulletin, not on USCIS's pace, so a range from
 * the median would mislead. */
const PRIORITY_DATE_CATEGORIES: Record<string, string[]> = {
  "I-130": ["all-other-relative"],
  "I-485": ["employment"],
};

/** Where this site lists today's cutoff dates for each category in
 * PRIORITY_DATE_CATEGORIES (Variant.key): the family or employment table
 * of the Visa Bulletin page */
export const PRIORITY_DATE_CUTOFFS: Record<string, string> = {
  "all-other-relative": "/visa-bulletin#family",
  employment: "/visa-bulletin#employment",
};

/** What a priority-date category's wait is, per form and category of
 * PRIORITY_DATE_CATEGORIES, for the timeline's USCIS step (uscisStage in
 * timeline/uscis.ts, under its headline with the median) and the "Priority date"
 * chip of the USCIS pages (uscisCases in UscisCases.tsx). USCIS does decide
 * many of these each quarter (7,951 I-130 preference petitions approved and
 * 8,883 denied in Apr-Jun 2026), so the text must not say they wait
 * unapproved; the point is that USCIS's decision is not the end of the
 * wait. */
export const PRIORITY_DATE_TEXT: Record<string, Record<string, string>> = {
  "I-130": {
    "all-other-relative":
      "USCIS’s approval is only the first step. When your relative can immigrate depends on the priority date.",
  },
  "I-485": {
    employment:
      "USCIS can approve the I-485 only once your priority date is current, so your wait depends on it. USCIS’s median counts only cases whose dates were already current.",
  },
};

/** Forms and their categories (Variant.key; "*" for every one) for which
 * USCIS offers premium processing: for an extra fee, it acts on a case
 * within a set number of days, far sooner than the median, which counts
 * premium and regular cases together. What to tell a visitor about it. */
export const PREMIUM_PROCESSING: Record<
  string,
  { categories: string[]; note: string }
> = {
  "I-129": {
    categories: ["*"],
    note: "For an extra fee, you can ask for premium processing of most I-129 petitions, and USCIS then acts within 15 business days. USCIS's median includes these fast cases, so without premium processing, expect the later end of the range, or longer.",
  },
  "I-140": {
    categories: ["*"],
    note: "For an extra fee, you can ask for premium processing of most I-140 petitions, and USCIS then acts within 15 business days (45 for some, such as national interest waivers). USCIS's median includes these fast cases, so without premium processing, expect the later end of the range, or longer.",
  },
  "I-539": {
    categories: [],
    note: "For an extra fee, you can ask for premium processing of some changes of status, such as to F, J or M, and USCIS then acts within 30 days. USCIS's median includes these fast cases.",
  },
  "I-765": {
    categories: [],
    note: "For an extra fee, you can ask for premium processing of some work permits, such as OPT and STEM OPT for F-1 students (in Other Categories), and USCIS then acts within 30 days. USCIS's median includes these fast cases.",
  },
};

/** Whether all (or nearly all) of a category's cases can be
 * premium-processed (PREMIUM_PROCESSING), so its median mixes weeks-long
 * premium cases with regular ones. */
export function premiumCategory(form: string, key: string): boolean {
  const categories = PREMIUM_PROCESSING[form]?.categories ?? [];
  return categories.includes("*") || categories.includes(key);
}

/** Below this many decisions in a quarter, the median, and the time to clear
 * the backlog at the quarter's pace, are too noisy to plan on. */
const MIN_DECISIONS = 100;

// Below STALLED_RATIO of the four previous quarters' average, decisions
// have nearly stopped: the median then describes the few cases USCIS still
// decided, and the calibration has almost no past quarters like it.

/** Why a category gets no range. */
export type Suppression = "too few decisions" | "nearly stopped";

/** One category of a form, as the "If you file today" table and headline
 * show it. */
export interface CategoryRange {
  /** The category (Variant.key) */
  key: string;
  /** The all-forms report's row title */
  title: string;
  /** What to call the category: "Immediate Relative", "Advance Parole", or
   * the form number when the form has just the one category */
  name: string;
  received: number | null;
  /** USCIS's median processing time in months, newest quarter */
  median: number;
  level: PressureLevel;
  shock: boolean;
  /** Newest quarter's decisions ÷ the four quarters before, when known */
  shockRatio: number | null;
  /** Why there is no range, or null when there is one */
  suppressed: Suppression | null;
  /** Waits on the Visa Bulletin: no range */
  priorityDate: boolean;
  /** Its cases can be premium-processed (premiumCategory): the range is for
   * the median of premium and regular cases together */
  premium: boolean;
  /** In a long slowdown that moves the range's later end, the months USCIS
   * would need to decide everyone waiting now at the last year's pace
   * (longSlowdown); null otherwise */
  queueMonths: number | null;
  /** The wait in months at the 10th, 25th, 50th, 75th and 90th percentile;
   * with `queueMonths`, the fourth is the queue's length instead, up to a
   * limit (longSlowdown) */
  q: number[];
}

/** The planning range for every category of the form that has a USCIS
 * median in the form's newest quarter, in the report's order. */
export function categoryRanges(form: Form): CategoryRange[] {
  const quarters = Object.keys(form.quarters).sort();
  const latest = quarters[quarters.length - 1];
  if (latest === undefined) return [];
  const variants = form.quarters[latest].variants;
  return variants
    .filter((variant) => variant.processingTime !== null)
    .map((variant) => {
      const median = variant.processingTime as number;
      const own = quarters.map((quarter) =>
        form.quarters[quarter].variants.find(({ key }) => key === variant.key),
      );
      const history = own.map((same) =>
        same === undefined || same.approved === null || same.denied === null
          ? null
          : same.approved + same.denied,
      );
      const completions = history[history.length - 1];
      const pileMonths =
        completions === null || completions === 0 || variant.pending === null
          ? null
          : variant.pending / (completions / 3);
      const { shock, ratio } = decisionShock(history);
      const premium = premiumCategory(form.form, variant.key);
      const pressure = pressureLevel(pileMonths, median);
      // A small pile for the median reads as USCIS catching up (the low
      // row), but where most cases can be premium-processed it is small
      // because premium cases clear in weeks: the I-129's 192,712 pending
      // in Apr–Jun 2026 took 3.2 months to clear against a 9.5-month
      // median, and the low row put the whole most likely range, 5.5-9.1
      // months, below that median. Such a category gets the typical row.
      const level = shock
        ? "high"
        : premium && pressure === "low"
          ? "typical"
          : pressure;
      const q = planningRange(median, level, spreadOf(form.form, variant.key));
      const queue = longSlowdown(
        history,
        own.map((same) => same?.pending ?? null),
      );
      const queueMonths = queue !== null && queue > q[3] ? queue : null;
      if (queueMonths !== null)
        q[3] = Math.max(
          q[3],
          Math.min(queueMonths, planningRange(median, level, 0)[4]),
        );
      return {
        key: variant.key,
        title: variant.title,
        name: categoryName(variant, form, variants.length),
        received: variant.received,
        median,
        level,
        shock,
        shockRatio: ratio,
        suppressed:
          completions === null || completions < MIN_DECISIONS
            ? "too few decisions"
            : ratio !== null && ratio < STALLED_RATIO
              ? "nearly stopped"
              : null,
        priorityDate: (PRIORITY_DATE_CATEGORIES[form.form] ?? []).includes(
          variant.key,
        ),
        premium,
        queueMonths,
        q,
      };
    });
}

/** Whether a range's later end is worth a warning, and its text: USCIS
 * deciding far fewer of the cases than usual, and in a long slowdown how
 * long the queue is now. Null when neither applies. The USCIS pages and the
 * timelines show it behind the same chip. For a case already filed, `before`
 * is how many months USCIS would need for the cases filed before it, and the
 * range is that case's (line.ts). */
export function slowdownWarning(
  range: CategoryRange,
  quarterLabel: string,
  before: number | null = null,
): string | null {
  const { shock, shockRatio, queueMonths, q } = range;
  const fewer =
    shock && shockRatio !== null
      ? `USCIS decided ${Math.round(
          (1 - shockRatio) * 100,
        )}% fewer of these cases in ${quarterLabel} than its average over the four quarters before.`
      : null;
  if (queueMonths === null)
    return fewer === null
      ? null
      : `${fewer} Plan for the later end of the range.`;
  const slower =
    fewer ??
    "USCIS has been deciding far fewer of these cases for more than a year.";
  if (before !== null)
    return before < 1
      ? `${slower} Plan for the later end of the range.`
      : `${slower} At its pace of the last year, it would need about ${formatWholeMonths(
          before,
        )} to decide the cases filed before yours. Plan for the later end of the range.`;
  return `${slower} At its pace of the last year, it would need about ${Math.round(
    queueMonths,
  )} months to decide everyone waiting now. ${
    queueMonths > q[4]
      ? "Your case could take longer than this range."
      : "Plan for the later end of the range."
  }`;
}

/** What a range in a long slowdown rests on besides the median, for "How we
 * worked this out" */
export const QUEUE_BASIS =
  "USCIS has been deciding far fewer of these cases for more than a year, so the later end of the most likely range counts the queue instead: how long USCIS would need to decide everyone waiting now, at its pace of the last year.";

/** The same for a case already filed, whose own place in the line counts
 * (filedRange in line.ts) */
export const LINE_BASIS =
  "USCIS has been deciding far fewer of these cases for more than a year, so the later end of the most likely range counts the line instead: how long USCIS would need to decide the cases filed before yours, at its pace of the last year.";

/** The range a page leads with: the category with the most applications
 * received, among those that have a range at all. Null when none does. */
export function headlineRange(
  ranges: CategoryRange[],
  form: string,
): CategoryRange | null {
  // the category most of the form's visitors are in, when it has a range;
  // no other category stands in for it
  const preferred = ranges.find(
    (range) => range.key === HEADLINE_CATEGORY[form],
  );
  if (preferred !== undefined)
    return !preferred.priorityDate && preferred.suppressed === null
      ? preferred
      : null;
  return ranges
    .filter((range) => !range.priorityDate && range.suppressed === null)
    .reduce<CategoryRange | null>(
      (best, range) =>
        best === null || (range.received ?? 0) > (best.received ?? 0)
          ? range
          : best,
      null,
    );
}

/** A range of months, "11–22 months" or "2.8–5.5 months": whole months,
 * but one decimal on both ends when the range starts below three months. */
export function formatRangeMonths(
  low: number,
  high: number,
  unit = "months",
): string {
  const format = (months: number) =>
    low < 3 ? months.toFixed(1) : String(Math.round(months));
  const from = format(low);
  const to = format(high);
  return from === to ? `about ${from} ${unit}` : `${from}–${to} ${unit}`;
}

/** "1 month" or "19 months" */
function formatWholeMonths(months: number): string {
  const whole = Math.round(months);
  return `${whole} ${whole === 1 ? "month" : "months"}`;
}

/** USCIS's median as it publishes it, to a tenth of a month: "13.0 months". */
export function formatMedian(months: number): string {
  return `${months.toFixed(1)} months`;
}

const TOO_FEW_DECISIONS = "too few decisions";

/** The fewest cases an office's pile has to change by to count as USCIS
 * moving cases (casesMovedQuarters). */
const MOVED_MIN_CASES = 100;

/** The quarters (QuarterPoint.quarter) in which an office's pending count
 * more than doubled or halved since the quarter before: USCIS moving cases
 * between offices, not the office speeding up or falling behind. Worked out
 * from all of the office's categories together (`total`) and applied to
 * every one of them: a small category's count swings that much on its own
 * (2 to 6), and a category that got fewer of the moved cases than the others
 * would read as the office falling behind (Jacksonville's I-130 immediate
 * relatives went from 3,237 to 6,299 in Apr-Jun 2026, its total from 3,383
 * to 16,206). A change of fewer than `minimum` cases (40 to 90 at a small
 * office) is no sign of a move either way. */
export function casesMovedQuarters(
  total: QuarterPoint[],
  minimum = MOVED_MIN_CASES,
): string[] {
  return total
    .filter((point, index) => {
      const previous = total[index - 1]?.pending ?? null;
      return (
        point.pending !== null &&
        previous !== null &&
        Math.abs(point.pending - previous) >= minimum &&
        (point.pending > 2 * previous || point.pending < 0.5 * previous)
      );
    })
    .map(({ quarter }) => quarter);
}

/** A category's own pile counts as cases moved or routed in or out when it
 * changed by at least this many cases, and either more than doubled or
 * halved, or grew by half while the category's receipts at least doubled:
 * new filings routed to the office. The Baltimore office's employment-based
 * I-485s went from 3,272 to 6,302 in Apr–Jun 2026 as its receipts of them
 * went from 1,167 to 3,766, while its total grew 20%. */
const MOVED_CATEGORY_MIN_CASES = 500;

/** The quarters in which USCIS moved (or routed) cases in or out of one
 * category of an office's (`points`): those of the office's total
 * (casesMovedQuarters), and those of the category's own pile
 * (MOVED_CATEGORY_MIN_CASES). */
export function categoryMovedQuarters(
  total: QuarterPoint[],
  points: QuarterPoint[],
): string[] {
  const own = points
    .filter((point, index) => {
      const previous = points[index - 1];
      if (
        previous === undefined ||
        point.pending === null ||
        previous.pending === null ||
        Math.abs(point.pending - previous.pending) < MOVED_CATEGORY_MIN_CASES
      )
        return false;
      const routed =
        point.received !== null &&
        previous.received !== null &&
        previous.received > 0 &&
        point.received >= 2 * previous.received;
      return (
        point.pending > 2 * previous.pending ||
        point.pending < 0.5 * previous.pending ||
        (routed && point.pending >= 1.5 * previous.pending)
      );
    })
    .map(({ quarter }) => quarter);
  return [...new Set([...casesMovedQuarters(total), ...own])].sort();
}

/** Whether cases moved in or out in a quarter of `moved`, going by the
 * points' pending count; null in other quarters. */
export function movedDirection(
  points: QuarterPoint[],
  moved: readonly string[],
  quarter: string,
): "in" | "out" | null {
  if (!moved.includes(quarter)) return null;
  const index = points.findIndex((point) => point.quarter === quarter);
  const current = points[index]?.pending ?? null;
  const previous = points[index - 1]?.pending ?? null;
  if (current === null || previous === null) return null;
  return current >= previous ? "in" : "out";
}

/** The quarters of `moved` in which the office's receipts also jumped, by
 * half or more and at least 100: new filings USCIS routed to the office,
 * not people filing there. In Apr–Jun 2026 the I-130 field offices together
 * received 159,365 petitions, up from 50,697, while USCIS received 166,322
 * nationwide, as many as the quarter before. */
export function routedQuarters(
  points: QuarterPoint[],
  moved: readonly string[],
): string[] {
  return points
    .filter((point, index) => {
      const previous = points[index - 1]?.received ?? null;
      return (
        moved.includes(point.quarter) &&
        point.received !== null &&
        previous !== null &&
        point.received >= 1.5 * previous &&
        point.received - previous >= 100
      );
    })
    .map(({ quarter }) => quarter);
}

/** Why the time to clear the backlog at one quarter's pace would mislead, or
 * null when it would not (or cannot be worked out at all): fewer than 100
 * decisions to divide by. In a quarter in which USCIS moved cases between
 * offices, the pages show it, saying the pile includes the cases moved. */
export function clearingSuppressed(point: QuarterPoint): string | null {
  if (point.completions === null) return null;
  if (point.completions < MIN_DECISIONS) return TOO_FEW_DECISIONS;
  return null;
}

/** The points with no time to clear the backlog for the quarters where
 * clearingSuppressed says it would mislead, so the charts and the cards
 * leave the same quarters out. */
export function withoutMisleadingClearing(
  points: QuarterPoint[],
): QuarterPoint[] {
  return points.map((point) =>
    point.waitMonths !== null && clearingSuppressed(point) !== null
      ? { ...point, waitMonths: null }
      : point,
  );
}

/** The time to clear a backlog at the pace of the four quarters to
 * `quarter`: its pending count ÷ the decisions of those four quarters per
 * month. Steadier than one quarter's pace, which the cards show. Null unless
 * the pending count and all four quarters' decisions, at least
 * MIN_DECISIONS of them, are known. */
export function fourQuarterClearing(
  points: QuarterPoint[],
  quarter: string,
): { months: number; approximate: boolean } | null {
  const index = points.findIndex((point) => point.quarter === quarter);
  if (index < 3) return null;
  const window = points.slice(index - 3, index + 1);
  const pending = window[3].pending;
  if (
    pending === null ||
    window.some(({ completions }) => completions === null)
  )
    return null;
  const decided = window.reduce(
    (sum, { completions }) => sum + (completions ?? 0),
    0,
  );
  if (decided < MIN_DECISIONS) return null;
  return {
    months: pending / (decided / 12),
    approximate: window.some(({ approximate }) => approximate),
  };
}

/** How far apart an office's time to clear its backlog and the national one
 * have to be, as a ratio, before the office page calls one longer or
 * shorter. A backtest over every quarter of the N-400 offices, and of the
 * I-130 (immediate relatives) and I-485 (family) offices' categories the
 * pages open with, scored each verdict against how long the backlogs really
 * took to clear. At ±20% on single quarters against the national totals,
 * "longer" was right 41% (N-400), 59% (I-130) and 49% (I-485) of the time,
 * and the verdict flipped in 37% to 43% of quarters. At 1.5 times on
 * four-quarter paces (fourQuarterClearing), with I-130 and I-485 field
 * offices compared with the field offices alone, "longer" was right 66%, 69%
 * and 71% of the time and "shorter" 83% to 85%, the office was on the side
 * the page said 86% to 97% of the time, and the verdict flipped in 12% to
 * 19% of quarters. */
export const CLEARING_COMPARISON_FACTOR = 1.5;

/** Whether an office's time to clear its backlog is clearly longer or
 * shorter than the national one, or too close to call */
export function compareClearing(
  office: number,
  national: number,
): "longer" | "shorter" | "close" {
  if (office > national * CLEARING_COMPARISON_FACTOR) return "longer";
  if (office * CLEARING_COMPARISON_FACTOR < national) return "shorter";
  return "close";
}
