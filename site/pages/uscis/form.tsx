import { sortBy } from "../../../components/sortBy";
import { ChevronLeftIcon } from "../../../components/icons";
import React from "react";
import {
  getActiveForms,
  getActiveOffices,
  getData,
  getMonthlyData,
  type Form,
  type UscisData,
  type Variant,
} from "../../../api/uscis";
import {
  categoryRanges,
  type CategoryRange,
  clearingSuppressed,
  formatMedian,
  formatRangeMonths,
  headlineRange,
  PREMIUM_PROCESSING,
  PRIORITY_DATE_CUTOFFS,
  withoutMisleadingClearing,
} from "../../../components/estimate";
import { RELATED_FORMS } from "../../../components/relatedForms";
import {
  ALL_CATEGORIES,
  approximately,
  cleanData,
  formatCount,
  formViews,
  type FormView,
  LEADING_OFFICE_CATEGORY,
  officeCategoryName,
  officeCategoryPoints,
  officeCategoryWho,
  officePointOptions,
  openingOfficeCategory,
  quarterLabel,
  type Span,
  toPoints,
} from "../../../components/uscis";
import UscisCases, { uscisCases } from "../../../components/UscisCases";
import UscisStats, { RangeText } from "../../../components/UscisStats";
import {
  monthlyNumbers,
  type MonthlyNumbers,
} from "../../../components/monthlyNumbers";
import DiscordUpdates, {
  FORM_ALERTS,
} from "../../../components/DiscordUpdates";
import MoreDetails from "../../../components/MoreDetails";
import { PolicyNews } from "../../../components/PolicyBanner";
import { breadcrumbs } from "../../../components/structuredData";
import { ListRow, ListRows } from "../../../components/ListRow";
import { ChoiceChips, Choices, ChosenText, chosenRow } from "../../Choice";
import { Head } from "../../context";
import { OutcomesChart, WaitChart } from "../../islands";
import type { Page } from "../../render";
import { SearchBox } from "../../SearchBox";
import {
  Anchor,
  Badge,
  Button,
  Group,
  Highlight,
  Stack,
  Table,
  Text,
  Title,
} from "../../ui";
import UscisMonths from "../../UscisMonths";

interface OfficeSummary {
  slug: string;
  name: string;
  stateCode: string | null;
  /** "California" */
  state: string | null;
  /** The category the rest are for, when it is not the form's leading one
   * (Props.officeCategory): the office's main category, at an office that
   * handles few of the leading one (openingOfficeCategory) */
  category: string | null;
  pending: number | null;
  /** Decisions in the office's newest quarter */
  completions: number | null;
  /** Whether `completions` counts a number USCIS withheld as too small */
  approximate: boolean;
  /** Approvals in it, for when USCIS did not publish the denials */
  approved: number | null;
}

/** The anchor of the list of offices */
const OFFICES_ID = "offices";

/** Other names the office search finds an office by, besides its own, its
 * state and their first letters ("sf", "slc") */
const OFFICE_ALIASES: Record<string, string[]> = {
  Agana: ["Hagåtña"],
  Brooklyn: ["New York City"],
  "Charlotte Amalie": ["St. Thomas", "Saint Thomas"],
  Christiansted: ["St. Croix", "Saint Croix"],
  "Dover AFB": ["Dover Air Force Base"],
  "Fort Myers": ["Ft. Myers"],
  "Fort Smith": ["Ft. Smith"],
  "Los Angeles County": ["LA County"],
  "Mount Laurel": ["Mt. Laurel"],
  "New Orleans": ["NOLA"],
  "New York": ["New York City", "Manhattan"],
  "Oklahoma City": ["OKC"],
  Philadelphia: ["Philly"],
  Queens: ["New York City"],
  "St. Albans": ["Saint Albans"],
  "St. Louis": ["Saint Louis"],
  "St. Paul": ["Saint Paul"],
};

interface Props {
  form: string;
  slug: string;
  title: string;
  /** One per category of the form, the one the page is about first, then
   * all categories together; just the latter for a form with one category */
  views: FormView[];
  variants: Variant[];
  /** What to expect if filing today, per category with a USCIS median */
  ranges: CategoryRange[];
  /** The range the page leads with (headlineRange) */
  headline: CategoryRange | null;
  source: string;
  offices: OfficeSummary[];
  /** The quarter of the offices' numbers, "Apr–Jun 2026" */
  officeLabel: string | null;
  /** The category the office numbers are for unless an office says
   * otherwise, "Immediate Relative"; null for all categories together */
  officeCategory: string | null;
  /** The quarters whose medians repeat the quarter before's, which the
   * charts leave out (republishedMedianQuarters) */
  republished: { quarter: string; label: string }[];
  /** USCIS's monthly numbers, by view (FormView.key), for the views the
   * monthly report has a row for: newer than the quarters, so the cards show
   * them instead */
  monthly: Record<string, MonthlyNumbers>;
}

/** What to know about a form's approval rate, where USCIS's counts are not
 * what the words suggest: the note of the "Approval rate" chip. */
const APPROVAL_NOTES: Record<string, string> = {
  "I-589":
    "The approval rate is the share of USCIS’s own decisions that granted asylum, not the share of applicants who get asylum in the end. When an asylum office does not grant asylum to someone without legal status, it usually sends the case to an immigration court, and USCIS does not say if it counts these as denials.",
};

export async function pages(): Promise<Page[]> {
  const raw = await getData();
  const data = cleanData(raw);
  return getActiveForms(data).map((form) => ({
    path: `/uscis/${form.slug}`,
    render: async () => (
      <FormPage
        {...await getProps(form, data, raw.republishedMedianQuarters)}
      />
    ),
  }));
}

async function getProps(
  form: Form,
  data: UscisData,
  republishedQuarters: string[],
): Promise<Props> {
  const republished = republishedQuarters.flatMap((quarter) => {
    const period = data.periods.find((p) => p.quarter === quarter);
    return period === undefined
      ? []
      : [{ quarter, label: quarterLabel(period) }];
  });
  const views = formViews(data.periods, form).map((view) => ({
    ...view,
    points: withoutMisleadingClearing(view.points),
  }));
  const total = views[views.length - 1].points;
  const latest = total[total.length - 1];
  const variants = form.quarters[latest.quarter].variants;
  const ranges = categoryRanges(form);
  const monthlyData = await getMonthlyData();
  const monthly = Object.fromEntries(
    views.flatMap((view) => {
      const numbers = monthlyNumbers(monthlyData, form.form, view.key);
      return numbers === null
        ? []
        : [
            [
              view.key,
              {
                ...numbers,
                points: withoutMisleadingClearing(numbers.points),
              },
            ],
          ];
    }),
  );
  // the office list shows the category each office's page opens with
  const officeCategory = (form.officeCategories ?? []).find(
    ({ key }) => key === LEADING_OFFICE_CATEGORY[form.form],
  );
  const offices = getActiveOffices(form).map((office) => {
    const officeTotal = toPoints(
      data.periods,
      office.quarters,
      officePointOptions(form.form),
    );
    const categories = officeCategoryPoints(
      data.periods,
      form,
      office.quarters,
    );
    const key = openingOfficeCategory(
      form.form,
      officeTotal,
      categories.map(({ category, points }) => ({
        key: category.key,
        points,
      })),
    );
    const opening = categories.find(({ category }) => category.key === key);
    const officePoints = opening?.points ?? officeTotal;
    const current = officePoints[officePoints.length - 1];
    return {
      slug: office.slug,
      name: office.name,
      stateCode: office.stateCode,
      state: office.state,
      category:
        officeCategory === undefined || key === officeCategory.key
          ? null
          : opening === undefined
            ? "all categories"
            : officeCategoryName(opening.category),
      pending: current?.pending ?? null,
      completions: current?.completions ?? null,
      approximate: current?.approximate ?? false,
      approved: current?.approved ?? null,
      label: current?.label ?? null,
    };
  });
  return {
    form: form.form,
    slug: form.slug,
    title: form.title,
    views,
    variants,
    ranges,
    headline: headlineRange(ranges, form.form),
    source: form.sources[latest.quarter],
    offices: offices.map(({ label: _label, ...office }) => office),
    officeLabel: offices.find(({ label }) => label !== null)?.label ?? null,
    officeCategory:
      officeCategory === undefined ? null : officeCategoryName(officeCategory),
    republished,
    monthly,
  };
}

/** "I-130 (Immediate Relative)", or "I-130 (all categories)" when the form
 * has several, or just "I-130" */
function who(form: string, view: FormView, views: FormView[]): string {
  if (views.length === 1) return form;
  return view.key === ALL_CATEGORIES
    ? `${form} (all categories)`
    : `${form} (${view.name})`;
}

/** The meta description of a form with no range: what USCIS's newest
 * quarter says of its pile and its decisions, leaving out a count USCIS did
 * not publish (the I-870's, I-899's, I-956G's and I-956H's pending) rather
 * than calling it "n/a". */
function describeCounts(
  what: string,
  {
    label,
    pending,
    completions,
    approximate,
  }: {
    label: string;
    pending: number | null;
    completions: number | null;
    approximate: boolean;
  },
): string {
  const decided =
    completions === null
      ? null
      : `${approximate ? "about " : ""}${formatCount(completions)}`;
  if (pending !== null)
    return `USCIS had ${formatCount(
      pending,
    )} ${what} applications pending at the end of ${label}${
      decided === null ? "." : ` and decided ${decided} that quarter.`
    }`;
  // USCIS's "-" in its decisions columns, which its report says represents
  // zero: the I-956G's and I-956H's in every quarter
  if (completions === 0)
    return `For ${label}, USCIS gives no decisions on ${what} applications, and no count of those pending.`;
  if (decided !== null)
    return `USCIS decided ${decided} ${what} applications in ${label}; it did not publish how many were pending.`;
  return `USCIS published neither how many ${what} applications it decided in ${label} nor how many were pending.`;
}

/** The numbers the boxes show for a view: its months, where USCIS publishes
 * them, since they are newer, else its quarters */
function newestPoints(
  view: FormView,
  monthly: Props["monthly"],
): { points: FormView["points"]; period: Span } {
  const recent = monthly[view.key];
  return recent === undefined
    ? { points: view.points, period: "quarter" }
    : { points: recent.points, period: "month" };
}

/** The months of the whole form, for a category USCIS's months do not split
 * out (the N-400's civilians): the boxes keep its quarters, and these are
 * shown besides */
function wholeFormMonths(
  view: FormView,
  monthly: Props["monthly"],
): MonthlyNumbers | null {
  return view.key === ALL_CATEGORIES || view.key in monthly
    ? null
    : (monthly[ALL_CATEGORIES] ?? null);
}

/** The anchor of a view's table of months */
function monthsId(view: FormView): string {
  return `months-${view.key}`;
}

/** What to expect from the form's category, and its newest numbers */
function ViewStats({
  view,
  only,
  ranges,
  headline,
  monthly,
}: Pick<Props, "ranges" | "headline" | "monthly"> & {
  view: FormView;
  /** Whether the form has no other */
  only: boolean;
}) {
  // the view's own range, when it has one: the headline for a form with one
  // category, none for all categories together
  const range = only
    ? headline
    : (ranges.find(
        ({ key, priorityDate, suppressed }) =>
          key === view.key && !priorityDate && suppressed === null,
      ) ?? null);
  const { points, period } = newestPoints(view, monthly);
  const newestMonth = wholeFormMonths(view, monthly)?.points.at(-1);
  return (
    <Stack gap="sm">
      <UscisStats
        points={points}
        headline={range}
        backlogSuppressed={clearingSuppressed(points[points.length - 1])}
        period={period}
        medianLabel={view.points[view.points.length - 1].label}
      />
      {newestMonth !== undefined && (
        <Text size="sm" c="dimmed">
          All categories together have newer numbers, to {newestMonth.label}:{" "}
          <Anchor href={`#${monthsId(view)}`}>see them month by month</Anchor>.
        </Text>
      )}
    </Stack>
  );
}

/** How a category's applications and its backlog went over the years */
function ViewCharts({
  view,
  subject,
  form,
  source,
  ranges,
  republished,
  monthly,
}: Pick<Props, "form" | "source" | "ranges" | "republished" | "monthly"> & {
  view: FormView;
  /** The form and the category (who) */ subject: string;
}) {
  const { points } = view;
  const isTotal = view.key === ALL_CATEGORIES;
  const formMonths = wholeFormMonths(view, monthly);
  const months = formMonths ?? monthly[view.key] ?? null;
  // quarters the chart leaves the time to clear the backlog out of
  const clearingGaps = points.some(
    (point) => clearingSuppressed(point) !== null,
  );
  const hasClearing = points.some(({ waitMonths }) => waitMonths !== null);
  return (
    <Stack gap="xl">
      <Stack gap="sm">
        <Title order={2}>What happened to the applications</Title>
        <OutcomesChart
          points={points}
          subject={subject}
          source={source}
          sourceName="All USCIS Application and Petition Form Types"
          breaks={view.breaks}
        />
        {months !== null && (
          <UscisMonths
            id={monthsId(view)}
            monthly={months}
            wholeForm={formMonths === null ? null : form}
          />
        )}
      </Stack>
      {(hasClearing || view.processingTimeSeries.length > 0) && (
        <Stack gap="sm">
          <Title order={2}>
            {view.processingTimeSeries.length > 0
              ? "USCIS median and backlog over time"
              : "Backlog over time"}
          </Title>
          <Text>
            Time to clear backlog is how long USCIS would need to decide every
            pending case if it kept deciding them at the same speed. It is not
            your wait: the pile includes cases on hold and{" "}
            {ranges.some(
              ({ key, priorityDate }) =>
                priorityDate && (isTotal || key === view.key),
            )
              ? "cases waiting for a visa number"
              : "cases USCIS cannot decide yet"}
            .
          </Text>
          <MoreDetails label="How to read the chart">
            <Text size="sm">
              {clearingGaps &&
                "The chart shows no time to clear the backlog for quarters in which USCIS decided fewer than 100, too few to divide by. "}
              {view.processingTimeSeries.length === 0
                ? `USCIS does not publish a median processing time for ${
                    isTotal ? "this form" : "this category"
                  }.`
                : view.lastMedian !== null &&
                  `USCIS has not published a median for ${
                    isTotal ? "this form" : "this category"
                  } since ${view.lastMedian}.`}
              {view.processingTimeSeries.length > 0 &&
                republished
                  .filter(({ quarter }) =>
                    points.some((point) => point.quarter === quarter),
                  )
                  .map(
                    ({ label }) =>
                      ` For ${label}, USCIS published the quarter before's medians again, so the chart has none for ${label}.`,
                  )
                  .join("")}
            </Text>
          </MoreDetails>
          <WaitChart
            points={points}
            subject={subject}
            suppressed={clearingSuppressed(points[points.length - 1])}
            processingTimeSeries={view.processingTimeSeries}
            breaks={view.breaks}
          />
        </Stack>
      )}
    </Stack>
  );
}

function FormPage({
  form,
  slug,
  title,
  views,
  variants,
  ranges,
  headline,
  source,
  offices,
  officeLabel,
  officeCategory,
  republished,
  monthly,
}: Props) {
  // the newest quarter of the form, which a category may have no numbers for
  const totalPoints = views[views.length - 1].points;
  const newest = totalPoints[totalPoints.length - 1];
  const opening = views[0].points[views[0].points.length - 1];
  const related = RELATED_FORMS[form];

  // "an I-130", "an N-400", "a G-325A"
  const article = /^[AEFHILMNORSX]/.test(form) ? "an" : "a";
  const headlineWhat =
    headline === null || headline.name === form
      ? form
      : `${form} (${headline.name})`;
  const pageTitle =
    headline === null
      ? `${form} processing times (${newest.label} data)`
      : `${form} processing time: ${formatRangeMonths(
          headline.q[1],
          headline.q[3],
        )}${headline.name === form ? "" : ` for ${headline.name}`} (${
          newest.label
        } data)`;
  // "I-130 (Immediate Relative)", or "I-589 (Application for Asylum ...)"
  const openingWhat =
    views.length > 1 ? who(form, views[0], views) : `${form} (${title})`;
  const description =
    headline === null
      ? describeCounts(openingWhat, opening)
      : `If you file ${article} ${headlineWhat} today, USCIS will most likely decide it in ${formatRangeMonths(
          headline.q[1],
          headline.q[3],
        )}; it could take ${formatRangeMonths(
          headline.q[0],
          headline.q[4],
        )}. Based on USCIS's ${headline.median.toFixed(1)}-month median for ${
          newest.label
        }${
          headline.premium ? ", premium and regular processing together" : ""
        }.`;
  const premium = PREMIUM_PROCESSING[form];
  const path = `/uscis/${slug}`;
  // the offices by the number each row shows: its decisions (or approvals)
  const sortedOffices = sortBy(
    offices,
    ({ completions, approved }) => -(completions ?? approved ?? 0),
    ({ name }) => name,
  );
  const cases = uscisCases({
    views: views.map(({ key, name }) => ({
      name,
      who: officeCategoryWho(key),
    })),
    form,
    ranges,
    premium,
    approvalNote: APPROVAL_NOTES[form],
  });

  return (
    <Stack gap="xl">
      <Head
        title={pageTitle}
        description={description}
        path={path}
        jsonLd={[
          breadcrumbs([
            { name: "USCIS", path: "/uscis" },
            { name: form, path },
          ]),
        ]}
      />
      <Button
        variant="outline"
        href="/uscis"
        size="xs"
        leftSection={<ChevronLeftIcon />}
        style={{ alignSelf: "flex-start" }}
      >
        Change form
      </Button>
      <Stack gap="sm">
        <Stack gap="xs">
          <Title order={1}>{form} processing times</Title>
          {/* overflowWrap: a title such as the I-899's
              "Determination/Reasonable" is one word wider than a phone */}
          <Text size="lg" style={{ overflowWrap: "anywhere" }}>
            {title}. Newest:{" "}
            {/* the newest numbers there are for the category */}
            <ChosenText
              name="category"
              options={views.map((view) => {
                const { points } = newestPoints(view, monthly);
                return { key: view.key, text: points[points.length - 1].label };
              })}
            />
            .
          </Text>
        </Stack>
        {views.length > 1 && (
          <ChoiceChips
            name="category"
            label="Category"
            options={views.map(({ key, name }) => ({
              value: key,
              label: name,
            }))}
          />
        )}
        <Choices name="category" options={views}>
          {(view) => (
            <ViewStats
              view={view}
              only={views.length === 1}
              ranges={ranges}
              headline={headline}
              monthly={monthly}
            />
          )}
        </Choices>
        {FORM_ALERTS[form] !== undefined && (
          <DiscordUpdates when={FORM_ALERTS[form]} />
        )}
        <Stack gap="xs" className="vw-rows">
          <PolicyNews page={path} />
          <UscisCases cases={cases} />
        </Stack>
        {offices.length > 0 && (
          // the list is at the end of a long page, and an office's own
          // numbers are what many people come for
          <Text>
            <Anchor href={`#${OFFICES_ID}`}>Find your field office</Anchor> to
            see its own numbers.
          </Text>
        )}
        {related !== undefined && (
          <Text>
            {related.next !== undefined && (
              <>
                {related.next.map((part, index) =>
                  typeof part === "string" ? (
                    <React.Fragment key={index}>{part}</React.Fragment>
                  ) : (
                    <Anchor href={part.href} key={index}>
                      {part.text}
                    </Anchor>
                  ),
                )}
                {related.timeline !== undefined && " "}
              </>
            )}
            {related.timeline !== undefined && (
              <>
                The{" "}
                <Anchor href={related.timeline.href}>
                  {related.timeline.text}
                </Anchor>{" "}
                puts the whole wait as dates.
              </>
            )}
          </Text>
        )}
      </Stack>
      {/* for a form with one category, the stamp has said it all */}
      {(ranges.length > 1 || (ranges.length === 1 && headline === null)) && (
        <Stack gap="sm">
          <Title order={2}>If you file today</Title>
          <Table minWidth={300} striped right="last" spacing={6} pinned={false}>
            <thead>
              <tr>
                <th>Category</th>
                <th>Most likely (50%)</th>
                <th>Could be (80%)</th>
                <th>USCIS median</th>
              </tr>
            </thead>
            <tbody>
              {ranges.map((range) => (
                <tr key={range.key}>
                  <td>{range.name}</td>
                  {range.priorityDate ? (
                    <td colSpan={2}>
                      Depends on your priority date: see{" "}
                      <Anchor
                        href={
                          PRIORITY_DATE_CUTOFFS[range.key] ?? "/visa-bulletin"
                        }
                      >
                        today&rsquo;s cutoff dates
                      </Anchor>
                      .
                    </td>
                  ) : range.suppressed === "too few decisions" ? (
                    <td colSpan={2}>
                      No range: too few decisions last quarter
                    </td>
                  ) : range.suppressed === "nearly stopped" ? (
                    <td colSpan={2}>
                      No range: USCIS has nearly stopped deciding these (
                      {Math.round((1 - (range.shockRatio ?? 0)) * 100)}% fewer
                      than usual)
                    </td>
                  ) : (
                    <>
                      <td>
                        <RangeText low={range.q[1]} high={range.q[3]} />
                        {range.premium && (
                          <Text size="sm" c="dimmed">
                            premium and regular together
                          </Text>
                        )}
                      </td>
                      <td>
                        <RangeText low={range.q[0]} high={range.q[4]} />
                      </td>
                    </>
                  )}
                  <td>{formatMedian(range.median)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Stack>
      )}
      <Choices name="category" options={views}>
        {(view) => (
          <ViewCharts
            view={view}
            subject={who(form, view, views)}
            form={form}
            source={source}
            ranges={ranges}
            republished={republished}
            monthly={monthly}
          />
        )}
      </Choices>
      {variants.length > 1 && (
        <Stack gap="sm">
          <Title order={2}>By category, {newest.label}</Title>
          <Table minWidth={640} striped right="numbers">
            <thead>
              <tr>
                <th>Category</th>
                <th>Received</th>
                <th>Approved</th>
                <th>Denied</th>
                <th>Pending</th>
                <th>USCIS median</th>
              </tr>
            </thead>
            <tbody>
              {variants.map((variant) => (
                <tr
                  key={variant.key}
                  {...chosenRow(
                    "category",
                    variant.key,
                    variant.key === views[0].key,
                  )}
                >
                  <td>
                    {/* its short name where it has one: USCIS's title
                          repeats the form's */}
                    {views.find(({ key }) => key === variant.key)?.name ??
                      variant.title}
                  </td>
                  <td>{formatCount(variant.received)}</td>
                  <td>{formatCount(variant.approved)}</td>
                  <td>{formatCount(variant.denied)}</td>
                  <td>{formatCount(variant.pending)}</td>
                  <td>
                    {variant.processingTime === null
                      ? "n/a"
                      : formatMedian(variant.processingTime)}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Stack>
      )}
      {offices.length > 0 && (
        <Stack gap="sm">
          {/* below the fixed header when the link above jumps here */}
          <Title order={2} id={OFFICES_ID} style={{ scrollMarginTop: "5rem" }}>
            By field office
          </Title>
          <Text>
            Not sure which office has your case?{" "}
            <Anchor
              href="https://www.uscis.gov/about-us/find-a-uscis-office/field-offices"
              target="_blank"
              rel="noopener"
            >
              Look it up on USCIS&rsquo;s office locator
            </Anchor>
            .
          </Text>
          <SearchBox
            label="Find your field office"
            placeholder="e.g. San Francisco or CA"
            noun={["office", "offices"]}
            hint="Try the city or the state, such as Houston, Texas or TX."
          />
          <Text size="xs" c="dimmed">
            {`Each office’s ${
              officeCategory === null ? form : `${form} (${officeCategory})`
            } decisions in ${officeLabel ?? "the newest quarter"}, most first.${
              offices.some(({ category }) => category !== null)
                ? " An office whose count is of another category names it."
                : ""
            }`}
          </Text>
          <ListRows twoColumns>
            {sortedOffices.map(
              ({
                slug: officeSlug,
                name,
                stateCode,
                state,
                category,
                completions,
                approximate,
                approved,
              }) => (
                <ListRow
                  key={officeSlug}
                  href={`${path}/${officeSlug}`}
                  place={{
                    names: [name, ...(OFFICE_ALIASES[name] ?? [])],
                    regions: [stateCode, state].filter(
                      (region) => region !== null,
                    ),
                  }}
                  rightSection={
                    // with the denials unpublished, the approvals are all
                    // there is to show
                    (completions !== null || approved !== null) && (
                      <Badge
                        size="lg"
                        radius="sm"
                        variant="outline"
                        color="gray"
                        tt="none"
                        fw={500}
                      >
                        {`${
                          completions !== null
                            ? `${approximately(
                                formatCount(completions),
                                approximate,
                              )} decided`
                            : `${formatCount(approved)} approved`
                        }${category === null ? "" : ` · ${category}`}`}
                      </Badge>
                    )
                  }
                  label={
                    <Group gap="xs">
                      <Highlight>{name}</Highlight>
                      {stateCode !== null && (
                        <Badge
                          size="lg"
                          radius="sm"
                          color="ink"
                          variant="light"
                        >
                          <Highlight>{stateCode}</Highlight>
                        </Badge>
                      )}
                    </Group>
                  }
                />
              ),
            )}
          </ListRows>
        </Stack>
      )}
    </Stack>
  );
}
