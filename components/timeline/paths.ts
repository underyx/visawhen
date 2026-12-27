import { DOL_PROCESSING_TIMES_URL } from "../links";

// The path pages: which steps each route through the process has, in order,
// and what the visitor can say has happened.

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
  | (StageBase & { kind: "appointment" })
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
  title: string;
  /** Its row on the home page */
  home: {
    /** The heading it is under, which its title goes on from */
    group: "citizen" | "other" | "temporary" | "after";
    title: string;
    /** What the figure leaves out: "+ interview wait", or with how long it
     * takes, when we can tell: "+ 8–22 months for interview" */
    then?: {
      plain: string;
      timed?: {
        before: string;
        /** The wait at the consulates, or for a USCIS form */
        time: "consulate" | { form: string; category: string };
        after: string;
      };
    };
  };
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

export const I130_FILED: Milestone = {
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
    home: {
      group: "citizen",
      title: "Spouse, parent or child, living abroad",
      then: {
        plain: "+ interview wait",
        timed: { before: "+ ", time: "consulate", after: " for interview" },
      },
    },
    pageTitle:
      "Spouse visa timeline (CR-1, IR-1): I-130, NVC and interview waits",
    description:
      "How long each step takes right now for a spouse, parent or child of a US citizen immigrating through a US consulate: the I-130 at USCIS, the National Visa Center, and the interview queue at your consulate, as dates.",
    who: "IR-1, CR-1, IR-2 and IR-5 visas",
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
    home: {
      group: "citizen",
      title: "Spouse, parent or child, living in the US",
    },
    pageTitle:
      "Marriage green card timeline in the US: I-130, I-485, work permit waits",
    description:
      "How long each step takes right now for the spouse, parent or child of a US citizen getting a green card without leaving the US: the I-485 with the I-130, the work permit and the travel document, as dates.",
    who: "Adjustment of status, Form I-485",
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
    home: {
      group: "citizen",
      title: "Fiancé(e)",
      then: {
        plain: "+ interview, then I-485",
        timed: {
          before: "+ interview, then ",
          time: { form: "I-485", category: "family" },
          after: " for I-485",
        },
      },
    },
    pageTitle:
      "K-1 fiancé(e) visa timeline: I-129F, interview and green card waits",
    description:
      "How long each step takes right now for the fiancé(e) of a US citizen: the I-129F at USCIS, the K-1 interview, and the I-485 green card application after the wedding, as dates.",
    who: "K-1 visa, then a green card",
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
    home: {
      group: "after",
      title: "Removing conditions on a 2-year card",
    },
    pageTitle:
      "I-751 timeline: how long removing conditions on a green card takes now",
    description:
      "How long the I-751 takes right now, as dates, for people with a 2-year green card from marriage who are removing its conditions to get a 10-year card.",
    who: "After a green card by marriage, Form I-751",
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
    home: {
      group: "after",
      title: "Becoming a US citizen",
    },
    pageTitle: "N-400 citizenship timeline: how long naturalization takes now",
    description:
      "How long the N-400 takes right now, as dates, with a check of how your own field office compares with the rest of the country.",
    who: "Naturalization, Form N-400",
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
    home: {
      group: "other",
      title: "Green card through work",
      then: { plain: "+ priority date wait" },
    },
    pageTitle:
      "Employment green card timeline (EB-1, EB-2, EB-3): I-140, priority date and I-485",
    description:
      "How long each step takes right now for an employment-based green card: the I-140 at USCIS, your priority date in the Visa Bulletin, and the I-485 with the work permit and travel document, as dates.",
    who: "EB-1, EB-2 and EB-3",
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
    home: {
      group: "other",
      title: "Siblings, adult children, and family of green card holders",
    },
    pageTitle:
      "Family preference green card timeline (F1 to F4): I-130, priority date and interview",
    description:
      "How long each step takes right now in the family preference categories F1, F2A, F2B, F3 and F4: the I-130 at USCIS, your priority date in the Visa Bulletin, and the steps after it.",
    who: "F1, F2A, F2B, F3 and F4",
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
    home: {
      group: "temporary",
      title: "Temporary work visa",
      then: {
        plain: "+ visa appointment",
        timed: {
          before: "+ ",
          time: "consulate",
          after: " for visa appointment",
        },
      },
    },
    pageTitle:
      "Work visa timeline (H-1B, L-1, O-1): the I-129 petition and the consulate",
    description:
      "How long the I-129 petition takes right now for H, L, O, P, Q and R work visas, and the wait for a visa appointment at your consulate, as dates.",
    who: "H, L, O, P, Q and R visas",
    inputs: ["consulate"],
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
        kind: "appointment",
        id: "appointment",
        name: "Outside the US: visa appointment",
        what: "After USCIS approves the petition, you book a visa interview at a US consulate.",
        href: "/visa-wait-times",
        hrefText: "appointment wait times",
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
