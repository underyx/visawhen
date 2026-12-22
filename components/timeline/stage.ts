import { formatDateRange, formatShortDate } from "../dates";
import type { TimelineData } from "./data";
import type { TimelineInputs } from "./inputs";
import type { CaseLink, PathInput, StageSpec } from "./paths";
import type { DateRange, Days } from "./ranges";

// What the page shows for one step, and what every kind of step needs to work
// it out.

export type StageStatus = "done" | "current" | "ahead";

export interface StageResult {
  spec: StageSpec;
  status: StageStatus;
  /** When the step starts, when that can be dated */
  start: DateRange | null;
  /** When it will most likely end */
  end: DateRange | null;
  /** The wider range it could end in (USCIS's 80% band) */
  outer: DateRange | null;
  /** The most likely duration, for the undated text and the total */
  days: Days | null;
  outerDays: Days | null;
  /** The bold line: "Most likely Aug 2027 – Jul 2028", or what stands in
   * for it */
  headline: string;
  /** For a case already filed: its place in the line, and the date it is
   * of */
  line?: { ahead: number; perMonth: number; asOf: string };
  /** What the headline rests on, behind "How we worked this out" */
  basis: string[];
  /** A warning shown before the headline */
  warning: string | null;
  /** Where the warning sends the visitor to ask about their own case */
  warningLink?: CaseLink;
  /** Whether the warning is our own reading of the newest numbers, for
   * now (a stall, a sharp drop, old data), not about the visitor's case */
  news: boolean;
  /** With `news`, the chip that opens the warning: "NVC has stalled" */
  warningLabel: string | null;
  /** The input the step needs before it can say anything */
  needs: PathInput | null;
}

export interface TimelineResult {
  stages: StageResult[];
  /** The last step on the main line that could be dated (or timed): what
   * the stamp shows */
  total: { stage: StageResult; days: Days; end: DateRange | null } | null;
}

export interface Context {
  data: TimelineData;
  inputs: TimelineInputs;
  today: string | null;
}

/** "most likely 11–22 months after you file": a step the visitor files,
 * or one filed with it (the work permit with the I-485) */
export function afterText(spec: StageSpec): string {
  return spec.start !== undefined || spec.parallelTo !== undefined
    ? "after you file"
    : "after the step before";
}

/** "Most likely Nov 2027 – Dec 2028", or for a step under way whose range
 * today is already in, "Most likely by Dec 6, 2026" */
export function dateHeadline(
  end: DateRange,
  status: StageStatus,
  today: string | null,
): string {
  return status === "current" && today !== null && today >= end.low
    ? `Most likely by ${formatShortDate(end.high)}`
    : `Most likely ${formatDateRange(end)}`;
}
