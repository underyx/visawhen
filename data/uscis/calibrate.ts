// Work out the numbers in components/estimate.ts that turn USCIS's median into
// a range for one case: CALIBRATION and SPREADS.
//
//     bun data/uscis/calibrate.ts
//
// This prints them, and how they would have done in the past. It changes no
// file: run it when a few quarters have been added to forms.json, and copy the
// tables over when they have moved.
//
// Two things make a case's wait differ from the median USCIS published before
// it was filed:
//
// 1. The queue changes while the case waits (CALIBRATION). For each category
//    of a form and each quarter t, the pages' own rules (categoryRanges) are
//    given only the quarters before t, as they would have been then. What the
//    typical case filed in t went on to wait is read from the later medians:
//    a case decided in quarter t+k after waiting 3k months was filed in t, so
//    it is where the median of quarter t+k meets 3k months. Its ratio to the
//    median before t is one row. Where the later medians have not met it yet,
//    the wait is only known to be longer than so far. Leaving such rows out
//    would leave out the longest waits, so the percentiles are worked out
//    from both (the Kaplan-Meier estimate).
// 2. Cases filed on one day do not take equally long (SPREADS). USCIS
//    publishes only medians per quarter, but its monthly report has the mean
//    of the same decisions for a few categories. Waits are skewed: in a
//    log-normal distribution the mean is exp(spread² / 2) times the median,
//    which gives the spread.
//
// The check at the end needs neither: the monthly report counts the cases
// pending for more than 6 months, so the share of the last 6 months' filings
// that was decided is known, and is compared with the share the ranges expect.
import { join } from "node:path";
import type { Form, MonthlyData, UscisData } from "../../api/uscis";
import {
  CALIBRATION,
  categoryRanges,
  longSlowdown,
  type PressureLevel,
  planningRange,
  shareDecided,
  spreadOf,
} from "../../components/estimate";
import { cleanData } from "../../components/uscis";
import { readJson } from "../lib/json";

const PERCENTILES = [0.1, 0.25, 0.5, 0.75, 0.9];
const LEVELS: PressureLevel[] = ["low", "typical", "high"];

const data = cleanData(
  await readJson<UscisData>(join(import.meta.dir, "forms.json")),
);
const { months } = await readJson<MonthlyData>(
  join(import.meta.dir, "monthly.json"),
);
const quarters = data.periods.map(({ quarter }) => quarter);

/** The form as it was known before a quarter's report */
const before = (form: Form, quarter: string): Form => ({
  ...form,
  quarters: Object.fromEntries(
    Object.entries(form.quarters).filter(([key]) => key < quarter),
  ),
});

const medianOf = (form: Form, quarter: string | undefined, key: string) =>
  form.quarters[quarter ?? ""]?.variants.find((variant) => variant.key === key)
    ?.processingTime ?? null;

// --- 1. how the queue changes -------------------------------------------------

interface Row {
  quarter: string;
  level: PressureLevel;
  shock: boolean;
  /** The median before, and in a long slowdown the queue (longSlowdown) */
  median: number;
  queue: number | null;
  /** The typical wait ÷ the median before; when not `known`, at least this */
  ratio: number;
  known: boolean;
}

/** The typical wait in months of the cases filed in the quarter at `index`,
 * or how long it is at least */
function typicalWait(
  form: Form,
  key: string,
  index: number,
): { months: number; known: boolean } {
  let last: { k: number; gap: number } | null = null;
  for (let k = 0; index + k < quarters.length; k++) {
    const median = medianOf(form, quarters[index + k], key);
    if (median === null) continue;
    const gap = median - 3 * k;
    if (gap <= 0) {
      const months =
        last === null
          ? median
          : 3 * (last.k + ((k - last.k) * last.gap) / (last.gap - gap));
      return { months, known: true };
    }
    last = { k, gap };
  }
  return { months: 3 * (last?.k ?? 0), known: false };
}

/** How long the category's queue is, in a long slowdown */
function queueOf(form: Form, key: string): number | null {
  const own = Object.keys(form.quarters)
    .sort()
    .map((quarter) =>
      form.quarters[quarter].variants.find((variant) => variant.key === key),
    );
  return longSlowdown(
    own.map((variant) =>
      variant === undefined ||
      variant.approved === null ||
      variant.denied === null
        ? null
        : variant.approved + variant.denied,
    ),
    own.map((variant) => variant?.pending ?? null),
  );
}

const rows = data.forms.flatMap((form) =>
  quarters.flatMap((quarter, index): Row[] => {
    // the newest quarter known then has to be the one just before
    if (index === 0 || form.quarters[quarters[index - 1]] === undefined)
      return [];
    return categoryRanges(before(form, quarter))
      .filter(
        ({ suppressed, priorityDate, median }) =>
          suppressed === null && !priorityDate && median > 0,
      )
      .map(({ key, level, shock, median }) => {
        const wait = typicalWait(form, key, index);
        return {
          quarter,
          level,
          shock,
          median,
          queue: queueOf(before(form, quarter), key),
          ratio: wait.months / median,
          known: wait.known,
        };
      });
  }),
);

/** The Kaplan-Meier estimate of the ratios' percentiles */
function percentiles(of: Row[]): number[] {
  const sorted = [...of].sort(
    (a, b) => a.ratio - b.ratio || Number(b.known) - Number(a.known),
  );
  return PERCENTILES.map((percentile) => {
    let above = 1;
    for (const [index, { ratio, known }] of sorted.entries()) {
      if (known) above *= 1 - 1 / (sorted.length - index);
      if (1 - above >= percentile - 1e-12) return ratio;
    }
    return Number.NaN;
  });
}

const calibrate = (of: Row[]) =>
  Object.fromEntries(
    LEVELS.map((level) => [
      level,
      percentiles(of.filter((row) => row.level === level)),
    ]),
  ) as Record<PressureLevel, number[]>;

/** The share of the rows inside the band between two percentiles, of those
 * whose wait is known well enough to tell */
function held(
  of: Row[],
  table: Record<PressureLevel, readonly number[]>,
  low: number,
  high: number,
): string {
  const told = of.filter(
    ({ known, ratio, level }) => known || ratio > table[level][high],
  );
  const inside = told.filter(
    ({ ratio, level }) =>
      ratio >= table[level][low] && ratio <= table[level][high],
  );
  return `${Math.round((100 * inside.length) / told.length)}% of ${told.length}`;
}

console.log("CALIBRATION: the typical wait ÷ the median before");
const table = calibrate(rows);
for (const level of LEVELS) {
  const of = rows.filter((row) => row.level === level);
  console.log(
    `  ${level}: [${table[level].map((ratio) => ratio.toFixed(2)).join(", ")}]` +
      ` from ${of.length} (${of.filter(({ known }) => !known).length} still waiting);` +
      ` now [${CALIBRATION[level].join(", ")}]`,
  );
}
console.log("  each year against a table from the other years:");
for (const year of [...new Set(rows.map((row) => row.quarter.slice(0, 4)))]) {
  const inYear = ({ quarter }: Row) => quarter.startsWith(year);
  const others = calibrate(rows.filter((row) => !inYear(row)));
  const of = rows.filter(inYear);
  console.log(
    `  ${year}: p25-p75 held ${held(of, others, 1, 3)}, p10-p90 ${held(of, others, 0, 4)}`,
  );
}
console.log(
  `  after a sharp drop in decisions, p10-p90 held ${held(
    rows.filter(({ shock }) => shock),
    table,
    0,
    4,
  )}`,
);

console.log(
  "  in a long slowdown, the typical wait ÷ the median before, and ÷ the queue:",
);
const slow = rows.filter(({ queue }) => queue !== null);
for (const [name, of] of [
  ["before 2024-Q4", slow.filter(({ quarter }) => quarter < "2024-Q4")],
  ["since 2024-Q4", slow.filter(({ quarter }) => quarter >= "2024-Q4")],
] as const) {
  const toQueue = of.map((row) => ({
    ...row,
    ratio: (row.ratio * row.median) / row.queue!,
  }));
  const show = (ratios: number[]) =>
    `[${ratios.map((ratio) => ratio.toFixed(2)).join(", ")}]`;
  console.log(
    `  ${name}: ${show(percentiles(of))} and ${show(percentiles(toQueue))} from ${of.length} (${of.filter(({ known }) => !known).length} still waiting)`,
  );
}

// --- 2. how cases differ ------------------------------------------------------

/** The monthly report's row for a category of the quarterly one: it has the
 * N-400 in one row, nearly all of it civilian */
const monthlyKey = (form: string, key: string) =>
  form === "N-400" && key === "civilian" ? "all" : key;

console.log("\nSPREADS: from the mean ÷ the median of a quarter's decisions");
/** The months of a quarter, "2026-07" to "2026-09" */
const monthsOf = (start: string) =>
  [0, 1, 2].map((offset) => {
    const date = new Date(start);
    date.setUTCMonth(date.getUTCMonth() + offset);
    return date.toISOString().slice(0, 7);
  });
const spreads = new Map<
  string,
  { form: string; key: string; logs: number[] }
>();
for (const { quarter, start } of data.periods) {
  for (const form of data.forms) {
    for (const { key, processingTime } of form.quarters[quarter]?.variants ??
      []) {
      const reports = monthsOf(start).map(
        (month) =>
          months[month]?.forms[form.form]?.[monthlyKey(form.form, key)],
      );
      if (!processingTime || reports.some((report) => report === undefined))
        continue;
      let decided = 0;
      let waited = 0;
      for (const report of reports) {
        const decisions = report!.approved + report!.denied;
        decided += decisions;
        waited += decisions * report!.averageMonths;
      }
      const name = `${form.form}/${key}`;
      const known = spreads.get(name) ?? { form: form.form, key, logs: [] };
      known.logs.push(Math.log(Math.max(1, waited / decided / processingTime)));
      spreads.set(name, known);
    }
  }
}
for (const [name, { form, key, logs }] of spreads) {
  const mean = logs.reduce((sum, log) => sum + log, 0) / logs.length;
  console.log(
    `  ${name}: ${Math.sqrt(2 * mean).toFixed(2)} from ${logs.length} quarters; now ${spreadOf(form, key)}`,
  );
}

// --- the check ----------------------------------------------------------------

console.log(
  "\nCheck: of the last 6 months' filings, the share decided, and the share expected",
);
const monthKeys = Object.keys(months).sort();
for (const { form: number, key } of spreads.values()) {
  const form = data.forms.find((each) => each.form === number)!;
  const actual: number[] = [];
  const expected: number[] = [];
  const alone: number[] = [];
  for (const [index, { end }] of data.periods.entries()) {
    const newest = monthKeys.indexOf(end.slice(0, 7));
    // the range as of two quarters before, when those cases were filed
    const range = categoryRanges(before(form, quarters[index - 1] ?? "")).find(
      (each) => each.key === key,
    );
    if (newest < 5 || range === undefined) continue;
    const reports = monthKeys
      .slice(newest - 5, newest + 1)
      .map((month) => months[month].forms[number]?.[monthlyKey(number, key)]);
    if (reports.some((report) => report === undefined)) continue;
    const received = reports.reduce((sum, report) => sum + report!.received, 0);
    const { pending, pendingOver6Months } = reports[5]!;
    actual.push(1 - (pending - pendingOver6Months) / received);
    // filed evenly over the 6 months, so waiting 0 to 6 months by now
    const ages = Array.from({ length: 24 }, (_, i) => (i + 0.5) / 4);
    const average = (q: number[]) =>
      ages.reduce((sum, age) => sum + shareDecided(q, age), 0) / ages.length;
    expected.push(average(range.q));
    alone.push(average(planningRange(range.median, range.level, 0)));
  }
  if (actual.length === 0) continue;
  const percent = (shares: number[]) =>
    `${((100 * shares.reduce((sum, share) => sum + share, 0)) / shares.length).toFixed(0)}%`;
  console.log(
    `  ${number}/${key}: ${percent(actual)} decided, ${percent(expected)} expected (${percent(alone)} without the spread), ${actual.length} quarters`,
  );
}
