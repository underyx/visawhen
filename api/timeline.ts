import type { Form, Period, UscisData } from "./uscis";
import {
  getActiveOffices,
  getData as getUscisData,
  newestQuarter,
} from "./uscis";
import type { NvcSeries } from "./nvc";
import { getData as getNvcData } from "./nvc";
import {
  getIvScheduleAsOf,
  getIvScheduleHistory,
  getRecentIssuancesOfClasses,
} from "./consulates";
import { getData as getBulletinData } from "./visaBulletin";
import { getWaitTimes } from "./waitTimes";
import { POST_COUNTRIES } from "./searchTerms";
import {
  casesMovedQuarters,
  categoryMovedQuarters,
  categoryRanges,
  clearingSuppressed,
  compareClearing,
  fourQuarterClearing,
  movedDirection,
  withoutMisleadingClearing,
} from "../components/estimate";
import {
  ALL_CATEGORIES,
  cleanData,
  isServiceCenter,
  officeCategoryCounts,
  officePointOptions,
  quarterLabel,
  rarelyApproves,
  SERVICE_CENTER_FORMS,
  sumCounts,
  toPoints,
} from "../components/uscis";
import { filedLine } from "../components/line";
import {
  AREAS,
  CATEGORIES,
  cutoffChange,
  getMovement,
  getSeries,
  newestMonth,
} from "../components/visaBulletin";
import { IV_CATEGORY_BY_CLASS, monthsBehind } from "../components/consulates";
import { daysBetween } from "../components/dates";
import { sortBy } from "../components/sortBy";
import { scheduleOverrideFor } from "../components/policy";
import type {
  AppointmentPost,
  BulletinOptions,
  OfficeOption,
  PostQueue,
  TimelineData,
  TypicalWait,
} from "../components/timeline/data";
import type { PathSpec } from "../components/timeline/paths";
import { pathForms } from "../components/timeline/paths";

// The data a timeline page is built with, at build time: only what its
// path's steps need, from the same files and by the same rules as the
// section pages, so that the two agree.

/** NVC readings older than this before the newest are not needed: the /nvc
 * range reads at most six weeks back (components/nvcReview.ts) */
const NVC_HISTORY_DAYS = 120;

function recentReadings(series: NvcSeries): NvcSeries {
  const dates = Object.keys(series).sort();
  const newest = dates[dates.length - 1];
  return Object.fromEntries(
    dates
      .filter((date) => daysBetween(date, newest) <= NVC_HISTORY_DAYS)
      .map((date) => [date, series[date]]),
  );
}

/** The field offices of a form, each with the verdict its office page gives
 * on the category the page opens with (or on all categories together): by
 * the office page's rule, no verdict in a quarter cases moved in or out,
 * with too few decisions, or at an office that almost never approves these
 * cases. Service centers are left out: a visitor knows their field office. */
function officeOptions(
  periods: Period[],
  form: Form,
  category: string | null,
): OfficeOption[] {
  const key = category ?? ALL_CATEGORIES;
  const options = officePointOptions(form.form);
  // the office page compares a field office of the I-130 and the I-485
  // with the other field offices, whose piles the service centers dwarf
  const fieldOffices = SERVICE_CENTER_FORMS.includes(form.form)
    ? form.offices.filter(({ name }) => !isServiceCenter(name))
    : null;
  const nationalPoints = toPoints(
    periods,
    fieldOffices === null
      ? officeCategoryCounts(form.officeTotals, key)
      : sumCounts(
          fieldOffices.map(({ quarters }) =>
            officeCategoryCounts(quarters, key),
          ),
        ),
    options,
  );
  return getActiveOffices(form)
    .filter(({ name }) => !isServiceCenter(name))
    .map((office) => {
      const total = toPoints(periods, office.quarters, options);
      const counts =
        key === ALL_CATEGORIES
          ? total
          : toPoints(
              periods,
              officeCategoryCounts(office.quarters, key),
              options,
            );
      let verdict: OfficeOption["verdict"] = null;
      if (counts.length > 0) {
        const moved =
          key === ALL_CATEGORIES
            ? casesMovedQuarters(total)
            : categoryMovedQuarters(total, counts);
        const points = withoutMisleadingClearing(counts);
        const current = points[points.length - 1];
        const officeClearing = fourQuarterClearing(points, current.quarter);
        const nationalClearing = fourQuarterClearing(
          nationalPoints,
          current.quarter,
        );
        if (
          clearingSuppressed(current) === null &&
          movedDirection(points, moved, current.quarter) === null &&
          !rarelyApproves(current) &&
          officeClearing !== null &&
          nationalClearing !== null
        )
          verdict = compareClearing(
            officeClearing.months,
            nationalClearing.months,
          );
      }
      return {
        slug: office.slug,
        name:
          office.stateCode === null
            ? office.name
            : `${office.name}, ${office.stateCode}`,
        verdict,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function postQueues(today: string): Promise<PostQueue[]> {
  const posts = await getIvScheduleHistory("relative");
  return posts
    .map(({ slug, name, history }) => {
      const [asOf] = history[history.length - 1];
      const override = scheduleOverrideFor(slug, asOf, today);
      return {
        slug,
        name,
        country: POST_COUNTRIES[slug] ?? null,
        history,
        disruption: override && {
          label: override.label,
          summary: override.summary,
        },
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

const regionNames = new Intl.DisplayNames(["en"], {
  type: "region",
  style: "short",
});

/** The countries POST_COUNTRIES names in another way than the browser does */
const COUNTRY_CODES: Record<string, string> = {
  "Bosnia and Herzegovina": "BA",
  Burma: "MM",
  "Cabo Verde": "CV",
  "Côte d'Ivoire": "CI",
  "Czech Republic": "CZ",
  "Democratic Republic of the Congo": "CD",
  "Hong Kong and Macau": "HK",
  "Israel, the West Bank and Gaza": "IL",
  "Republic of the Congo": "CG",
  "Trinidad and Tobago": "TT",
  Turkey: "TR",
};
const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
for (const code of letters.flatMap((a) => letters.map((b) => a + b))) {
  const name = regionNames.of(code);
  if (name !== undefined && name !== code) COUNTRY_CODES[name] ??= code;
}

async function appointmentPosts(
  today: string,
): Promise<NonNullable<TimelineData["appointments"]>> {
  const { asOf, posts } = await getWaitTimes();
  return {
    asOf,
    posts: posts
      .map(({ slug, name, country, waits }): AppointmentPost => {
        // a post State gives a wait for is open for these visas, whatever a
        // notice says about its other ones
        const override =
          waits.work === null ? scheduleOverrideFor(slug, asOf, today) : null;
        return {
          slug,
          name,
          country,
          // "Turkey (Türkiye)" is Turkey
          code: COUNTRY_CODES[(country ?? "").replace(/ \(.*/, "")] ?? null,
          wait: waits.work,
          disruption: override && {
            label: override.label,
            summary: override.summary,
          },
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/** The visa classes of the work visas State gives an appointment wait for
 * (H, L, O, P and Q), and of the family who apply with them */
const WORK_CLASS = /^(h1b|h1c|h2a|h2b|h3|h4|l1|l2|o[123]|p[1234]|q1)$/;

/** The waits of the middle half of the visas, when each post's wait counts
 * once for each visa it issued: most posts are small, with a short wait, and
 * most people are not at one */
export function middleHalf(
  posts: { wait: number; visas: number }[],
): TypicalWait | null {
  const sorted = sortBy(posts, ({ wait }) => wait);
  const all = posts.reduce((sum, { visas }) => sum + visas, 0);
  if (all === 0) return null;
  const at = (share: number) => {
    let sum = 0;
    return sorted.find(({ visas }) => (sum += visas) >= all * share)!.wait;
  };
  return { low: at(0.25), high: at(0.75) };
}

/** The usual wait for a path's interview or visa appointment, before the
 * visitor chooses a consulate, or null for a path with neither */
async function typicalWait(
  path: PathSpec,
  today: string,
): Promise<TypicalWait | null> {
  const kinds = new Set(path.stages.map(({ kind }) => kind));
  if (kinds.has("interview")) {
    const issued = await getRecentIssuancesOfClasses(
      (slug) => IV_CATEGORY_BY_CLASS[slug] === "relative",
    );
    return middleHalf(
      (await postQueues(today)).flatMap(({ slug, history, disruption }) => {
        const [asOf, month] = history[history.length - 1];
        return month === null || disruption !== null
          ? []
          : [
              {
                wait: Math.max(0, monthsBehind(asOf, month)),
                visas: issued.get(slug) ?? 0,
              },
            ];
      }),
    );
  }
  if (kinds.has("appointment")) {
    const issued = await getRecentIssuancesOfClasses((slug) =>
      WORK_CLASS.test(slug),
    );
    return middleHalf(
      (await getWaitTimes()).posts.flatMap(({ slug, waits }) =>
        waits.work === null
          ? []
          : [{ wait: waits.work, visas: issued.get(slug) ?? 0 }],
      ),
    );
  }
  return null;
}

async function bulletinOptions(
  kind: "family" | "employment",
): Promise<BulletinOptions> {
  const data = await getBulletinData();
  const month = newestMonth(data);
  const newest = data.bulletins[month];
  const categories = CATEGORIES.filter((category) => category.kind === kind);
  const cells: BulletinOptions["cells"] = {};
  for (const category of categories) {
    cells[category.key] = {};
    for (const area of AREAS) {
      const series = getSeries(data, "finalAction", category.key, area.key);
      const final = newest.finalAction[category.key]?.[area.key];
      if (final === undefined || series.length === 0) continue;
      // a line the Dates for Filing chart leaves out takes its Final Action
      // Date, which has no change of its own to show under it
      const filing = newest.datesForFiling[category.key]?.[area.key];
      cells[category.key][area.key] = {
        final,
        filing: filing ?? final,
        finalChange: cutoffChange(series),
        filingChange:
          filing === undefined
            ? null
            : cutoffChange(
                getSeries(data, "datesForFiling", category.key, area.key),
              ),
        year: getMovement(series, 12),
        fiveYears: getMovement(series, 60),
      };
    }
  }
  const areas = AREAS.filter((area) =>
    categories.some((category) => cells[category.key][area.key] !== undefined),
  );
  return {
    month,
    categories: categories.map(({ key, slug, name, who }) => ({
      key,
      slug,
      name,
      who,
    })),
    areas: areas.map(({ key, slug, name }) => ({ key, slug, name })),
    cells,
  };
}

// The USCIS data is 13 MB of JSON: read and cleaned once per build, not
// once per path
let uscisPromise: Promise<UscisData> | undefined;

function getUscis(): Promise<UscisData> {
  if (uscisPromise === undefined)
    uscisPromise = getUscisData().then((data) => cleanData(data));
  return uscisPromise;
}

/** The ranges of the USCIS forms a path's page shows (its steps' and its
 * cases'), and the line of each, by "form/category" */
function pathRanges(
  uscis: UscisData,
  path: PathSpec,
): Pick<TimelineData, "ranges" | "lines"> {
  const ranges: TimelineData["ranges"] = {};
  const lines: TimelineData["lines"] = {};
  for (const { form: formName, category } of pathForms(path)) {
    const form = uscis.forms.find((candidate) => candidate.form === formName);
    if (form === undefined) continue;
    const range = categoryRanges(form).find(({ key }) => key === category);
    if (range === undefined) continue;
    ranges[`${formName}/${category}`] = range;
    const line = filedLine(form, category, uscis.periods);
    if (line !== null) lines[`${formName}/${category}`] = line;
  }
  return { ranges, lines };
}

async function pathNvc(path: PathSpec): Promise<TimelineData["nvc"]> {
  const kinds = new Set(path.stages.map(({ kind }) => kind));
  if (!kinds.has("nvc-creation") && !kinds.has("nvc-review")) return null;
  const data = await getNvcData();
  return {
    creation: recentReadings(data.creation),
    review: recentReadings(data.review),
  };
}

/** The data the home page's line on each path rests on: the USCIS ranges,
 * NVC's readings and the usual wait at the consulates, nothing a visitor has
 * to choose */
export async function getPathSummaryData(
  path: PathSpec,
  today: string,
): Promise<TimelineData> {
  const uscis = await getUscis();
  const newest = newestQuarter(uscis);
  const period = uscis.periods.find(({ quarter }) => quarter === newest);
  return {
    quarterLabel: period === undefined ? "" : quarterLabel(period),
    ...pathRanges(uscis, path),
    nvc: await pathNvc(path),
    posts: null,
    ivAsOf: null,
    appointments: null,
    typicalWait: await typicalWait(path, today),
    offices: null,
    bulletin: null,
  };
}

/** Everything a path's page needs on a day, and nothing another path's would */
export async function getTimelineData(
  path: PathSpec,
  today: string,
): Promise<TimelineData> {
  const uscis = await getUscis();
  const newest = newestQuarter(uscis);
  const period = uscis.periods.find(({ quarter }) => quarter === newest);
  const nvc = await pathNvc(path);
  const officeForm =
    path.officeForm === undefined
      ? undefined
      : uscis.forms.find(({ form }) => form === path.officeForm?.form);
  const hasInterview = path.stages.some(({ kind }) => kind === "interview");
  const priorityDate = path.stages.find(
    (stage) => stage.kind === "priority-date",
  );
  return {
    quarterLabel: period === undefined ? "" : quarterLabel(period),
    ...pathRanges(uscis, path),
    nvc,
    posts: hasInterview ? await postQueues(today) : null,
    ivAsOf: hasInterview ? await getIvScheduleAsOf() : null,
    appointments: path.stages.some(({ kind }) => kind === "appointment")
      ? await appointmentPosts(today)
      : null,
    typicalWait: await typicalWait(path, today),
    offices:
      officeForm === undefined || path.officeForm === undefined
        ? null
        : officeOptions(uscis.periods, officeForm, path.officeForm.category),
    bulletin:
      priorityDate !== undefined && priorityDate.kind === "priority-date"
        ? await bulletinOptions(priorityDate.categories)
        : null,
  };
}
