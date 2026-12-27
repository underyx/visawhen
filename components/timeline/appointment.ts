import { addDays, formatShortDate } from "../dates";
import { formatWait, formatWaitRange } from "../waitTimes";
import type { StageSpec } from "./paths";
import type { DateRange } from "./ranges";
import { fromToday } from "./ranges";
import type { Context, StageResult, StageStatus } from "./stage";
import { dateHeadline } from "./stage";

// The step where the visitor books a visa appointment. State says about once
// a month how long the wait for the next free one is at each embassy and
// consulate; the estimate takes that wait as it is now.

/** The days in a month, as State counts them for these waits */
const WAIT_MONTH_DAYS = 30;

/** State gives half months, so a wait can be about this much off */
const ROUNDING = 0.5;

export function appointmentStage(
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
  const { appointments, typicalWait } = data;
  const post = appointments?.posts.find(({ slug }) => slug === inputs.post);
  if (post === undefined || appointments === null)
    return {
      ...base,
      needs: "consulate",
      headline: `${
        typicalWait === null
          ? ""
          : `Often ${formatWaitRange(typicalWait.low, typicalWait.high)}. `
      }Choose your consulate above to see its wait`,
    };
  const update = formatShortDate(appointments.asOf);
  const { name, wait, disruption } = post;
  if (wait === null)
    return {
      ...base,
      headline: "No wait time given",
      basis: [
        `The State Department’s update of ${update} gives no wait for work visas in ${name}. You may not be able to get one there now; check the embassy’s own website.`,
      ],
      ...(disruption !== null && {
        warning: disruption.summary,
        news: true,
        warningLabel: disruption.label,
      }),
    };
  const days = {
    low: Math.max(0, wait - ROUNDING) * WAIT_MONTH_DAYS,
    high: (wait + ROUNDING) * WAIT_MONTH_DAYS,
  };
  const basis = [
    `In the State Department’s update of ${update}, the wait for the next free work visa appointment in ${name} was ${formatWait(
      wait,
    )}. It can be different when you book.`,
    "New appointments open often, so you may find an earlier one.",
    "This wait is for H, L, O, P and Q visas. For an R visa, it can be different.",
  ];
  if (start === null)
    return {
      ...base,
      days,
      basis,
      headline: `${
        wait === 0 ? "Under 15 days" : `About ${formatWait(wait)}`
      } after USCIS approves the petition`,
    };
  let end = {
    low: addDays(start.low, Math.round(days.low)),
    high: addDays(start.high, Math.round(days.high)),
  };
  if (today !== null) end = fromToday(end, today);
  return {
    ...base,
    end,
    days,
    basis,
    headline: dateHeadline(end, status, today),
  };
}
