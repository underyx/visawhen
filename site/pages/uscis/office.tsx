import {
  getActiveForms,
  getActiveOffices,
  getData,
  type Form,
  latestQuarter,
  type Office,
  type UscisData,
} from "../../../api/uscis";
import {
  categoryMovedQuarters,
  categoryRanges,
  type CategoryRange,
  casesMovedQuarters,
  CLEARING_COMPARISON_FACTOR,
  clearingSuppressed,
  compareClearing,
  formatRangeMonths,
  fourQuarterClearing,
  headlineRange,
  movedDirection,
  PRIORITY_DATE_CUTOFFS,
  routedQuarters,
  withoutMisleadingClearing,
} from "../../../components/estimate";
import {
  ALL_CATEGORIES,
  approximately,
  type ChartBreak,
  cleanData,
  formatCount,
  formatMonths,
  isServiceCenter,
  NATIONAL_OFFICE_CATEGORIES,
  officeCategoryCounts,
  officeCategoryName,
  officeCategoryPoints,
  officeCategoryWho,
  officePointOptions,
  openingOfficeCategory,
  type QuarterPoint,
  quarterLabel,
  rarelyApproves,
  SERVICE_CENTER_FORMS,
  sumCounts,
  toPoints,
} from "../../../components/uscis";
import UscisCases, { uscisCases } from "../../../components/UscisCases";
import UscisStats from "../../../components/UscisStats";
import { Sign, SignAnswer } from "../../../components/Sign";
import { addMonths, formatMonthRange } from "../../../components/dates";
import MoreDetails, { Fold, Folds } from "../../../components/MoreDetails";
import { PolicyNews } from "../../../components/PolicyBanner";
import { breadcrumbs } from "../../../components/structuredData";
import TemporaryNotice from "../../../components/TemporaryNotice";
import {
  ChoiceChips,
  Choices,
  ChosenText,
  chosenRow,
} from "../../../components/Choice";
import { ListRow, ListRows } from "../../../components/ListRow";
import { getToday, Head } from "../../context";
import { OutcomesChart, WaitChart } from "../../islands";
import type { Page } from "../../render";
import {
  Anchor,
  BackLink,
  Stack,
  Table,
  Text,
  Title,
} from "../../../components/ui";

/** How the field offices' piles compare with the national range, where they
 * are much longer than it suggests (fieldOfficeCaveat). */
interface FieldOfficeCaveat {
  /** The newest quarter, "Apr–Jun 2026" */
  label: string;
  /** The field offices' pending count and decisions of the category in the
   * newest quarter, and the months it would take them to clear the former
   * at the pace of the latter; the same months the quarter before */
  pending: number;
  decided: number;
  months: number;
  previousMonths: number | null;
  /** Whether their pile more than doubled that quarter: USCIS moved cases
   * to the field offices */
  moved: boolean;
  /** Field offices whose own pile would take longer than the top of the
   * most likely range to clear at their own pace, of `offices` */
  over: number;
  offices: number;
}

/** The office's numbers for one category of the per-office report, or for
 * all of them together (ALL_CATEGORIES). */
interface CategoryView {
  key: string;
  /** "Immediate Relative", or "All categories" */
  name: string;
  points: QuarterPoint[];
  /** The quarters in which USCIS moved cases in or out: those of all the
   * office's categories together, and for a category also those in which
   * its own pile more than doubled or halved (categoryMovedQuarters) */
  moved: string[];
  /** The quarters of `moved` whose receipts include new filings routed to
   * the office (routedQuarters) */
  routed: string[];
  /** Whether the office almost never approves these cases in its newest
   * quarter (rarelyApproves) */
  rarelyApproved: boolean;
  /** The time to clear the office's backlog at the pace of its last four
   * quarters, next to the same for the whole country, or for all field
   * offices together on the field office pages of SERVICE_CENTER_FORMS;
   * null when either is unknown */
  comparison: {
    office: number;
    national: number;
    /** What `national` is of */
    base: "field offices" | "country";
  } | null;
  /** What a filer in this category can expect nationally: the all-forms
   * report's same category, or for all categories together the form's main
   * one. Null when the all-forms report has no such category. */
  nationalRange: CategoryRange | null;
  /** Where the field offices' piles of this category would take much longer
   * to clear than the national range and the national pile suggest */
  caveat: FieldOfficeCaveat | null;
}

interface Props {
  form: string;
  formSlug: string;
  formTitle: string;
  slug: string;
  name: string;
  stateCode: string | null;
  /** One per category the office pages of this form break down, then all
   * categories together; just the latter for most forms */
  views: CategoryView[];
  /** The view the page opens with: the category most of the office's
   * visitors are in (openingOfficeCategory) */
  defaultView: string;
  /** The quarter of USCIS's national median, "Apr–Jun 2026" */
  nationalLabel: string;
  /** Whether some of the pending cases of all categories together wait on
   * the Visa Bulletin */
  waitsForVisas: boolean;
  source: string;
}

export async function pages(): Promise<Page[]> {
  const data = cleanData(await getData());
  return getActiveForms(data).flatMap((form) =>
    getActiveOffices(form).map((office) => ({
      path: `/uscis/${form.slug}/${office.slug}`,
      render: async () => <OfficePage {...getProps(office, form, data)} />,
    })),
  );
}

/** The months it would take to clear a pile at a quarter's pace of
 * decisions, counting a pile nobody decided anything of as endless. */
function clearingMonths(pending: number | null, decided: number | null) {
  if (pending === null || decided === null) return null;
  if (decided === 0) return pending > 0 ? Infinity : null;
  return pending / (decided / 3);
}

function getProps(office: Office, form: Form, data: UscisData): Props {
  const ranges = categoryRanges(form);
  const sameNationally = NATIONAL_OFFICE_CATEGORIES[form.form] ?? [];
  const options = officePointOptions(form.form);
  const total = toPoints(data.periods, office.quarters, options);
  // the categories this office has numbers for, on forms whose pages break
  // them down
  const categories = officeCategoryPoints(data.periods, form, office.quarters);
  // A field office of a form whose service centers hold much of the pile is
  // compared with the other field offices, not with the whole country.
  const fieldOffices =
    SERVICE_CENTER_FORMS.includes(form.form) && !isServiceCenter(office.name)
      ? form.offices.filter(({ name }) => !isServiceCenter(name))
      : null;
  const nationalQuarter = latestQuarter(form.quarters);
  const view = (
    key: string,
    name: string,
    counts: QuarterPoint[],
  ): CategoryView => {
    const moved =
      key === ALL_CATEGORIES
        ? casesMovedQuarters(total)
        : categoryMovedQuarters(total, counts);
    const rarelyApproved = rarelyApproves(counts[counts.length - 1]);
    const points = withoutMisleadingClearing(counts).map((point, index) =>
      // no time to clear a pile the office almost never approves from
      rarelyApproved && index === counts.length - 1
        ? { ...point, waitMonths: null }
        : point,
    );
    const latest = points[points.length - 1].quarter;
    const nationalPoints = toPoints(
      data.periods,
      fieldOffices === null
        ? officeCategoryCounts(form.officeTotals, key)
        : sumCounts(
            fieldOffices.map(({ quarters }) =>
              officeCategoryCounts(quarters, key),
            ),
          ),
      options,
    );
    const officeClearing = fourQuarterClearing(points, latest);
    const nationalClearing = fourQuarterClearing(nationalPoints, latest);
    const nationalRange =
      key === ALL_CATEGORIES
        ? headlineRange(ranges, form.form)
        : sameNationally.includes(key)
          ? (ranges.find((range) => range.key === key) ?? null)
          : null;
    // The field offices' piles against the range: where they would take
    // longer to clear than both the top of the most likely range and the
    // national pile the range was calibrated on, the range understates
    // what a case at a field office is up against.
    let caveat: FieldOfficeCaveat | null = null;
    const fieldCurrent = nationalPoints[nationalPoints.length - 1];
    const fieldPrevious = nationalPoints[nationalPoints.length - 2];
    const nationalVariant = form.quarters[nationalQuarter ?? ""]?.variants.find(
      (variant) => variant.key === key,
    );
    const nationalMonths = clearingMonths(
      nationalVariant?.pending ?? null,
      nationalVariant === undefined ||
        nationalVariant.approved === null ||
        nationalVariant.denied === null
        ? null
        : nationalVariant.approved + nationalVariant.denied,
    );
    if (
      fieldOffices !== null &&
      key !== ALL_CATEGORIES &&
      nationalRange !== null &&
      !nationalRange.priorityDate &&
      nationalRange.suppressed === null &&
      fieldCurrent !== undefined &&
      fieldCurrent.quarter === latest &&
      fieldCurrent.waitMonths !== null &&
      fieldCurrent.pending !== null &&
      fieldCurrent.completions !== null &&
      nationalMonths !== null &&
      fieldCurrent.waitMonths > nationalRange.q[3] &&
      fieldCurrent.waitMonths > nationalMonths
    ) {
      const own = fieldOffices.flatMap(({ quarters }) => {
        const counts = officeCategoryCounts(quarters, key)[latest];
        if (counts === undefined) return [];
        const months = clearingMonths(
          counts.pending,
          counts.approved === null || counts.denied === null
            ? null
            : counts.approved + counts.denied,
        );
        return months === null ? [] : [months];
      });
      caveat = {
        label: fieldCurrent.label,
        pending: fieldCurrent.pending,
        decided: fieldCurrent.completions,
        months: fieldCurrent.waitMonths,
        previousMonths: fieldPrevious?.waitMonths ?? null,
        moved: casesMovedQuarters(nationalPoints).includes(latest),
        over: own.filter((months) => months > nationalRange.q[3]).length,
        offices: own.length,
      };
    }
    return {
      key,
      name,
      points,
      moved,
      routed: routedQuarters(points, moved),
      rarelyApproved,
      comparison:
        officeClearing === null || nationalClearing === null
          ? null
          : {
              office: officeClearing.months,
              national: nationalClearing.months,
              base: fieldOffices === null ? "country" : "field offices",
            },
      nationalRange,
      caveat,
    };
  };
  const views = [
    ...categories.map(({ category, points }) =>
      view(category.key, officeCategoryName(category), points),
    ),
    view(ALL_CATEGORIES, "All categories", total),
  ];
  const latest = total[total.length - 1].quarter;
  const nationalPeriod = data.periods.find(
    (period) => period.quarter === nationalQuarter,
  );
  return {
    form: form.form,
    formSlug: form.slug,
    formTitle: form.title,
    slug: office.slug,
    name: office.name,
    stateCode: office.stateCode,
    views,
    defaultView: openingOfficeCategory(
      form.form,
      total,
      categories.map(({ category, points }) => ({
        key: category.key,
        points,
      })),
    ),
    waitsForVisas: ranges.some(({ priorityDate }) => priorityDate),
    nationalLabel:
      nationalPeriod === undefined ? "" : quarterLabel(nationalPeriod),
    source:
      form.officeSources[latest] ??
      form.officeSources[latestQuarter(form.officeSources) ?? ""],
  };
}

/** "I-130 (Immediate Relative)", or just "I-130" for all categories together */
function who(form: string, view: CategoryView): string {
  return view.key === ALL_CATEGORIES ? form : `${form} (${view.name})`;
}

/** Why the national range may understate the wait: USCIS deciding far fewer
 * of these cases than usual (CategoryRange.shock), and the field offices'
 * piles being much longer than the range suggests (CategoryView.caveat). A
 * short summary, with the field offices' numbers behind "Details"; nothing
 * when neither applies. */
function RangeWarning({
  form,
  view,
  nationalLabel,
}: {
  form: string;
  view: CategoryView;
  nationalLabel: string;
}) {
  const range = view.nationalRange;
  if (range === null || range.priorityDate || range.suppressed !== null)
    return null;
  const { caveat } = view;
  const fewer =
    range.shock && range.shockRatio !== null
      ? Math.round((1 - range.shockRatio) * 100)
      : null;
  const shock =
    fewer === null
      ? null
      : `USCIS decided ${fewer}% fewer of these cases in ${nationalLabel} than its average over the four quarters before.`;
  if (shock === null && caveat === null) return null;
  // The summary stays within two sentences; with both warnings, the numbers
  // of each go behind "Details".
  const summary =
    caveat === null
      ? `USCIS decided ${fewer}% fewer of these cases than usual in ${nationalLabel}. Plan for the later end of the range.`
      : shock === null
        ? "The field offices have so many of these cases waiting that your case may take longer than this range."
        : "USCIS is deciding far fewer of these cases than usual, and the field offices have so many waiting that your case may take longer than this range.";
  return (
    <TemporaryNotice>
      <Stack gap="xs">
        <Text inherit>{summary}</Text>
        {caveat !== null && (
          <MoreDetails>
            {shock !== null && <Text size="sm">{shock}</Text>}
            <Text size="sm">
              {`${
                caveat.moved
                  ? `USCIS moved ${form} cases to the field offices in ${caveat.label}. At the end of that quarter, they`
                  : `At the end of ${caveat.label}, the field offices`
              } had ${formatCount(caveat.pending)} ${
                range.name
              } cases waiting, and they decided ${formatCount(
                caveat.decided,
              )} in the quarter. At that speed, deciding all of them would take ${formatMonths(
                caveat.months,
              )}${
                caveat.previousMonths === null
                  ? ""
                  : ` (${formatMonths(
                      caveat.previousMonths,
                    )} the quarter before)`
              }. At ${caveat.over} of the ${
                caveat.offices
              } field offices, the cases already waiting would take longer than the most likely range to decide, at that office's own speed.`}
            </Text>
          </MoreDetails>
        )}
      </Stack>
    </TemporaryNotice>
  );
}

/** What the sentences call the office: "the San Francisco office", but "the
 * Nebraska Service Center" */
interface OfficeName {
  isCenter: boolean;
  phrase: string;
}

function officeName(name: string): OfficeName {
  const isCenter = /\bCenter$/.test(name);
  return { isCenter, phrase: isCenter ? `the ${name}` : `the ${name} office` };
}

/** The lines on a view's charts at the quarters in which USCIS moved cases */
function chartBreaks(view: CategoryView, office: OfficeName): ChartBreak[] {
  const { points } = view;
  const isTotal = view.key === ALL_CATEGORIES;
  return view.moved.flatMap((quarter) => {
    const point = points.find((candidate) => candidate.quarter === quarter);
    const direction = movedDirection(points, view.moved, quarter);
    if (point === undefined || direction === null) return [];
    return [
      {
        quarter,
        label:
          direction === "out"
            ? "cases moved out"
            : view.routed.includes(quarter)
              ? "cases moved or routed in"
              : "cases moved in",
        text: `In ${point.label}, USCIS moved ${isTotal ? "" : "these "}cases ${
          direction === "in" ? "to" : "away from"
        } ${office.phrase}${
          view.routed.includes(quarter)
            ? " and routed new filings here, which the filings line counts"
            : ""
        }: its pile, and the time to clear it, changed for that reason, not because the office sped up or fell behind.`,
      },
    ];
  });
}

/** What the office's pace is compared with */
function comparisonBase(view: CategoryView): string {
  return view.comparison?.base === "field offices"
    ? "all field offices together"
    : "the country as a whole";
}

/** How the office's pace compares, or null when that would mean nothing.
 *
 * Four quarters' pace on both sides, and a verdict only beyond 1.5 times
 * (compareClearing): a single quarter's pace swings too much to call one
 * office slower than the rest. The verdict alone, in plain words: the months
 * at a four-quarter pace read as a wait, and during a slowdown they are far
 * shorter than the pile at the current pace (the cards). */
function officePace(
  view: CategoryView,
): ReturnType<typeof compareClearing> | null {
  const { points, comparison } = view;
  const current = points[points.length - 1];
  if (
    clearingSuppressed(current) !== null ||
    movedDirection(points, view.moved, current.quarter) !== null ||
    view.rarelyApproved ||
    comparison === null
  )
    return null;
  return compareClearing(comparison.office, comparison.national);
}

/** The page's answer: the national range, which is all there is to give a
 * date with, and whether this office is slower or faster. Without a range,
 * the pace is the answer; without either there is no sign. */
function OfficeSign({
  form,
  view,
  office,
}: {
  form: string;
  view: CategoryView;
  office: OfficeName;
}) {
  const today = getToday();
  const pace = officePace(view);
  const phrase = `${office.phrase[0].toUpperCase()}${office.phrase.slice(1)}`;
  const base = comparisonBase(view);
  const range = view.nationalRange;
  if (range === null || range.priorityDate || range.suppressed !== null)
    return pace === null ? null : (
      <Sign
        lead={`${phrase} is`}
        foot={`${pace === "close" ? "as" : "than"} ${base}, at its speed over the last year.`}
      >
        <SignAnswer>
          {
            { longer: "Slower", shorter: "Faster", close: "About as fast" }[
              pace
            ]
          }
        </SignAnswer>
      </Sign>
    );
  return (
    <Sign
      lead={`If you file today${
        view.key === ALL_CATEGORIES && range.name !== form
          ? ` (${range.name})`
          : ""
      }, USCIS will most likely decide in`}
      foot={
        <>
          This is for the whole country.{" "}
          {pace === null ? (
            `We cannot say if ${office.phrase} is faster or slower right now.`
          ) : (
            <strong>
              {phrase} is{" "}
              {
                {
                  longer: "slower than",
                  shorter: "faster than",
                  close: "about as fast as",
                }[pace]
              }{" "}
              {base}.
            </strong>
          )}
        </>
      }
    >
      <SignAnswer>
        {formatMonthRange(
          addMonths(today, range.q[1]),
          addMonths(today, range.q[3]),
        )}
      </SignAnswer>
    </Sign>
  );
}

/** What a category's case can expect at the office, and its newest numbers */
function ViewStats({
  form,
  view,
  office,
  nationalLabel,
}: Pick<Props, "form" | "nationalLabel"> & {
  view: CategoryView;
  office: OfficeName;
}) {
  const { points } = view;
  const current = points[points.length - 1];
  const range = view.nationalRange;
  return (
    <Stack gap="lg">
      <Stack gap="sm">
        <OfficeSign form={form} view={view} office={office} />
        <RangeWarning form={form} view={view} nationalLabel={nationalLabel} />
        {range?.priorityDate === true && (
          <Text>
            The wait for these cases depends on the priority date. See{" "}
            <Anchor href={PRIORITY_DATE_CUTOFFS[range.key] ?? "/visa-bulletin"}>
              today&rsquo;s cutoff dates
            </Anchor>
            .
          </Text>
        )}
        {officePace(view) !== null && (
          <MoreDetails label="How we compare offices">
            <Text size="sm">
              {`USCIS publishes no waiting times per office. So we look at how long ${office.phrase} would need to decide all its open cases, at its speed over the last four quarters. We compare that with ${comparisonBase(
                view,
              )}. We say slower or faster only when one is more than ${CLEARING_COMPARISON_FACTOR} times the other.`}
            </Text>
          </MoreDetails>
        )}
      </Stack>
      <UscisStats
        points={points}
        backlogSuppressed={clearingSuppressed(current)}
        moved={movedDirection(points, view.moved, current.quarter)}
        rarelyApproved={view.rarelyApproved}
      />
    </Stack>
  );
}

/** How a category's backlog at the office went over the years */
function BacklogFold({
  view,
  office,
  form,
  waitsForVisas,
}: Pick<Props, "form" | "waitsForVisas"> & {
  view: CategoryView;
  office: OfficeName;
}) {
  const { points } = view;
  const breaks = chartBreaks(view, office);
  // quarters the chart leaves the time to clear the backlog out of
  const clearingGaps = points.some(
    (point) => clearingSuppressed(point) !== null,
  );
  if (points.every(({ waitMonths }) => waitMonths === null)) return null;
  return (
    <Fold title="Backlog over time">
      <Text>
        &ldquo;Time to clear backlog&rdquo; is how long the office needs to
        decide every open case at its speed now. It is not your wait: some of
        these cases{" "}
        {waitsForVisas ? "are waiting for a visa number" : "are on hold"}.
      </Text>
      <WaitChart
        points={points}
        subject={who(form, view)}
        place={`at ${office.phrase}`}
        suppressed={clearingSuppressed(points[points.length - 1])}
        processingTimeSeries={[]}
        breaks={breaks}
      />
      {(breaks.length > 0 || clearingGaps) && (
        <Text size="xs" c="dimmed">
          {breaks.length > 0 &&
            "A dashed line marks a quarter in which USCIS moved cases to or from this office. The backlog then changed for that reason, not because the office got slower or faster. "}
          {clearingGaps &&
            "Quarters in which the office decided fewer than 100 cases have no time to clear the backlog."}
        </Text>
      )}
    </Fold>
  );
}

/** The newest quarter's counts, a row per category */
function CategoriesTable({
  views,
  defaultView,
  quarter,
}: Pick<Props, "views" | "defaultView"> & { quarter: string }) {
  return (
    <Table minWidth={560} right="numbers">
      <thead>
        <tr>
          <th>Category</th>
          <th>Received</th>
          <th>Decided</th>
          <th>Pending</th>
          <th>Time to clear backlog</th>
        </tr>
      </thead>
      <tbody>
        {views.map((row) => {
          const point = row.points.find(
            (candidate) => candidate.quarter === quarter,
          );
          if (point === undefined) return null;
          const rowMoved = movedDirection(row.points, row.moved, point.quarter);
          return (
            <tr
              key={row.key}
              {...chosenRow("category", row.key, row.key === defaultView)}
            >
              <td>{row.name}</td>
              <td>
                {formatCount(point.received)}
                {row.routed.includes(point.quarter) && (
                  <Text size="xs" c="dimmed">
                    incl. filings routed here
                  </Text>
                )}
              </td>
              <td>
                {approximately(
                  formatCount(point.completions),
                  point.approximate,
                )}
              </td>
              <td>{formatCount(point.pending)}</td>
              <td>
                {row.rarelyApproved
                  ? "not shown: almost none approved"
                  : clearingSuppressed(point) !== null
                    ? "not shown: too few decisions"
                    : approximately(
                        formatMonths(point.waitMonths),
                        point.approximate,
                      )}
                {rowMoved !== null &&
                  !row.rarelyApproved &&
                  clearingSuppressed(point) === null && (
                    <Text size="xs" c="dimmed">
                      {rowMoved === "in"
                        ? "incl. cases moved or routed here"
                        : "after cases moved away"}
                    </Text>
                  )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}

function OfficePage({
  form,
  formSlug,
  formTitle,
  slug,
  name,
  stateCode,
  views,
  defaultView,
  nationalLabel,
  waitsForVisas,
  source,
}: Props) {
  // the office's newest quarter, which a category may have no numbers for
  const total = views[views.length - 1].points;
  const newest = total[total.length - 1];
  const fullName = stateCode === null ? name : `${name}, ${stateCode}`;
  const office = officeName(name);
  const { isCenter } = office;
  const title = `${form} processing times at ${
    isCenter ? `the ${fullName}` : `the ${fullName} office`
  }`;

  // The description is of the view the page opens with, which is what
  // search engines and visitors without JavaScript see.
  const opening =
    views.find(({ key }) => key === defaultView) ?? views[views.length - 1];
  const openingCurrent = opening.points[opening.points.length - 1];
  const openingWhat =
    opening.key === ALL_CATEGORIES
      ? `${form} (${formTitle})`
      : `${form} (${opening.name})`;
  // USCIS withholds small counts; with the denials withheld, say what is known
  const decided =
    openingCurrent.completions !== null
      ? `decided ${openingCurrent.approximate ? "about " : ""}${formatCount(
          openingCurrent.completions,
        )}`
      : openingCurrent.approved !== null
        ? `approved ${formatCount(openingCurrent.approved)}`
        : null;
  const openingRange = opening.nationalRange;
  const description = `${
    isCenter ? `USCIS's ${fullName}` : `The ${fullName} USCIS office`
  } ${
    decided === null
      ? `had ${formatCount(
          openingCurrent.pending,
        )} ${openingWhat} applications pending at the end of ${
          openingCurrent.label
        }.`
      : `${decided} ${openingWhat} applications in ${
          openingCurrent.label
        } and had ${formatCount(openingCurrent.pending)} pending at its end.`
  }${
    openingRange === null ||
    openingRange.priorityDate ||
    openingRange.suppressed !== null
      ? ""
      : ` USCIS does not publish processing times per office; nationally, ${
          openingRange.name === form ? form : `${form} (${openingRange.name})`
        } filers can expect a decision in ${formatRangeMonths(
          openingRange.q[1],
          openingRange.q[3],
        )} if they file today${
          openingRange.shock ? ", likely toward the later end" : ""
        }${
          opening.caveat === null
            ? ""
            : `, though the field offices' piles would now take ${formatMonths(
                opening.caveat.months,
              )} to clear at their pace`
        }.`
  }`;
  const formPath = `/uscis/${formSlug}`;
  const path = `${formPath}/${slug}`;
  const perView = { name: "category", options: views, chosen: defaultView };
  const chips = (rarelyApproved: boolean) => (
    <Stack gap="xs" className="vw-rows">
      <PolicyNews page={formPath} />
      <UscisCases
        cases={uscisCases({
          views: views.map(({ key, name: viewName }) => ({
            name: viewName,
            who: officeCategoryWho(key),
          })),
          form,
          // the categories' own national ranges: all categories together
          // borrows the form's main one, which is never a priority-date
          // category
          ranges: views.flatMap(({ key, nationalRange }) =>
            key === ALL_CATEGORIES || nationalRange === null
              ? []
              : [nationalRange],
          ),
          rarelyApproved,
        })}
      />
    </Stack>
  );

  return (
    <Stack gap="xl">
      <Head
        title={title}
        description={description}
        path={path}
        jsonLd={[
          breadcrumbs([
            { name: "USCIS", path: "/uscis" },
            { name: form, path: formPath },
            { name: fullName, path },
          ]),
        ]}
      />
      <Stack gap="lg">
        <Stack gap="xs">
          <BackLink href={`${formPath}#offices`}>All {form} offices</BackLink>
          <Title order={1}>
            {form} processing times: {fullName}
          </Title>
          <Text size="lg">
            Numbers for{" "}
            <ChosenText
              name="category"
              options={views.map(({ key, points }) => ({
                key,
                text: points[points.length - 1].label,
              }))}
              chosen={defaultView}
            />
          </Text>
        </Stack>
        {views.length > 1 && (
          <ChoiceChips
            name="category"
            label="Your category"
            options={views.map(({ key, name: viewName }) => ({
              value: key,
              label: viewName,
            }))}
            chosen={defaultView}
          />
        )}
        <Choices {...perView}>
          {(view) => (
            <ViewStats
              form={form}
              view={view}
              office={office}
              nationalLabel={nationalLabel}
            />
          )}
        </Choices>
        {/* the chips differ only where the office almost never approves a
            category's cases */}
        {views.some(({ rarelyApproved }) => rarelyApproved) ? (
          <Choices {...perView}>
            {({ rarelyApproved }) => chips(rarelyApproved)}
          </Choices>
        ) : (
          chips(false)
        )}
      </Stack>
      <ListRows>
        <ListRow
          href={formPath}
          label={<strong>{form} in the whole country</strong>}
          detail="See the wait and how it changed"
        />
      </ListRows>
      <Choices {...perView}>
        {(view) => (
          <Stack gap="sm">
            <Title order={2}>What happened to the applications</Title>
            <OutcomesChart
              points={view.points}
              subject={who(form, view)}
              place={`at ${office.phrase}`}
              source={source}
              sourceName={`${form} by Category, Case Status, and USCIS Field Office Location`}
              breaks={chartBreaks(view, office)}
              routed={view.routed}
            />
          </Stack>
        )}
      </Choices>
      <Folds>
        <Choices {...perView}>
          {(view) => (
            <BacklogFold
              view={view}
              office={office}
              form={form}
              waitsForVisas={
                view.key === ALL_CATEGORIES
                  ? waitsForVisas
                  : (view.nationalRange?.priorityDate ?? false)
              }
            />
          )}
        </Choices>
        {views.length > 1 && (
          <Fold title={`All categories, ${newest.label}`}>
            <CategoriesTable
              views={views}
              defaultView={defaultView}
              quarter={newest.quarter}
            />
          </Fold>
        )}
      </Folds>
    </Stack>
  );
}
