import {
  addDays,
  addMonths,
  daysBetween,
  formatDateRange,
  formatShortDate,
  MONTH_DAYS,
} from "../dates";
import {
  formatMedian,
  LINE_BASIS,
  PRIORITY_DATE_TEXT,
  QUEUE_BASIS,
  rangeAfterWaiting,
  slowdownWarning,
} from "../estimate";
import { casesAhead, filedRange, placeInLine } from "../line";
import { USCIS_PROCESSING_TIMES_URL } from "../links";
import type { StageSpec } from "./paths";
import type { DateRange } from "./ranges";
import { formatDuration, fromToday, monthsToDays, shiftMonths } from "./ranges";
import type { Context, StageResult, StageStatus } from "./stage";
import { afterText } from "./stage";

// A USCIS step: a form's most likely range, counted from the day it starts.

export function uscisStage(
  spec: Extract<StageSpec, { kind: "uscis" }>,
  start: DateRange | null,
  status: StageStatus,
  { data, today }: Context,
): StageResult {
  const base = {
    spec,
    status,
    start,
    end: null,
    outer: null,
    days: null,
    outerDays: null,
    basis: [] as string[],
    warning: null,
    news: false,
    warningLabel: null,
    needs: null,
  };
  const range = data.ranges[`${spec.form}/${spec.category}`];
  if (range === undefined)
    return {
      ...base,
      headline:
        "No estimate: USCIS publishes no median processing time for these cases.",
    };
  if (range.priorityDate)
    return {
      ...base,
      // USCIS decides an I-130 whatever the priority date; the wait for the
      // date comes after. An I-485 it can decide only once the date is
      // current.
      headline: `USCIS’s median: ${formatMedian(range.median)}, ${
        spec.form === "I-130"
          ? "then you wait for your priority date"
          : "once your date is current"
      }`,
      basis: [
        PRIORITY_DATE_TEXT[spec.form]?.[spec.category] ??
          "The wait depends on your priority date.",
        // after an I-485 the next steps count from its filing, as usual
        ...(spec.form === "I-130"
          ? [
              "The next step counts from your priority date, not from this decision.",
            ]
          : []),
      ],
    };
  if (range.suppressed === "too few decisions")
    return {
      ...base,
      headline:
        "No estimate: USCIS decided too few of these cases last quarter.",
    };
  if (range.suppressed === "nearly stopped")
    return {
      ...base,
      headline: "No estimate: USCIS has nearly stopped deciding these cases.",
      basis: [
        `USCIS decided ${Math.round(
          (1 - (range.shockRatio ?? 0)) * 100,
        )}% fewer of them in ${
          data.quarterLabel
        } than its average over the four quarters before.`,
      ],
    };
  // a case under way has its own range and its place in the line, counted
  // from the middle of the month it was filed in
  const line = data.lines[`${spec.form}/${spec.category}`] ?? null;
  const filed =
    status === "current" && start !== null
      ? addDays(start.low, Math.floor(daysBetween(start.low, start.high) / 2))
      : null;
  const q =
    filed === null ? range.q : filedRange(range, spec.form, line, filed);
  // premium cases do not wait in the line
  const place =
    filed === null || line === null || range.premium
      ? null
      : placeInLine(line, filed);
  const shownLine =
    place === null || line === null
      ? {}
      : { line: { ...place, asOf: line.asOf } };
  const days = {
    low: monthsToDays(q[1]),
    high: monthsToDays(q[3]),
  };
  const outerDays = {
    low: monthsToDays(q[0]),
    high: monthsToDays(q[4]),
  };
  const basis = [
    `Based on USCIS’s median time of ${formatMedian(range.median)} for ${
      range.name === spec.form
        ? `the ${spec.form}`
        : `${spec.form} (${range.name})`
    } cases (${
      data.quarterLabel
    } data). Some cases take much less or much more time than the median, and the wait can change after you file. We expect about half of cases to be decided in the most likely range, and 8 in 10 in the wider one.`,
  ];
  if (range.premium)
    basis.push(
      "The median counts premium and regular cases together. With premium processing, USCIS acts within weeks; without it, expect the later end of the range, or longer.",
    );
  if (shownLine.line !== undefined)
    basis.push(
      `The cases before yours are at least that many: we count the cases waiting when you filed, less all that USCIS has decided since, up to ${formatShortDate(
        shownLine.line.asOf,
      )}. USCIS does not always decide the oldest first.`,
    );
  if (filed === null) {
    if (range.queueMonths !== null) basis.push(QUEUE_BASIS);
  } else if (
    line !== null &&
    q[3] > filedRange(range, spec.form, { ...line, slow: false }, filed)[3]
  )
    basis.push(LINE_BASIS);
  let warning = slowdownWarning(
    range,
    data.quarterLabel,
    filed === null || line === null
      ? null
      : casesAhead(line, filed) / line.perMonth,
  );
  let news = warning !== null;
  let warningLabel = news ? "USCIS deciding fewer cases" : null;
  if (start === null)
    return {
      ...base,
      days,
      outerDays,
      basis,
      warning,
      news,
      warningLabel,
      headline: `Most likely ${formatDuration(days)} ${afterText(spec)}`,
    };
  let end = shiftMonths(start, q[1], q[3]);
  let outer = shiftMonths(start, q[0], q[4]);
  // a case under way: the range of the cases that take longer than it has
  // waited so far; past the wider range, the next step counts from today,
  // the soonest it can start
  if (status === "current" && today !== null) {
    if (today > outer.high) {
      news = false;
      warningLabel = null;
      warning = `By our estimate, 9 in 10 cases are decided by ${formatShortDate(
        outer.high,
      )}. USCIS takes questions about cases outside its normal processing time: its tool says from which date, and how to ask.`;
      return {
        ...base,
        ...shownLine,
        warningLink: {
          href: USCIS_PROCESSING_TIMES_URL,
          text: "USCIS’s processing times tool",
        },
        end: { low: today, high: today },
        outer: { low: today, high: today },
        days,
        outerDays,
        basis,
        warning,
        news,
        warningLabel,
        headline: "Longer than 9 in 10 cases",
      };
    }
    if (today > end.high) {
      news = false;
      warningLabel = null;
      warning = `Your case has taken longer than most: the likely range ended ${formatShortDate(
        end.high,
      )}.`;
    }
    const earliest = rangeAfterWaiting(
      q,
      daysBetween(start.low, today) / MONTH_DAYS,
    );
    const latest = rangeAfterWaiting(
      q,
      daysBetween(start.high, today) / MONTH_DAYS,
    );
    // from today at the earliest: a date rounded down could be yesterday
    end = fromToday(
      {
        low: addMonths(start.low, earliest[1]),
        high: addMonths(start.high, latest[3]),
      },
      today,
    );
    outer = fromToday(
      {
        low: addMonths(start.low, earliest[0]),
        high: addMonths(start.high, latest[4]),
      },
      today,
    );
  }
  return {
    ...base,
    ...shownLine,
    end,
    outer,
    days,
    outerDays,
    basis,
    warning,
    news,
    warningLabel,
    headline: `Most likely ${formatDateRange(end)}`,
  };
}
