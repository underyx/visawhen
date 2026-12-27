import { formatIvMonth, monthsBehind } from "../consulates";
import {
  addDays,
  addMonths,
  daysBetween,
  formatDateRange,
  formatShortDate,
  MONTH_DAYS,
} from "../dates";
import { formatWaitRange } from "../waitTimes";
import type { PostQueue } from "./data";
import type { StageSpec } from "./paths";
import type { DateRange } from "./ranges";
import {
  formatSince,
  formatStart,
  fromToday,
  monthOf,
  monthsToDays,
} from "./ranges";
import type { Context, StageResult, StageStatus } from "./stage";
import { dateHeadline } from "./stage";

// The interview step. State's IV Scheduling Status Tool says which month's
// documentarily complete cases a post is scheduling now. Two readings of it
// make the estimate: the queue as it is now, and the pace at which the post's
// month moved over about the last year.

/** How far back the interview estimate measures the pace of a post's
 * month: State's oldest update within this many days of the newest, at
 * least MIN_PACE_DAYS before it */
const PACE_MAX_DAYS = 400;

const MIN_PACE_DAYS = 90;

/** The pace projection stops this many months past the queue-as-now
 * estimate: beyond that it is a guess about a different year. */
const PACE_CAP_MONTHS = 36;

interface QueuePace {
  /** The update the pace is measured from: its date and month */
  from: [asOf: string, month: string];
  /** Months the post's month moved forward (negative: back) */
  moved: number;
  /** Months between the two updates */
  over: number;
}

/** How a post's month moved over about the last year of State's updates, or
 * null when there is no update that far back with a month */
export function queuePace(post: PostQueue): QueuePace | null {
  const [asOf, month] = post.history[post.history.length - 1];
  if (month === null) return null;
  const base = post.history.find(
    ([date, baseMonth]) =>
      baseMonth !== null &&
      daysBetween(date, asOf) <= PACE_MAX_DAYS &&
      daysBetween(date, asOf) >= MIN_PACE_DAYS,
  );
  if (base === undefined || base[1] === null) return null;
  return {
    from: [base[0], base[1]],
    moved: monthsBehind(month, base[1]),
    over: monthsBehind(asOf, base[0]),
  };
}

/** When NVC would reach cases documentarily complete on `dq` at a post, by
 * two readings of State's tool (see the top of this file): the queue as it is
 * now, and the pace of the last year */
function interviewDates(
  dq: string,
  asOf: string,
  month: string,
  pace: QueuePace | null,
): { queue: string; pace: string | null; capped: boolean } {
  const lag = monthsBehind(asOf, month);
  const queue = addMonths(dq, lag);
  if (pace === null || pace.moved <= 0 || pace.over <= 0)
    return { queue, pace: null, capped: false };
  const perMonth = pace.moved / pace.over;
  // the month reaches the case's when month + perMonth * t = monthOf(dq):
  // t months, a fraction of a month included, counted in days
  const behind = monthsBehind(monthOf(dq), month);
  const projected = addDays(asOf, Math.round((behind / perMonth) * MONTH_DAYS));
  const cap = addMonths(queue, PACE_CAP_MONTHS);
  return {
    queue,
    pace: projected > cap ? cap : projected,
    capped: projected > cap,
  };
}

export function interviewStage(
  spec: StageSpec,
  start: DateRange | null,
  status: StageStatus,
  { data, inputs, today }: Context,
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
  const post = data.posts?.find(({ slug }) => slug === inputs.post);
  if (post === undefined || data.ivAsOf === null)
    return {
      ...base,
      needs: "consulate",
      headline: `${
        data.typicalWait === null
          ? ""
          : `Often ${formatWaitRange(
              data.typicalWait.low,
              data.typicalWait.high,
            )}. `
      }Choose your consulate above to see its queue`,
    };
  const [asOf, month] = post.history[post.history.length - 1];
  const { disruption } = post;
  if (disruption !== null)
    return {
      ...base,
      headline: "No estimate while visa services are disrupted",
      // The chip carries the notice's own label, "Visa services paused",
      // which heads the note too: the note itself is the summary alone.
      warning: `${disruption.summary} See ${post.name}’s page.`,
      news: true,
      warningLabel: disruption.label,
    };
  if (month === null)
    return {
      ...base,
      headline: "No month given",
      basis: [
        `The State Department’s tool lists ${post.name} but gives no month for these cases (N/A). It may not be handling immigrant visas; check the embassy’s own website.`,
      ],
    };
  const lag = monthsBehind(asOf, month);
  const pace = queuePace(post);
  const basis: string[] = [];
  const update = formatShortDate(asOf);
  if (lag <= 0) {
    basis.push(
      `In the State Department’s update of ${update}, ${post.name} was listed as current for spouses, children and parents of US citizens: NVC can schedule an interview as soon as a case is documentarily complete. “Current” can also mean the post is not scheduling these cases at all; check the embassy’s own website.`,
    );
    return {
      ...base,
      end: start,
      days: { low: 0, high: 0 },
      basis,
      headline:
        start === null
          ? "As soon as your case is complete: this consulate is listed as current"
          : `Scheduled soon after ${formatStart(start)}: listed as current`,
    };
  }
  basis.push(
    `In the State Department’s update of ${update}, NVC was scheduling most interviews at ${
      post.name
    } for cases that became documentarily complete in ${formatIvMonth(
      month,
    )}: ${lag} months before the update.`,
  );
  if (pace !== null) {
    const from = formatIvMonth(pace.from[1]);
    basis.push(
      pace.moved > 0
        ? `In the update of ${formatShortDate(
            pace.from[0],
          )}, it was ${from}: the month moved forward ${pace.moved} months in ${
            pace.over
          } months, so the queue is ${
            pace.moved < pace.over ? "growing" : "shrinking"
          }.`
        : pace.moved === 0
          ? `It was the same month in the update of ${formatShortDate(
              pace.from[0],
            )}, so the queue has not moved forward in ${pace.over} months.`
          : `In the update of ${formatShortDate(
              pace.from[0],
            )}, it was ${from}, so the month has moved back.`,
    );
  }
  basis.push(
    "The State Department says it cannot predict exactly when a case will be scheduled; its month is the one most interviews are being scheduled for, and it can move backwards.",
  );
  if (start === null) {
    const days = { low: monthsToDays(lag), high: monthsToDays(lag) };
    return {
      ...base,
      days,
      basis,
      headline: `About ${lag} months after your case is complete, if the queue stays as it is`,
    };
  }
  const low = interviewDates(start.low, asOf, month, pace);
  const high = interviewDates(start.high, asOf, month, pace);
  const dates = [low.queue, high.queue, low.pace, high.pace].filter(
    (date): date is string => date !== null,
  );
  dates.sort();
  let end = { low: dates[0], high: dates[dates.length - 1] };
  if (status === "current" && monthOf(start.low) === monthOf(start.high)) {
    const behind = monthsBehind(monthOf(start.low), month);
    if (behind <= 0)
      return {
        ...base,
        end: { low: asOf, high: asOf },
        days: { low: 0, high: 0 },
        basis,
        headline: "NVC may be scheduling your case now",
        warning: `Your case became documentarily complete in ${formatIvMonth(
          monthOf(start.low),
        )}, which NVC was already scheduling in the update of ${update}. Watch for NVC’s email.`,
      };
    basis.unshift(
      `Your case became documentarily complete in ${formatIvMonth(
        monthOf(start.low),
      )}, ${behind} months after the month NVC was scheduling.`,
    );
  }
  basis.push(
    `If the queue stays as long as it is now, NVC would reach a case completed ${formatSince(
      start,
    )} around ${
      low.queue === high.queue
        ? formatShortDate(low.queue)
        : formatDateRange({ low: low.queue, high: high.queue })
    }.${
      low.pace !== null && high.pace !== null
        ? ` At the pace of the last year, around ${
            low.pace === high.pace
              ? formatShortDate(low.pace)
              : formatDateRange({ low: low.pace, high: high.pace })
          }${high.capped ? ", or later" : ""}.`
        : pace !== null && pace.moved <= 0
          ? " The month has not moved forward in the last year, so it could take much longer."
          : ""
    }`,
  );
  const days = {
    low: Math.max(0, daysBetween(start.low, end.low)),
    high: Math.max(0, daysBetween(start.high, end.high)),
  };
  let headline = `${dateHeadline(end, status, today)}${
    low.capped || high.capped ? " or later" : ""
  }`;
  let warning =
    pace !== null && pace.moved <= 0
      ? "The month this consulate is scheduling has not moved forward in the last year. The estimate takes the queue as it is now; it could take much longer."
      : null;
  let news = warning !== null;
  let warningLabel = news ? "Queue not moving" : null;
  if (status === "current" && today !== null) {
    if (today > end.high) {
      headline = "NVC should be reaching your case about now";
      news = false;
      warningLabel = null;
      warning = `By this consulate’s queue, NVC would have reached a case completed ${formatSince(
        start,
      )} by ${formatShortDate(end.high)}. Watch for NVC’s email, and check ${
        post.name
      }’s page for disruptions.`;
      end = { low: today, high: today };
    } else end = fromToday(end, today);
  }
  return {
    ...base,
    end,
    days,
    basis,
    headline,
    warning,
    news,
    warningLabel,
  };
}
