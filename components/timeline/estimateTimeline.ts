import { formatWaitRange } from "../waitTimes";
import { appointmentStage } from "./appointment";
import type { TimelineData } from "./data";
import type { TimelineInputs } from "./inputs";
import { EMPTY_INPUTS } from "./inputs";
import { interviewStage } from "./interview";
import { nvcCreationStage, nvcReviewStage } from "./nvc";
import type { PathCase, PathSpec, StageSpec } from "./paths";
import { I130_FILED } from "./paths";
import { priorityDateStage } from "./priorityDate";
import type { DateRange, Days } from "./ranges";
import {
  formatDuration,
  fromToday,
  monthSpan,
  monthsToDays,
  validMonth,
} from "./ranges";
import type {
  Context,
  StageResult,
  StageStatus,
  TimelineResult,
} from "./stage";
import { uscisStage } from "./uscis";

// The timeline pages: one page per common route through the process (a
// path), listing the steps left and when each will most likely land, chained
// into one window. Everything a page shows is worked out here from the same
// numbers the section pages show, so that a step's range on a timeline page
// is the range its own page gives:
//
// - a USCIS step takes the form's range for the visitor's category
//   (components/estimate.ts), counted from the day it starts;
// - NVC's case creation and document review take NVC's newest timeframes,
//   and for a submission date the visitor gives, the /nvc page's range
//   (components/nvcReview.ts);
// - the interview takes State's IV Scheduling Status Tool: the month of
//   documentarily complete cases a post is scheduling now, and how that
//   month moved over the last year (interview.ts);
// - a visa appointment takes State's wait for the next free one
//   (appointment.ts);
// - a priority date takes the Visa Bulletin's cutoffs and how far they
//   moved, and says nothing about when they will reach a date.
//
// The visitor says where their case is (a milestone and its date), which
// makes the steps before it done and starts the next one on that date; with
// nothing said, the timeline is for a case started today. Without
// today's date the steps show durations ("11–22 months after you file")
// instead of dates.

function yourStepStage(
  spec: StageSpec,
  start: DateRange | null,
  status: StageStatus,
): StageResult {
  return {
    spec,
    status,
    start,
    end: start,
    outer: null,
    days: { low: 0, high: 0 },
    outerDays: null,
    // nothing to foretell: the step is the visitor's own
    headline: "",
    basis: [],
    warning: null,
    news: false,
    warningLabel: null,
    needs: null,
  };
}

function noteStage(
  spec: StageSpec,
  start: DateRange | null,
  status: StageStatus,
): StageResult {
  return {
    spec,
    status,
    start,
    end: null,
    outer: null,
    days: null,
    outerDays: null,
    headline: "",
    basis: [],
    warning: null,
    news: false,
    warningLabel: null,
    needs: null,
  };
}

/** The steps of a path with their estimates, from where the visitor says
 * their case is (or from today, or undated while today is unknown) */
export function estimateTimeline(
  path: PathSpec,
  data: TimelineData,
  inputs: TimelineInputs,
  today: string | null,
): TimelineResult {
  const context = { data, inputs, today };
  const month = validMonth(inputs.date, today);
  // the days the visitor's month can stand for
  const span = month === null ? null : monthSpan(month, today);
  // which stage the milestone belongs to, and whether it starts or ends it
  const main = path.stages.filter((stage) => stage.parallelTo === undefined);
  let reported: { index: number; at: "start" | "end" } | null = null;
  if (span !== null && inputs.milestone !== "")
    main.forEach((stage, index) => {
      if (stage.start?.id === inputs.milestone)
        reported = { index, at: "start" };
      if (stage.end?.id === inputs.milestone) reported = { index, at: "end" };
    });
  // the priority date's month: the one given, else the month the I-130 was
  // filed
  const priorityMonth =
    validMonth(inputs.priorityDate, today) ??
    (month !== null && inputs.milestone === I130_FILED.id ? month : null);

  const results = new Map<string, StageResult>();
  let previousEnd: DateRange | null =
    today === null ? null : { low: today, high: today };
  main.forEach((stage, index) => {
    let status: StageStatus = "ahead";
    let start: DateRange | null = previousEnd;
    if (reported !== null && span !== null) {
      const { index: reportedIndex, at } = reported as {
        index: number;
        at: "start" | "end";
      };
      if (index < reportedIndex || (index === reportedIndex && at === "end"))
        status = "done";
      else if (index === reportedIndex) {
        status = "current";
        start = span;
      } else if (index === reportedIndex + 1 && at === "end") {
        // the step after one that ended on the date has been under way
        // since then, unless the visitor files it (a USCIS form), which
        // they would have said, or books it: that one starts today at the
        // earliest
        if (stage.kind === "uscis" || stage.kind === "appointment")
          start = today !== null ? { low: today, high: today } : span;
        else {
          status = "current";
          start = span;
        }
      }
    }
    const estimate = estimateStage(
      stage,
      start,
      status,
      context,
      priorityMonth,
    );
    // a step under way cannot have ended before today
    const result =
      status === "current" && today !== null && estimate.end !== null
        ? { ...estimate, end: fromToday(estimate.end, today) }
        : estimate;
    results.set(stage.id, result);
    previousEnd = status === "done" ? null : result.end;
  });
  for (const stage of path.stages) {
    if (stage.parallelTo === undefined) continue;
    const sibling = results.get(stage.parallelTo);
    results.set(
      stage.id,
      estimateStage(
        stage,
        sibling?.start ?? null,
        sibling?.status ?? "ahead",
        context,
        priorityMonth,
      ),
    );
  }
  const stages = path.stages.map(
    (stage) => results.get(stage.id) as StageResult,
  );

  // the total: the main-line steps up to the last one that can be timed
  let total: TimelineResult["total"] = null;
  let days: Days = { low: 0, high: 0 };
  for (const stage of main) {
    const result = results.get(stage.id) as StageResult;
    if (result.status === "done") continue;
    if (result.days === null) break;
    days = {
      low: days.low + result.days.low,
      high: days.high + result.days.high,
    };
    if (result.spec.kind !== "your-step")
      total = { stage: result, days, end: result.end };
  }
  return { stages, total };
}

function estimateStage(
  stage: StageSpec,
  start: DateRange | null,
  status: StageStatus,
  context: Context,
  priorityMonth: string | null,
): StageResult {
  switch (stage.kind) {
    case "uscis":
      return uscisStage(stage, start, status, context);
    case "nvc-creation":
      return nvcCreationStage(stage, start, status, context);
    case "your-step":
      return yourStepStage(stage, start, status);
    case "nvc-review":
      return nvcReviewStage(stage, start, status, context);
    case "interview":
      return interviewStage(stage, start, status, context);
    case "appointment":
      return appointmentStage(stage, start, status, context);
    case "priority-date":
      return priorityDateStage(stage, start, status, context, priorityMonth);
    case "note":
      return noteStage(stage, start, status);
  }
}

/** What comes after a path's figure on the home page, with how long it takes
 * when we can tell */
function thenNote({ home }: PathSpec, data: TimelineData): string | undefined {
  const { plain, timed } = home.then ?? {};
  if (timed === undefined) return plain;
  const { before, time, after } = timed;
  let words: string | null;
  if (time === "consulate")
    words =
      data.typicalWait &&
      formatWaitRange(data.typicalWait.low, data.typicalWait.high);
  else {
    const days = formDays(time, data);
    words = days && formatDuration(days);
  }
  return words === null ? plain : `${before}${words}${after}`;
}

/** How long USCIS most likely takes to decide a form, by the range its own
 * step would show, or null when it would show none */
function formDays(
  { form, category }: { form: string; category: string },
  data: TimelineData,
): Days | null {
  const range = data.ranges[`${form}/${category}`];
  if (range === undefined || range.suppressed !== null || range.priorityDate)
    return null;
  return { low: monthsToDays(range.q[1]), high: monthsToDays(range.q[3]) };
}

/** The figure the home page shows for a path: how long its first steps
 * take together, for a case started today, as far as they can be timed, and
 * what comes after them. */
export function pathFigure(
  path: PathSpec,
  data: TimelineData,
): { value: string; note?: string } | null {
  const note = thenNote(path, data);
  // a family preference case waits for its priority date longest by far
  if (
    path.stages.some(
      (stage) =>
        stage.kind === "priority-date" && stage.categories === "family",
    )
  )
    return { value: "Often years" };
  const { stages, total } = estimateTimeline(path, data, EMPTY_INPUTS, null);
  // where the first step cannot be timed (the PERM), the first that can
  const days = total?.days ?? stages.find(({ days }) => days !== null)?.days;
  return days === undefined || days === null
    ? null
    : { value: formatDuration(days), note };
}

/** A case's note with its figure filled in: its sentences, then how long
 * USCIS most likely takes to decide the form it names, by the form's range
 * (the one its own step would show), when the data has one */
export function caseNote(pathCase: PathCase, data: TimelineData): string {
  const { note, form } = pathCase;
  const days = form === undefined ? null : formDays(form, data);
  if (days === null) return note;
  return `${note} USCIS most likely decides it in ${formatDuration(days)}.`;
}
