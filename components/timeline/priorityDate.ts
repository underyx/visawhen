import { formatMonthYear, signedChange } from "../dates";
import {
  cutoffDirection,
  formatBulletinMonth,
  formatCutoff,
  formatMonths as formatWholeMonths,
  isDate,
} from "../visaBulletin";
import type { BulletinCell } from "./data";
import type { StageSpec } from "./paths";
import type { DateRange } from "./ranges";
import { monthNumber, monthOf } from "./ranges";
import type { Context, StageResult, StageStatus } from "./stage";

// A step that waits for a priority date: the Visa Bulletin's cutoffs and how
// far they moved, never when they will reach a date.

/** "moved forward 4 months", "did not move", "moved back 3 months" */
function movedText(months: number): string {
  if (months === 0) return "did not move";
  return `moved ${months > 0 ? "forward" : "back"} ${formatWholeMonths(
    months,
  )}`;
}

export function priorityDateStage(
  spec: Extract<StageSpec, { kind: "priority-date" }>,
  start: DateRange | null,
  status: StageStatus,
  { data, inputs }: Context,
  priorityMonth: string | null,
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
  const bulletin = data.bulletin;
  const cell = bulletin?.cells[inputs.category]?.[inputs.area];
  if (bulletin === null || cell === undefined)
    return {
      ...base,
      needs: "bulletin",
      headline: "Choose your category and country of birth above",
    };
  const month = formatBulletinMonth(bulletin.month);
  const basis: string[] = [];
  let headline: string;
  if (cell.final === "C") {
    headline = `Current in the ${month} Visa Bulletin: there is no line`;
    basis.push(
      "You can get your visa or green card whatever your priority date is, as long as the category stays current.",
    );
  } else if (cell.final === "U") {
    headline = `Unavailable in the ${month} Visa Bulletin`;
    basis.push(
      "No visas are left in this category this month, whatever your priority date is. The line usually opens again in October, when the US government’s year starts.",
    );
  } else {
    headline = `Final Action Date ${formatCutoff(
      cell.final,
    )} in the ${month} Visa Bulletin`;
    basis.push(
      `You can get your visa or green card once your priority date is earlier than this date. Dates for Filing: ${formatCutoff(
        cell.filing,
      )}; with that chart, you can send your documents to NVC, and in the US, USCIS says each month which chart decides when you can file the I-485.`,
    );
  }
  if (priorityMonth !== null && isDate(cell.final)) {
    const cutoffMonth = monthOf(cell.final);
    const yours = formatMonthYear(`${priorityMonth}-01`);
    const cutoff = formatCutoff(cell.final);
    if (priorityMonth < cutoffMonth)
      headline = `Your priority date is current: ${yours} is before the cutoff, ${cutoff}`;
    else if (priorityMonth === cutoffMonth) {
      headline = `Your priority date is at the cutoff, ${cutoff}`;
      basis.unshift(
        `The cutoff is in the month of your priority date, ${yours}: your date is current if it is earlier than ${cutoff}.`,
      );
    } else
      basis.unshift(
        `Your priority date, ${yours}, is ${formatWholeMonths(
          monthNumber(priorityMonth) - monthNumber(cutoffMonth),
        )} after the cutoff: the cutoff has to move that far to reach it.`,
      );
  } else if (priorityMonth !== null && cell.final === "C")
    headline = `Your priority date is current: the category has no line`;
  if (cell.year !== null && cell.year.months !== null)
    basis.push(
      `In the last 12 months, the Final Action Date ${movedText(
        cell.year.months,
      )}.`,
    );
  if (cell.fiveYears !== null && cell.fiveYears.months !== null) {
    const perYear = Math.round(cell.fiveYears.months / 5);
    basis.push(
      `In the last 5 years, it ${movedText(cell.fiveYears.months)}${
        cell.fiveYears.months > 0 && perYear > 0
          ? `, about ${formatWholeMonths(perYear)} each year`
          : ""
      }.`,
    );
  }
  basis.push(
    // Tested on the bulletins from October 2015 to December 2026, for
    // priority dates 6 to 24 months past the cutoff whose time was up: with
    // the pace of the five years before, one date in four or fewer came
    // within 1.5 times of the wait it gave, and 43% to 57% took over twice
    // as long.
    "The line does not move at a steady pace: it can stand still for months, jump forward, or move back, often in the summer. We tested whether its pace of the last 5 years can say when a date will come: about half of the dates took more than twice as long. So this page does not guess.",
  );
  return { ...base, basis, headline };
}

/** The "Final Action Date moved in 12 months" box of a timeline page's
 * cutoff strip */
interface MovementStat {
  /** The move, "+8 months", or null when it cannot be counted; then
   * `notShown` says why, in the figure's place */
  value: string | null;
  notShown: string | null;
  /** The 5-year move under the figure, or what a figure not shown is
   * measured from */
  line: string | null;
  lineColor: string;
}

/** How far the Final Action Date moved in the last 12 months, for the box
 * next to the cutoffs (signs and colours: signedChange in
 * components/dates.ts). A cutoff that was Current or Unavailable a year ago
 * (or is now) has no distance to count, so the box says what it was then
 * instead, coloured by which way the line moved (cutoffDirection), or, when
 * it has not changed since, that it has been so all year. */
export function movementStat(cell: BulletinCell): MovementStat {
  const { year, fiveYears } = cell;
  const fiveYearMove =
    fiveYears !== null && fiveYears.months !== null
      ? signedChange(
          fiveYears.months,
          `${formatWholeMonths(fiveYears.months)} in 5 years`,
        )
      : null;
  const fiveYearLine = {
    line: fiveYearMove?.text ?? null,
    lineColor: fiveYearMove?.color ?? "dimmed",
  };
  if (year === null)
    return { value: null, notShown: "Not known yet", ...fiveYearLine };
  if (year.months === null) {
    const [, was] = year.from;
    const [, now] = year.to;
    if (year.steady)
      return {
        value: null,
        notShown: `${formatCutoff(was)} all year`,
        line: null,
        lineColor: "dimmed",
      };
    // Current or Unavailable at both ends, with dates in between: "was
    // current" alone would read as if it no longer is
    const wasText = isDate(was)
      ? formatCutoff(was)
      : formatCutoff(was).toLowerCase();
    return {
      value: null,
      notShown: `was ${wasText}${was === now ? " too" : ""}`,
      line: "a year ago",
      lineColor: signedChange(cutoffDirection(was, now), "").color,
    };
  }
  return {
    value: signedChange(year.months, formatWholeMonths(year.months)).text,
    notShown: null,
    ...fiveYearLine,
  };
}
