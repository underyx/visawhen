import type { NvcSeries } from "../api/nvc";
import type { PolicyEntry } from "./policy";
import { scheduleOverrideFor } from "./policy";
import type { CategoryRange } from "./estimate";
import {
  formatMedian,
  formatRangeMonths,
  PRIORITY_DATE_TEXT,
  rangeAfterWaiting,
  QUEUE_BASIS,
  slowdownWarning,
} from "./estimate";
import {
  addDays,
  addMonths,
  daysBetween,
  formatDate,
  formatDateRange,
  formatMonthYear,
  formatShortDate,
  MONTH_DAYS,
  signedChange,
} from "./dates";
import { formatIvMonth, monthsBehind } from "./consulates";
import {
  DOL_PROCESSING_TIMES_URL,
  GLOBAL_VISA_WAIT_TIMES_URL,
  NVC_INQUIRY_URL,
  USCIS_PROCESSING_TIMES_URL,
} from "./links";
import { front, getStall, reviewRange } from "./nvcReview";
import type { Movement } from "./visaBulletin";
import {
  cutoffDirection,
  formatBulletinMonth,
  formatCutoff,
  formatMonths as formatWholeMonths,
  isDate,
} from "./visaBulletin";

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
//   month moved over the last year (see interviewEstimate);
// - a priority date takes the Visa Bulletin's cutoffs and how far they
//   moved, and says nothing about when they will reach a date.
//
// The visitor says where their case is (a milestone and its date), which
// makes the steps before it done and starts the next one on that date; with
// nothing said, the timeline is for a case started today. The prerendered
// page does not know today's date, so until the client knows it the steps
// show durations ("11–22 months after you file") and then dates.

/** The path pages, by their path segment */
export type PathSlug =
  | "spouse-abroad"
  | "spouse-in-us"
  | "fiance"
  | "removing-conditions"
  | "citizenship"
  | "employment"
  | "other-family"
  | "temporary";

/** Something the visitor can say has happened, with the date it did */
interface Milestone {
  id: string;
  /** As the "Where is your case?" list shows it: "USCIS approved the I-130" */
  label: string;
  /** The month field's label: "When it was approved" */
  dateLabel: string;
}

interface StageBase {
  id: string;
  /** "USCIS decides the I-130 petition" */
  name: string;
  /** What happens in this step, in plain English */
  what: string;
  /** The page with the numbers behind it, and its link text */
  href: string | null;
  hrefText?: string;
  /** The visitor can say the step started (`start`) or ended (`end`) on a
   * date */
  start?: Milestone;
  end?: Milestone;
  /** Runs alongside the stage with this id, from the same start, and does
   * not hold the next step up: the work permit filed with the I-485 */
  parallelTo?: string;
}

export type StageSpec =
  | (StageBase & { kind: "uscis"; form: string; category: string })
  | (StageBase & { kind: "nvc-creation" })
  | (StageBase & { kind: "your-step" })
  | (StageBase & { kind: "nvc-review" })
  | (StageBase & { kind: "interview" })
  | (StageBase & { kind: "priority-date"; categories: "family" | "employment" })
  | (StageBase & { kind: "note" });

/** What a path's page asks the visitor for, besides where their case is */
export type PathInput = "consulate" | "office" | "bulletin";

/** A page of this site or an official one a case's note ends by pointing
 * to: "See I-751 processing times." */
export interface CaseLink {
  href: string;
  /** Lowercase unless it starts with a name: "consulate interview queues" */
  text: string;
}

/** A branch or an exception on a path, which its page lists as a chip
 * under "Special cases:" (Bence: a branch is not a step, and an exception
 * is not a step for everyone). The note is plain text, so that it can be
 * tested with the rest of this module; the page sets it. */
export interface PathCase {
  /** The chip: "Married under 2 years" */
  label: string;
  /** The note's sentences, as one paragraph */
  note: string;
  /** A USCIS form whose current range the note adds, as a sentence after
   * `note`: "USCIS most likely decides it in 6–11 months." (caseNote) */
  form?: { form: string; category: string };
  links?: CaseLink[];
}

export interface PathSpec {
  slug: PathSlug;
  /** As the home page lists it */
  title: string;
  /** The page's <title> and meta description, written for search */
  pageTitle: string;
  description: string;
  /** Who the path is for, under the title */
  who: string;
  inputs: PathInput[];
  /** The USCIS form whose field offices the office input lists, with the
   * per-office category the comparison is of (null: all categories) */
  officeForm?: { form: string; category: string | null };
  stages: StageSpec[];
  /** The page's "Special cases:" chips, in their order; none for a path
   * with no branch */
  cases: PathCase[];
}

const I130_FILED: Milestone = {
  id: "i-130-filed",
  label: "I filed the I-130",
  dateLabel: "When USCIS received it",
};
const I130_APPROVED: Milestone = {
  id: "i-130-approved",
  label: "USCIS approved the I-130",
  dateLabel: "When it was approved",
};
const I485_FILED: Milestone = {
  id: "i-485-filed",
  label: "I filed the I-485",
  dateLabel: "When USCIS received it",
};
const I485_APPROVED: Milestone = {
  id: "i-485-approved",
  label: "USCIS approved the I-485",
  dateLabel: "When it was approved",
};

/** The I-751, for the paths that can end in a 2-year green card: a case,
 * not a step, since it comes two years after a date the timeline cannot
 * know, and not for everyone (Bence chose the chip over the detached step
 * it replaced) */
const I751_CASE: PathCase = {
  label: "Married under 2 years",
  note: "Your green card is valid for 2 years. File the I-751 in the 90 days before it expires.",
  form: { form: "I-751", category: "all" },
  links: [
    {
      href: "/timeline/removing-conditions",
      text: "the 2-year green card timeline",
    },
  ],
};

/** The consular route of the preference categories, whose pages list the
 * I-485 as the step after the priority date */
const ABROAD_CASE: PathCase = {
  label: "Living abroad",
  note: "Outside the US, once your priority date is current, your case goes to the National Visa Center and then to an interview at your consulate.",
  links: [
    { href: "/nvc", text: "NVC wait times" },
    { href: "/consulates", text: "consulate interview queues" },
  ],
};

const EAD_STAGE: StageSpec = {
  kind: "uscis",
  id: "i-765",
  form: "I-765",
  category: "adjustment-of-status",
  name: "Work permit (I-765)",
  what: "You can work once it is approved.",
  href: "/uscis/i-765",
  hrefText: "I-765 processing times",
  parallelTo: "i-485",
};

const AP_STAGE: StageSpec = {
  kind: "uscis",
  id: "i-131",
  form: "I-131",
  category: "advance-parole",
  name: "Travel document (I-131)",
  what: "Leaving the US before it is approved can cancel your I-485, unless you hold H or L status.",
  href: "/uscis/i-131",
  hrefText: "I-131 processing times",
  parallelTo: "i-485",
};

export const PATHS: PathSpec[] = [
  {
    slug: "spouse-abroad",
    title: "Spouse, parent or child of a US citizen, living abroad",
    pageTitle:
      "Spouse visa timeline (CR-1, IR-1): I-130, NVC and interview waits",
    description:
      "How long each step takes right now for a spouse, parent or child of a US citizen immigrating through a US consulate: the I-130 at USCIS, the National Visa Center, and the interview queue at your consulate, as dates.",
    who: "IR-1, CR-1, IR-2 and IR-5 visas.",
    inputs: ["consulate", "office"],
    officeForm: { form: "I-130", category: "immediate-relative" },
    stages: [
      {
        kind: "uscis",
        id: "i-130",
        form: "I-130",
        category: "immediate-relative",
        name: "USCIS decides the I-130 petition",
        what: "Your US citizen relative files Form I-130 with USCIS.",
        href: "/uscis/i-130",
        hrefText: "I-130 processing times",
        start: I130_FILED,
        end: I130_APPROVED,
      },
      {
        kind: "nvc-creation",
        id: "nvc-creation",
        name: "NVC creates your case",
        what: "USCIS sends the approved petition to the National Visa Center (NVC), which emails you your case number.",
        href: "/nvc",
        hrefText: "NVC wait times",
        start: {
          id: "sent-to-nvc",
          label: "USCIS sent my case to the State Department",
          dateLabel: "When the USCIS case status changed",
        },
        end: {
          id: "nvc-created",
          label: "NVC created my case",
          dateLabel: "When NVC’s welcome letter came",
        },
      },
      {
        kind: "your-step",
        id: "documents",
        name: "You pay the fees and submit your documents",
        what: "Fill in the DS-260 and upload your documents on CEAC.",
        href: null,
        end: {
          id: "documents-submitted",
          label: "I submitted my documents to NVC",
          dateLabel: "When you last submitted them",
        },
      },
      {
        kind: "nvc-review",
        id: "nvc-review",
        name: "NVC reviews your documents",
        what: "NVC checks documents in the order they came in. When it accepts all of yours, your case is documentarily complete.",
        href: "/nvc",
        hrefText: "NVC wait times",
        end: {
          id: "documentarily-complete",
          label: "NVC said my case is documentarily complete",
          dateLabel: "When NVC said so",
        },
      },
      {
        kind: "interview",
        id: "interview",
        name: "Interview at your consulate",
        what: "NVC schedules interviews in the order cases became documentarily complete.",
        href: "/consulates",
        hrefText: "consulate interview queues",
        end: {
          id: "interview-scheduled",
          label: "My interview is scheduled",
          dateLabel: "Month of the interview",
        },
      },
      {
        kind: "note",
        id: "visa",
        name: "Visa and travel",
        what: "Your passport comes back with the visa within weeks. Pay the USCIS immigrant fee; the green card comes by mail after you enter the US.",
        href: null,
      },
    ],
    cases: [I751_CASE],
  },
  {
    slug: "spouse-in-us",
    title: "Spouse, parent or child of a US citizen, living in the US",
    pageTitle:
      "Marriage green card timeline in the US: I-130, I-485, work permit waits",
    description:
      "How long each step takes right now for the spouse, parent or child of a US citizen getting a green card without leaving the US: the I-485 with the I-130, the work permit and the travel document, as dates.",
    who: "Adjustment of status (I-485).",
    inputs: ["office"],
    officeForm: { form: "I-485", category: "family" },
    stages: [
      {
        kind: "uscis",
        id: "i-485",
        form: "I-485",
        category: "family",
        name: "USCIS decides the I-130 and the I-485",
        what: "You usually file the I-130 and the I-485 together. USCIS often decides them after an interview.",
        href: "/uscis/i-485",
        hrefText: "I-485 processing times",
        start: I485_FILED,
        end: I485_APPROVED,
      },
      EAD_STAGE,
      AP_STAGE,
      {
        kind: "note",
        id: "card",
        name: "Green card",
        what: "USCIS mails the card within weeks. If you got it by marriage and were married for less than 2 years, it is valid for 2 years.",
        href: null,
      },
    ],
    cases: [
      {
        // where the lawyer warning of this path's who line moved
        label: "Entered without inspection",
        note: "If you entered the US without inspection (without passing a US border officer), talk to an immigration lawyer before you file: adjustment of status may not be open to you.",
      },
      I751_CASE,
    ],
  },
  {
    slug: "fiance",
    title: "Fiancé(e) of a US citizen",
    pageTitle:
      "K-1 fiancé(e) visa timeline: I-129F, interview and green card waits",
    description:
      "How long each step takes right now for the fiancé(e) of a US citizen: the I-129F at USCIS, the K-1 interview, and the I-485 green card application after the wedding, as dates.",
    who: "K-1 visa, then a green card in the US.",
    inputs: ["office"],
    officeForm: { form: "I-485", category: "family" },
    stages: [
      {
        kind: "uscis",
        id: "i-129f",
        form: "I-129F",
        category: "all",
        name: "USCIS decides the I-129F petition",
        what: "Your US citizen fiancé(e) files Form I-129F with USCIS.",
        href: "/uscis/i-129f",
        hrefText: "I-129F processing times",
        start: {
          id: "i-129f-filed",
          label: "I filed the I-129F",
          dateLabel: "When USCIS received it",
        },
        end: {
          id: "i-129f-approved",
          label: "USCIS approved the I-129F",
          dateLabel: "When it was approved",
        },
      },
      {
        kind: "note",
        id: "nvc",
        name: "NVC sends your case to the consulate",
        what: "The National Visa Center sends K-1 cases on to the consulate, usually within a few weeks.",
        href: "/nvc",
        hrefText: "NVC wait times",
        end: {
          id: "k1-at-consulate",
          label: "The consulate received my case",
          dateLabel: "When it told you so",
        },
      },
      {
        kind: "note",
        id: "k1-interview",
        name: "K-1 interview at your consulate",
        what: "The consulate sends you instructions, and you book the interview and the medical exam.",
        href: "/consulates",
        hrefText: "consulate pages",
        end: {
          id: "k1-interview",
          label: "My K-1 interview is scheduled",
          dateLabel: "Month of the interview",
        },
      },
      {
        kind: "note",
        id: "wedding",
        name: "Entry and wedding",
        what: "Enter the US while the visa is valid (up to 6 months) and marry within 90 days of entering.",
        href: null,
        end: {
          id: "married",
          label: "We got married in the US",
          dateLabel: "When you married",
        },
      },
      {
        kind: "uscis",
        id: "i-485",
        form: "I-485",
        category: "family",
        name: "USCIS decides the I-485",
        what: "After the wedding, you file the I-485, usually with the I-765 and I-131.",
        href: "/uscis/i-485",
        hrefText: "I-485 processing times",
        start: I485_FILED,
        end: I485_APPROVED,
      },
      EAD_STAGE,
      AP_STAGE,
    ],
    cases: [
      {
        ...I751_CASE,
        note: "Most K-1 couples get a 2-year green card. File the I-751 in the 90 days before it expires.",
      },
    ],
  },
  {
    slug: "removing-conditions",
    title: "2-year green card: removing the conditions",
    pageTitle:
      "I-751 timeline: how long removing conditions on a green card takes now",
    description:
      "How long the I-751 takes right now, as dates, for people with a 2-year green card from marriage who are removing its conditions to get a 10-year card.",
    who: "For people who got a green card by marriage.",
    inputs: [],
    stages: [
      {
        kind: "uscis",
        id: "i-751",
        form: "I-751",
        category: "all",
        name: "USCIS decides the I-751",
        what: "You and your spouse file it in the 90 days before your card expires. Keep the receipt notice: it extends your card while you wait.",
        href: "/uscis/i-751",
        hrefText: "I-751 processing times",
        start: {
          id: "i-751-filed",
          label: "I filed the I-751",
          dateLabel: "When USCIS received it",
        },
        end: {
          id: "i-751-approved",
          label: "USCIS approved the I-751",
          dateLabel: "When it was approved",
        },
      },
      {
        kind: "note",
        id: "ten-year-card",
        name: "10-year green card",
        what: "USCIS mails the new card within weeks.",
        href: null,
      },
    ],
    cases: [
      {
        label: "Applying for citizenship",
        note: "You can file the N-400 while you wait for the I-751, once you have been a permanent resident for long enough. USCIS cannot approve the N-400 before the I-751.",
        links: [
          { href: "/timeline/citizenship", text: "the citizenship timeline" },
        ],
      },
      {
        label: "Divorced or widowed",
        note: "You can ask USCIS to let you file without your spouse. Then you do not have to wait for the 90 days before your card expires. Talk to an immigration lawyer first.",
      },
    ],
  },
  {
    slug: "citizenship",
    title: "Becoming a US citizen",
    pageTitle: "N-400 citizenship timeline: how long naturalization takes now",
    description:
      "How long the N-400 takes right now, as dates, with a check of how your own field office compares with the rest of the country.",
    who: "Naturalization for green card holders.",
    inputs: ["office"],
    officeForm: { form: "N-400", category: null },
    stages: [
      {
        kind: "uscis",
        id: "n-400",
        form: "N-400",
        category: "civilian",
        name: "USCIS decides the N-400",
        what: "You file the N-400, give your fingerprints, and take the English and civics test at an interview. USCIS usually decides there.",
        href: "/uscis/n-400",
        hrefText: "N-400 processing times by office",
        start: {
          id: "n-400-filed",
          label: "I filed the N-400",
          dateLabel: "When USCIS received it",
        },
        end: {
          id: "n-400-approved",
          label: "USCIS approved the N-400",
          dateLabel: "When it was approved",
        },
      },
      {
        kind: "note",
        id: "oath",
        name: "Oath ceremony",
        what: "You become a citizen at the oath ceremony, often on the day of the interview or within weeks.",
        href: null,
      },
    ],
    cases: [],
  },
  {
    slug: "employment",
    title: "Employment-based green card",
    pageTitle:
      "Employment green card timeline (EB-1, EB-2, EB-3): I-140, priority date and I-485",
    description:
      "How long each step takes right now for an employment-based green card: the I-140 at USCIS, your priority date in the Visa Bulletin, and the I-485 with the work permit and travel document, as dates.",
    who: "EB-1, EB-2 and EB-3.",
    inputs: ["bulletin", "office"],
    officeForm: { form: "I-485", category: "employment" },
    stages: [
      {
        kind: "note",
        id: "perm",
        name: "PERM labor certification",
        what: "Your employer first gets a prevailing wage and a PERM labor certification from the Department of Labor.",
        href: DOL_PROCESSING_TIMES_URL,
        hrefText: "Department of Labor processing times",
        end: {
          id: "perm-certified",
          label: "The Department of Labor certified the PERM",
          dateLabel: "When it was certified",
        },
      },
      {
        kind: "uscis",
        id: "i-140",
        form: "I-140",
        category: "all",
        name: "USCIS decides the I-140 petition",
        what: "Your employer, or you, files Form I-140.",
        href: "/uscis/i-140",
        hrefText: "I-140 processing times",
        start: {
          id: "i-140-filed",
          label: "I filed the I-140",
          dateLabel: "When USCIS received it",
        },
        end: {
          id: "i-140-approved",
          label: "USCIS approved the I-140",
          dateLabel: "When it was approved",
        },
      },
      {
        kind: "priority-date",
        id: "priority-date",
        categories: "employment",
        name: "Your priority date becomes current",
        what: "You wait in line by your priority date: the day the PERM was filed, or the I-140 if there was no PERM.",
        href: "/visa-bulletin",
        hrefText: "Visa Bulletin dates",
      },
      {
        kind: "uscis",
        id: "i-485",
        form: "I-485",
        category: "employment",
        name: "In the US: USCIS decides the I-485",
        what: "Once the Visa Bulletin lets you, you file the I-485, usually with the I-765 and I-131.",
        href: "/uscis/i-485",
        hrefText: "I-485 processing times",
        start: I485_FILED,
        end: I485_APPROVED,
      },
      EAD_STAGE,
      AP_STAGE,
    ],
    cases: [
      {
        label: "EB-1: no PERM",
        note: "EB-1 cases and national interest waivers skip the PERM: the I-140 is the first step.",
      },
      {
        label: "Premium processing",
        note: "For an extra fee, USCIS decides the I-140 within 15 business days (45 for some, such as national interest waivers). The range counts premium and regular cases together: without it, expect the later end.",
      },
      ABROAD_CASE,
    ],
  },
  {
    slug: "other-family",
    title:
      "Other family: siblings, adult children, relatives of green card holders",
    pageTitle:
      "Family preference green card timeline (F1 to F4): I-130, priority date and interview",
    description:
      "How long each step takes right now in the family preference categories F1, F2A, F2B, F3 and F4: the I-130 at USCIS, your priority date in the Visa Bulletin, and the steps after it.",
    who: "F1, F2A, F2B, F3 and F4.",
    inputs: ["bulletin"],
    stages: [
      {
        kind: "uscis",
        id: "i-130",
        form: "I-130",
        category: "all-other-relative",
        name: "USCIS decides the I-130 petition",
        what: "Your relative files Form I-130 with USCIS. The day USCIS receives it is your priority date: your place in line.",
        href: "/uscis/i-130",
        hrefText: "I-130 processing times",
        start: I130_FILED,
        end: I130_APPROVED,
      },
      {
        kind: "priority-date",
        id: "priority-date",
        categories: "family",
        name: "Your priority date becomes current",
        what: "You wait in line by your priority date, often for years.",
        href: "/visa-bulletin",
        hrefText: "Visa Bulletin dates",
      },
      {
        kind: "uscis",
        id: "i-485",
        form: "I-485",
        category: "family",
        name: "In the US: USCIS decides the I-485",
        what: "In the US, you file the I-485 once the Visa Bulletin lets you, usually with the I-765 and I-131.",
        href: "/uscis/i-485",
        hrefText: "I-485 processing times",
        start: I485_FILED,
        end: I485_APPROVED,
      },
    ],
    cases: [ABROAD_CASE],
  },
  {
    slug: "temporary",
    title: "Temporary work visa",
    pageTitle:
      "Work visa timeline (H-1B, L-1, O-1): the I-129 petition and the consulate",
    description:
      "How long the I-129 petition takes right now for H, L, O, P, Q and R work visas, as dates, and where to find the appointment wait at your consulate.",
    who: "H, L, O, P, Q and R visas.",
    inputs: [],
    stages: [
      {
        kind: "uscis",
        id: "i-129",
        form: "I-129",
        category: "all",
        name: "USCIS decides the I-129 petition",
        what: "Your employer files it. For an H-1B with a yearly limit, that is only after you are selected in the lottery.",
        href: "/uscis/i-129",
        hrefText: "I-129 processing times",
        start: {
          id: "i-129-filed",
          label: "My employer filed the I-129",
          dateLabel: "When USCIS received it",
        },
        end: {
          id: "i-129-approved",
          label: "USCIS approved the I-129",
          dateLabel: "When it was approved",
        },
      },
      {
        kind: "note",
        id: "appointment",
        name: "Outside the US: visa appointment",
        what: "You book the visa interview at a US consulate.",
        href: GLOBAL_VISA_WAIT_TIMES_URL,
        hrefText: "Global Visa Wait Times",
      },
    ],
    cases: [],
  },
];

export function pathBySlug(slug: string): PathSpec | undefined {
  return PATHS.find((path) => path.slug === slug);
}

/** The milestones a path's page lists, in the order of its steps */
export function pathMilestones(path: PathSpec): Milestone[] {
  return path.stages.flatMap((stage) =>
    stage.parallelTo !== undefined
      ? []
      : [
          ...(stage.start === undefined ? [] : [stage.start]),
          ...(stage.end === undefined ? [] : [stage.end]),
        ],
  );
}

/** The USCIS forms a path's page gives a range for, with their categories:
 * those of its USCIS steps, and the one a case's note adds (the I-751) */
export function pathForms(
  path: PathSpec,
): { form: string; category: string }[] {
  return [
    ...path.stages.flatMap((stage) =>
      stage.kind === "uscis"
        ? [{ form: stage.form, category: stage.category }]
        : [],
    ),
    ...path.cases.flatMap(({ form }) => (form === undefined ? [] : [form])),
  ];
}

// The data a path page needs, assembled by api/timeline.ts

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
  /** NVC's newest readings, enough of them for the /nvc page's range */
  nvc: { creation: NvcSeries; review: NvcSeries } | null;
  /** The posts in State's tool, with the date of its newest update */
  posts: PostQueue[] | null;
  ivAsOf: string | null;
  /** The field offices of the path's office form, if any */
  offices: OfficeOption[] | null;
  bulletin: BulletinOptions | null;
}

/** What the visitor told the page */
export interface TimelineInputs {
  /** A Milestone.id, or "" for none */
  milestone: string;
  /** Its month, "2026-03", or "" */
  date: string;
  /** A post slug, or "" */
  post: string;
  /** An office slug, or "" */
  office: string;
  /** A Visa Bulletin category key and area key, or "" */
  category: string;
  area: string;
  /** The month of the priority date, "2019-03", or "" */
  priorityDate: string;
}

export const EMPTY_INPUTS: TimelineInputs = {
  milestone: "",
  date: "",
  post: "",
  office: "",
  category: "",
  area: "",
  priorityDate: "",
};

// The answers in the page's address

/** The name each answer goes by in the page's address, after the #
 * ("#milestone=nvc-created&date=2026-03&consulate=manila"), so a
 * filled-in timeline can be bookmarked or shared */
const HASH_KEYS: [keyof TimelineInputs, string][] = [
  ["milestone", "milestone"],
  ["date", "date"],
  ["post", "consulate"],
  ["office", "office"],
  ["category", "category"],
  ["area", "country"],
  ["priorityDate", "priority"],
];

/** The answers as the page's fragment, or "" when nothing is filled in */
export function inputsToHash(inputs: TimelineInputs): string {
  const params = new URLSearchParams();
  for (const [field, key] of HASH_KEYS)
    if (inputs[field] !== "") params.set(key, inputs[field]);
  const query = params.toString();
  return query === "" ? "" : `#${query}`;
}

/** The answers a page's fragment holds. `allowed` lists the values each
 * select offers; a value it does not list, a name the page does not know, a
 * month that is not one, or a month without its milestone count as not
 * answered, so an old or edited link never shows a choice the page lacks.
 * A full date, as links made before the page asked for months have, counts
 * as its month. */
export function inputsFromHash(
  hash: string,
  allowed: Partial<Record<keyof TimelineInputs, readonly string[]>>,
): TimelineInputs {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const inputs = { ...EMPTY_INPUTS };
  for (const [field, key] of HASH_KEYS) {
    const value = params.get(key) ?? "";
    const options = allowed[field];
    inputs[field] =
      options !== undefined
        ? options.includes(value)
          ? value
          : ""
        : isIsoDate(value)
          ? value.slice(0, 7)
          : (validMonth(value, null) ?? "");
  }
  if (inputs.milestone === "") inputs.date = "";
  return inputs;
}

// Dates and durations

export interface DateRange {
  low: string;
  high: string;
}

/** A duration in days, as a range */
export interface Days {
  low: number;
  high: number;
}

/** Not rounded: formatDuration rounds once, to days or to months, so that a
 * range reads the same as on the form's own page */
function monthsToDays(months: number): number {
  return months * MONTH_DAYS;
}

/** A duration: "24–54 days" up to about four months, else "5–9 months" */
export function formatDuration({ low, high }: Days): string {
  if (high <= 120) {
    const [from, to] = [Math.round(low), Math.round(high)];
    return from === to ? `about ${from} days` : `${from}–${to} days`;
  }
  return formatRangeMonths(low / MONTH_DAYS, high / MONTH_DAYS);
}

// formatDateRange, which the /nvc page uses too, lives in dates.ts and is
// re-exported here for the timeline page and its tests.
export { formatDateRange };

function shift(range: DateRange, days: Days): DateRange {
  return {
    low: addDays(range.low, days.low),
    high: addDays(range.high, days.high),
  };
}

function shiftMonths(range: DateRange, low: number, high: number): DateRange {
  return { low: addMonths(range.low, low), high: addMonths(range.high, high) };
}

/** A range no earlier than today: a step that is not done cannot have ended
 * before today */
function fromToday(range: DateRange, today: string): DateRange {
  return {
    low: range.low > today ? range.low : today,
    high: range.high > today ? range.high : today,
  };
}

/** A real calendar date in ISO form: "2026-02-30" is not one, though
 * Date.parse reads it as March 2 */
function isIsoDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = Date.parse(date);
  return (
    !Number.isNaN(parsed) &&
    new Date(parsed).toISOString().slice(0, 10) === date
  );
}

/** The visitor's month, "2026-03", when it is one and not in the future */
export function validMonth(month: string, today: string | null): string | null {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (match === null || Number(match[1]) < 1900) return null;
  if (Number(match[2]) < 1 || Number(match[2]) > 12) return null;
  if (today !== null && month > today.slice(0, 7)) return null;
  return month;
}

/** The days a month the visitor gave can stand for: all of it, up to today
 * ("2026-10" on Oct 10, 2026 is Oct 1–10). The visitor gives months, not
 * days, as the estimates are not precise enough for a day to matter; the
 * month's span carries into the steps' ranges. */
export function monthSpan(month: string, today: string | null): DateRange {
  const [year, number] = month.split("-").map(Number);
  // day 0 of the next month is the last day of this one
  const last = new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10);
  return {
    low: `${month}-01`,
    high: today !== null && last > today ? today : last,
  };
}

/** A step's start as words: "Sep 2026" for a month the visitor gave, else
 * the dates */
function formatStart(range: DateRange): string {
  return range.low !== range.high &&
    range.low.endsWith("-01") &&
    monthOf(range.low) === monthOf(range.high)
    ? formatMonthYear(range.low)
    : formatDateRange(range);
}

/** The same with what joins it to a verb: "in Sep 2026", "on Oct 10,
 * 2026", or the dates */
function formatSince(range: DateRange): string {
  const start = formatStart(range);
  if (range.low === range.high) return `on ${start}`;
  return range.low.endsWith("-01") && monthOf(range.low) === monthOf(range.high)
    ? `in ${start}`
    : start;
}

// The estimates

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

interface Context {
  data: TimelineData;
  inputs: TimelineInputs;
  today: string | null;
}

/** "most likely 11–22 months after you file": a step the visitor files,
 * or one filed with it (the work permit with the I-485) */
function afterText(spec: StageSpec): string {
  return spec.start !== undefined || spec.parallelTo !== undefined
    ? "after you file"
    : "after the step before";
}

/** "Most likely Nov 2027 – Dec 2028", or for a step under way whose range
 * today is already in, "Most likely by Dec 6, 2026" */
function dateHeadline(
  end: DateRange,
  status: StageStatus,
  today: string | null,
): string {
  return status === "current" && today !== null && today >= end.low
    ? `Most likely by ${formatShortDate(end.high)}`
    : `Most likely ${formatDateRange(end)}`;
}

function uscisStage(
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
  const days = {
    low: monthsToDays(range.q[1]),
    high: monthsToDays(range.q[3]),
  };
  const outerDays = {
    low: monthsToDays(range.q[0]),
    high: monthsToDays(range.q[4]),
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
  if (range.queueMonths !== null) basis.push(QUEUE_BASIS);
  let warning = slowdownWarning(range, data.quarterLabel);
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
  let end = shiftMonths(start, range.q[1], range.q[3]);
  let outer = shiftMonths(start, range.q[0], range.q[4]);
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
      range.q,
      daysBetween(start.low, today) / MONTH_DAYS,
    );
    const latest = rangeAfterWaiting(
      range.q,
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

function nvcCreationStage(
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

/** A submission date far enough in the future that NVC's pace, measured
 * over four weeks, says nothing about it: the queue's length as it is now
 * is the estimate then. */
const NVC_PACE_HORIZON_DAYS = 60;

function nvcReviewStage(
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

/** The month the interview estimate reads a date's case as documentarily
 * complete in: its month */
function monthOf(date: string): string {
  return date.slice(0, 7);
}

/** A month counted from year 0, so that two months subtract: "2026-03" is
 * 2026 * 12 + 2 */
function monthNumber(month: string): number {
  return Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
}

/** When NVC would reach cases documentarily complete on `dq` at a post, by
 * two readings of State's tool (see interviewEstimate): the queue as it is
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

function interviewStage(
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
      headline: "Choose your consulate above to see its queue",
    };
  const [asOf, month] = post.history[post.history.length - 1];
  const override: PolicyEntry | null = scheduleOverrideFor(
    post.slug,
    asOf,
    today,
  );
  if (override !== null)
    return {
      ...base,
      headline: "No estimate while visa services are disrupted",
      // The chip carries the notice's own label, "Visa services paused",
      // which heads the note too: the note itself is the summary alone.
      warning: `${override.summary} See ${post.name}’s page.`,
      news: true,
      warningLabel: override.label,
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

/** "moved forward 4 months", "did not move", "moved back 3 months" */
function movedText(months: number): string {
  if (months === 0) return "did not move";
  return `moved ${months > 0 ? "forward" : "back"} ${formatWholeMonths(
    months,
  )}`;
}

function priorityDateStage(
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
        // they would have said: that one starts today at the earliest
        if (stage.kind === "uscis")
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
    case "priority-date":
      return priorityDateStage(stage, start, status, context, priorityMonth);
    case "note":
      return noteStage(stage, start, status);
  }
}

/** The one line the home page shows for a path: what its first dated step
 * takes right now, from the same data. "Most likely" is said once, on the
 * first figure, and the labels take no colon (Bence: one line per path on a
 * phone). */
export function pathSummary(path: PathSpec, data: TimelineData): string {
  const { stages } = estimateTimeline(path, data, EMPTY_INPUTS, null);
  const parts: string[] = [];
  // whether the next figure is the line's first
  let first = true;
  const figure = (label: string, days: Days) => {
    const part = `${label} ${first ? "most likely " : ""}${formatDuration(
      days,
    )}`;
    first = false;
    return part;
  };
  for (const { spec, days } of stages) {
    if (spec.parallelTo !== undefined) continue;
    let part: string | null = null;
    if (spec.kind === "uscis" && days !== null) part = figure(spec.form, days);
    else if (spec.kind === "nvc-review" && days !== null)
      part = figure("NVC", days);
    else if (spec.kind === "interview")
      part = "the interview queue at your consulate";
    else if (spec.kind === "priority-date")
      part =
        spec.categories === "family"
          ? "your priority date, often years"
          : "your priority date";
    if (part !== null) parts.push(part);
    if (parts.length === 3) break;
  }
  const line =
    parts.length > 1
      ? `${parts.slice(0, -1).join(", ")}, then ${parts[parts.length - 1]}`
      : parts.join("");
  return `${line.charAt(0).toUpperCase()}${line.slice(1)}.`;
}

/** A case's note with its figure filled in: its sentences, then how long
 * USCIS most likely takes to decide the form it names, by the form's range
 * (the one its own step would show), when the data has one */
export function caseNote(pathCase: PathCase, data: TimelineData): string {
  const { note, form } = pathCase;
  const range =
    form === undefined
      ? undefined
      : data.ranges[`${form.form}/${form.category}`];
  if (range === undefined || range.suppressed !== null || range.priorityDate)
    return note;
  const days = {
    low: monthsToDays(range.q[1]),
    high: monthsToDays(range.q[3]),
  };
  return `${note} USCIS most likely decides it in ${formatDuration(days)}.`;
}
