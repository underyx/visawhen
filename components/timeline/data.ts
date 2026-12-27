import type { NvcSeries } from "../../api/nvc";
import type { CategoryRange } from "../estimate";
import type { FiledLine } from "../line";
import type { Movement } from "../visaBulletin";

// The data a path page needs, assembled by api/timeline.ts.

export interface PostQueue {
  slug: string;
  name: string;
  /** "Philippines", or null */
  country: string | null;
  /** The month of documentarily complete cases NVC was scheduling most
   * interviews for at the post, for spouses, children and parents of US
   * citizens, in each of State's updates we have, oldest first: the update's
   * date and the month, "2026-02", or null where State gave N/A */
  history: [asOf: string, month: string | null][];
  /** The policy entry the update cannot be read against, such as a pause of
   * the post's visa services (scheduleOverrideFor), or null */
  disruption: { label: string; summary: string } | null;
}

/** An embassy or consulate, for the step where the visitor books a visa
 * appointment */
export interface AppointmentPost {
  slug: string;
  name: string;
  country: string | null;
  /** The country's ISO 3166 code, for the locate button, or null */
  code: string | null;
  /** The wait for the next free work visa appointment, in months (0: less
   * than half of one), or null where State gives none */
  wait: number | null;
  /** Why State gives none, when a policy entry says so, or null */
  disruption: { label: string; summary: string } | null;
}

/** Months, for the middle half of the visas: a quarter of them are issued at
 * consulates with a shorter wait, and a quarter at ones with a longer wait */
export interface TypicalWait {
  low: number;
  high: number;
}

export interface OfficeOption {
  slug: string;
  /** "San Francisco, CA" */
  name: string;
  /** How the office's backlog compares with the field offices' together (or
   * the country's), by the office page's rule (compareClearing); null when
   * the office page gives no verdict */
  verdict: "longer" | "shorter" | "close" | null;
}

/** The change line under a cutoff (cutoffChange): its text and colour */
export interface CutoffChange {
  text: string;
  color: string;
}

export interface BulletinCell {
  /** The newest bulletin's Final Action Date and Date for Filing */
  final: string;
  filing: string;
  /** How each moved since the bulletin before; null when there is no
   * bulletin before, or the chart gives the line no cutoff of its own */
  finalChange: CutoffChange | null;
  filingChange: CutoffChange | null;
  /** How far the Final Action Date moved in the last 12 and 60 months */
  year: Movement | null;
  fiveYears: Movement | null;
}

export interface BulletinOptions {
  /** The newest bulletin's month, "2026-10" */
  month: string;
  categories: { key: string; slug: string; name: string; who: string }[];
  areas: { key: string; slug: string; name: string }[];
  /** By category key, then area key */
  cells: Record<string, Record<string, BulletinCell>>;
}

export interface TimelineData {
  /** The quarter of USCIS's medians, "Apr–Jun 2026" */
  quarterLabel: string;
  /** By "form/category" */
  ranges: Record<string, CategoryRange>;
  /** The line of each of `ranges` that has one, for a case already filed */
  lines: Record<string, FiledLine>;
  /** NVC's newest readings, enough of them for the /nvc page's range */
  nvc: { creation: NvcSeries; review: NvcSeries } | null;
  /** The posts in State's tool, with the date of its newest update */
  posts: PostQueue[] | null;
  ivAsOf: string | null;
  /** State's newest appointment waits, on a path with that step */
  appointments: { asOf: string; posts: AppointmentPost[] } | null;
  /** The wait at the consulates for the path's interview or appointment,
   * before the visitor chooses one */
  typicalWait: TypicalWait | null;
  /** The field offices of the path's office form, if any */
  offices: OfficeOption[] | null;
  bulletin: BulletinOptions | null;
}
