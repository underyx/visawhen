import type { NvcSeries } from "../../api/nvc";
import {
  daysBetween,
  formatDate,
  formatDateRange,
  formatShortDate,
} from "../dates";
import { NVC_INQUIRY_URL } from "../links";
import { front, getStall, reviewRange } from "../nvcReview";
import type { CaseLink, StageSpec } from "./paths";
import type { DateRange } from "./ranges";
import {
  formatDuration,
  formatSince,
  fromToday,
  monthOf,
  shift,
} from "./ranges";
import type { Context, StageResult, StageStatus } from "./stage";
import { afterText, dateHeadline } from "./stage";

// The two NVC steps: case creation and document review.

/** NVC's newest reading of a series: its date and its days */
function latestReading(series: NvcSeries): [string, number] {
  const entries = Object.entries(series);
  return entries[entries.length - 1];
}

/** The margin the /nvc page puts on each side of an NVC wait: a week, or
 * 40% of the wait, whichever is longer */
function nvcMargin(days: number): number {
  return Math.max(7, Math.round(0.4 * days));
}

/** NVC's reading is weekly; older than this and it may be far off */
const NVC_MAX_AGE_DAYS = 14;

/** How long USCIS can take to send an approved petition on to NVC, which
 * no published timeframe covers: counted as up to a month */
const TRANSFER_DAYS = 30;

export function nvcCreationStage(
  spec: StageSpec,
  start: DateRange | null,
  status: StageStatus,
  { data, today, inputs }: Context,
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
  if (data.nvc === null) return { ...base, headline: "No NVC data." };
  const [date, days] = latestReading(data.nvc.creation);
  const margin = nvcMargin(days);
  // from the approval: USCIS still has to send the case; from the day it
  // did (the start milestone), NVC's own days
  const fromSent = inputs.milestone === spec.start?.id && start !== null;
  const duration = {
    low: Math.max(0, days - margin),
    high: days + margin + (fromSent ? 0 : TRANSFER_DAYS),
  };
  const basis = [
    `On ${formatDate(
      date,
    )}, NVC was taking ${days} days to create cases after USCIS sent them, by its own timeframes, which it updates weekly.`,
  ];
  if (!fromSent)
    basis.push(
      "USCIS usually takes a few weeks after the approval to send the case on, which no published timeframe covers, so this counts up to a month for it.",
    );
  let warning: string | null = null;
  let warningLabel: string | null = null;
  if (today !== null && daysBetween(date, today) > NVC_MAX_AGE_DAYS) {
    warning = `Our newest NVC reading is from ${formatDate(
      date,
    )}, so it may be out of date.`;
    warningLabel = "Our data may be old";
  }
  const stall = getStall(data.nvc.creation);
  if (stall !== null) {
    warning = `NVC’s case creation has almost stopped moving, so this may take longer than ${days} days.`;
    warningLabel = "NVC has stalled";
  }
  let news = warning !== null;
  let warningLink: CaseLink | undefined;
  if (start === null)
    return {
      ...base,
      days: duration,
      basis,
      warning,
      news,
      warningLabel,
      headline: `Most likely ${formatDuration(duration)} ${afterText(spec)}`,
    };
  let end = shift(start, duration);
  let headline = dateHeadline(end, status, today);
  if (status === "current" && today !== null) {
    if (today > end.high) {
      headline = "This is taking longer than usual";
      news = false;
      warningLabel = null;
      warning = `On ${formatDate(
        date,
      )}, NVC was taking ${days} days to create cases, and yours has waited ${daysBetween(
        start.low,
        today,
      )} days. Check your USCIS case status, and ask NVC if it says the case was sent.`;
      warningLink = { href: NVC_INQUIRY_URL, text: "NVC’s inquiry form" };
      end = { low: today, high: today };
    } else end = fromToday(end, today);
  }
  return {
    ...base,
    end,
    days: duration,
    basis,
    warning,
    news,
    warningLabel,
    warningLink,
    headline,
  };
}

/** A submission date far enough in the future that NVC's pace, measured
 * over four weeks, says nothing about it: the queue's length as it is now
 * is the estimate then. */
const NVC_PACE_HORIZON_DAYS = 60;

export function nvcReviewStage(
  spec: StageSpec,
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
  if (data.nvc === null) return { ...base, headline: "No NVC data." };
  const series = data.nvc.review;
  const latest = latestReading(series);
  const [date, days] = latest;
  const reached = front(latest);
  const margin = nvcMargin(days);
  const duration = { low: Math.max(0, days - margin), high: days + margin };
  const basis = [
    `On ${formatDate(
      date,
    )}, NVC was reviewing documents submitted on ${formatDate(
      reached,
    )}: a ${days}-day queue, by its own timeframes.`,
    "If NVC asks you to correct a document, your case goes back in line when you submit it again.",
  ];
  let warning: string | null = null;
  let warningLabel: string | null = null;
  const stale = today !== null && daysBetween(date, today) > NVC_MAX_AGE_DAYS;
  if (stale) {
    warning = `Our newest NVC reading is from ${formatDate(
      date,
    )}, so it may be out of date.`;
    warningLabel = "Our data may be old";
  }
  const stall = getStall(series);
  if (stall !== null) {
    warning = `NVC’s document review has almost stopped moving: anything submitted now may take longer than ${days} days.`;
    warningLabel = "NVC has stalled";
  }
  const news = warning !== null;
  if (start === null)
    return {
      ...base,
      days: duration,
      basis,
      warning,
      news,
      warningLabel,
      headline: `Most likely ${formatDuration(duration)} ${afterText(spec)}`,
    };
  // the visitor's own submission month: the /nvc page's range for its
  // first and last days, which reads NVC's pace too, unless the readings
  // are stale or NVC has stalled
  if (
    status === "current" &&
    today !== null &&
    !stale &&
    stall === null &&
    monthOf(start.low) === monthOf(start.high)
  ) {
    if (start.high <= reached)
      return {
        ...base,
        end: { low: date, high: date },
        days: { low: 0, high: 0 },
        basis,
        headline: "Most likely reviewed already",
        warning: `On ${formatDate(
          date,
        )}, NVC was reviewing documents submitted on ${formatDate(
          reached,
        )}, after yours. Check CEAC for its message.`,
      };
    // a month NVC is partway through reads from the front of its queue
    const first = reviewRange(
      series,
      start.low > reached ? start.low : reached,
    );
    const last = reviewRange(series, start.high);
    if (first !== null && last !== null) {
      const end = { low: first.lower, high: last.upper };
      const around = (low: string, high: string) =>
        low === high ? formatDate(low) : formatDateRange({ low, high });
      const paceBasis: string[] = [
        `If NVC’s queue stays as long as it is now, it would reach documents submitted ${formatSince(
          start,
        )} around ${around(first.queueDate, last.queueDate)}.`,
      ];
      if (first.pace !== null && last.pace !== null)
        paceBasis.push(
          `From ${formatDate(last.pace.from[0])} to ${formatDate(
            date,
          )}, NVC’s queue ${
            last.pace.date > last.queueDate ? "grew" : "shrank"
          }: at that pace it would reach them around ${around(
            first.pace.date,
            last.pace.date,
          )}.`,
        );
      const burstDays = last.burstDays ?? first.burstDays;
      if (burstDays !== null)
        paceBasis.push(
          `Lately NVC has moved in bursts and pauses, so the range also goes up to its longest review time of the last six weeks: ${burstDays} days.`,
        );
      paceBasis.push(
        "We tested this method on NVC’s timeframes since November 2020: more than 9 reviews in 10 fell inside the range.",
      );
      return {
        ...base,
        end,
        days: {
          low: Math.max(0, daysBetween(start.low, end.low)),
          high: daysBetween(start.high, end.high),
        },
        basis: [...basis, ...paceBasis],
        warning,
        headline:
          today > end.high
            ? "Most likely reviewed already"
            : today >= end.low
              ? `Most likely by ${formatShortDate(end.high)}`
              : `Most likely ${formatDateRange(end)}`,
      };
    }
  }
  let end = shift(start, duration);
  if (today !== null && daysBetween(today, start.low) <= NVC_PACE_HORIZON_DAYS)
    basis.push(
      "This takes the queue as long as it is now; the queue grows and shrinks from week to week.",
    );
  let headline = dateHeadline(end, status, today);
  if (status === "current" && today !== null) {
    if (today > end.high) {
      headline = "Past NVC’s usual review time";
      warning ??= `By NVC’s review time of ${days} days, documents submitted ${formatSince(
        start,
      )} have most likely been reviewed. Check CEAC for its message.`;
      end = { low: today, high: today };
    } else end = fromToday(end, today);
  }
  return {
    ...base,
    end,
    days: duration,
    basis,
    warning,
    news,
    warningLabel,
    headline,
  };
}
