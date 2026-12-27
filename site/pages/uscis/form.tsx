import { sortBy } from "../../../components/sortBy";
import { Fragment } from "preact";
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
import UscisStats, { EstimateSign } from "../../../components/UscisStats";
import {
  monthlyNumbers,
  type MonthlyNumbers,
} from "../../../components/monthlyNumbers";
import DiscordUpdates, {
  FORM_ALERTS,
} from "../../../components/DiscordUpdates";
import { Fold, Folds } from "../../../components/MoreDetails";
import { PolicyNews } from "../../../components/PolicyBanner";
import { breadcrumbs } from "../../../components/structuredData";
import {
  ListItem,
  ListRow,
  ListRows,
  PlaceLabel,
  RowFigure,
} from "../../../components/ListRow";
import { FORM_SEARCH_TERMS } from "../../../api/searchTerms";
import { addMonths, formatMonthRange } from "../../../components/dates";
import {
  ChoiceChips,
  Choices,
  ChoiceSelect,
  chosenRow,
} from "../../../components/Choice";
import { getToday, Head } from "../../context";
import { OutcomesChart, WaitChart } from "../../islands";
import type { Page } from "../../render";
import { SearchBox } from "../../../components/SearchBox";
import {
  Alert,
  Anchor,
  BackLink,
  Stack,
  Table,
  Text,
  Title,
} from "../../../components/ui";
import UscisMonths from "../../../components/UscisMonths";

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

/** Why there is no estimate for a category */
function NoEstimate({ range }: { range: CategoryRange }) {
  return (
    <Alert role="note" title="We cannot estimate this one">
      {range.priorityDate ? (
        <>
          The wait depends on your priority date. See{" "}
          <Anchor href={PRIORITY_DATE_CUTOFFS[range.key] ?? "/visa-bulletin"}>
            today&rsquo;s cutoff dates
          </Anchor>
          .
        </>
      ) : range.suppressed === "nearly stopped" ? (
        `USCIS has nearly stopped deciding these cases. It decided ${Math.round(
          (1 - (range.shockRatio ?? 0)) * 100,
        )}% fewer than usual.`
      ) : (
        "USCIS decided too few of these cases last quarter."
      )}
    </Alert>
  );
}

/** The most likely range of every category, for all of them together: a
 * category with an estimate, or why it has none */
function CategoryRanges({ ranges }: Pick<Props, "ranges">) {
  const today = getToday();
  return (
    <Stack gap="xs">
      <Text>If you file today, USCIS will most likely decide in:</Text>
      <ListRows>
        {ranges.map((range) => (
          <ListItem
            key={range.key}
            label={range.name}
            figure={
              range.priorityDate ? (
                <RowFigure value="Priority date" />
              ) : range.suppressed !== null ? (
                <RowFigure value="No estimate" />
              ) : (
                <RowFigure
                  value={formatMonthRange(
                    addMonths(today, range.q[1]),
                    addMonths(today, range.q[3]),
                  )}
                />
              )
            }
          />
        ))}
      </ListRows>
    </Stack>
  );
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
  const own = only
    ? (headline ?? ranges[0])
    : ranges.find(({ key }) => key === view.key);
  const { points, period } = newestPoints(view, monthly);
  const newestMonth = wholeFormMonths(view, monthly)?.points.at(-1);
  return (
    <Stack gap="lg">
      {own !== undefined ? (
        own.priorityDate || own.suppressed !== null ? (
          <NoEstimate range={own} />
        ) : (
          <EstimateSign
            range={own}
            label={view.points[view.points.length - 1].label}
          />
        )
      ) : (
        ranges.length > 0 && <CategoryRanges ranges={ranges} />
      )}
      <Stack gap="xs">
        <UscisStats
          points={points}
          backlogSuppressed={clearingSuppressed(points[points.length - 1])}
          period={period}
        />
        {newestMonth !== undefined && (
          <Text size="sm" c="dimmed">
            <Anchor href={`#${monthsId(view)}`}>
              Numbers for {newestMonth.label}
            </Anchor>{" "}
            are out for all categories together.
          </Text>
        )}
      </Stack>
    </Stack>
  );
}

/** A category's months, and its backlog over the years */
function ViewFolds({
  view,
  subject,
  form,
  ranges,
  republished,
  monthly,
}: Pick<Props, "form" | "ranges" | "republished" | "monthly"> & {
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
  const hasMedian = view.processingTimeSeries.length > 0;
  const hasClearing = points.some(({ waitMonths }) => waitMonths !== null);
  return (
    <>
      {months !== null && (
        <Fold title="Month by month">
          <UscisMonths
            id={monthsId(view)}
            monthly={months}
            wholeForm={formMonths === null ? null : form}
          />
        </Fold>
      )}
      {(hasClearing || hasMedian) && (
        <Fold
          title={
            hasMedian
              ? "USCIS median and backlog over time"
              : "Backlog over time"
          }
        >
          <Text>
            &ldquo;Time to clear backlog&rdquo; is how long USCIS needs to
            decide every open case at its speed now. It is not your wait: some
            of these cases{" "}
            {ranges.some(
              ({ key, priorityDate }) =>
                priorityDate && (isTotal || key === view.key),
            )
              ? "are waiting for a visa number"
              : "are on hold"}
            .
          </Text>
          <WaitChart
            points={points}
            subject={subject}
            suppressed={clearingSuppressed(points[points.length - 1])}
            processingTimeSeries={view.processingTimeSeries}
            breaks={view.breaks}
          />
          <Text size="xs" c="dimmed">
            {clearingGaps &&
              "Quarters in which USCIS decided fewer than 100 cases have no time to clear the backlog. "}
            {!hasMedian
              ? `USCIS does not publish a median processing time for ${
                  isTotal ? "this form" : "this category"
                }.`
              : view.lastMedian !== null &&
                `USCIS has not published a median for ${
                  isTotal ? "this form" : "this category"
                } since ${view.lastMedian}.`}
            {hasMedian &&
              republished
                .filter(({ quarter }) =>
                  points.some((point) => point.quarter === quarter),
                )
                .map(
                  ({ label }) =>
                    ` For ${label}, USCIS published the quarter before’s medians again, so the chart leaves them out.`,
                )
                .join("")}
          </Text>
        </Fold>
      )}
    </>
  );
}

/** The table of a quarter's counts, a row per category */
function VariantsTable({ variants, views }: Pick<Props, "variants" | "views">) {
  return (
    <Table minWidth={640} right="numbers">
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
              {/* its short name where it has one: USCIS's title repeats the
                  form's */}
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
  );
}

/** Above this many categories, a list that opens takes less room than chips */
const MAX_CHIPS = 3;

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
  const aka = FORM_SEARCH_TERMS[form]?.aka ?? null;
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
      <Stack gap="lg">
        <Stack gap="xs">
          <BackLink href="/uscis">All forms</BackLink>
          <Title order={1}>{form} processing times</Title>
          {/* overflowWrap: a title such as the I-899's
              "Determination/Reasonable" is one word wider than a phone */}
          <Text size="lg" style={{ overflowWrap: "anywhere" }}>
            {aka ?? title}
          </Text>
        </Stack>
        {views.length > MAX_CHIPS ? (
          <ChoiceSelect
            name="category"
            label="Your category"
            options={views.map(({ key, name }) => ({
              value: key,
              label: name,
            }))}
          />
        ) : (
          views.length > 1 && (
            <ChoiceChips
              name="category"
              label="Your category"
              options={views.map(({ key, name }) => ({
                value: key,
                label: name,
              }))}
            />
          )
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
        <Stack gap="xs" className="vw-rows">
          <PolicyNews page={path} />
          <UscisCases cases={cases} />
        </Stack>
      </Stack>
      <Stack gap="sm">
        <ListRows>
          {[
            related?.timeline !== undefined && (
              <ListRow
                key="timeline"
                href={related.timeline.href}
                label={<strong>Already filed?</strong>}
                detail={`See your own dates in the ${related.timeline.text}`}
              />
            ),
            offices.length > 0 && (
              // the list is at the end of the page, and an office's own
              // numbers are what many people come for
              <ListRow
                key="offices"
                href={`#${OFFICES_ID}`}
                label={<strong>Find your field office</strong>}
                detail="See if it is faster or slower"
              />
            ),
          ].filter((row) => row !== false)}
        </ListRows>
        {related?.next !== undefined && (
          <Text>
            {related.next.map((part, index) =>
              typeof part === "string" ? (
                <Fragment key={index}>{part}</Fragment>
              ) : (
                <Anchor href={part.href} key={index}>
                  {part.text}
                </Anchor>
              ),
            )}
          </Text>
        )}
        {FORM_ALERTS[form] !== undefined && (
          <DiscordUpdates when={FORM_ALERTS[form]} />
        )}
      </Stack>
      <Choices name="category" options={views}>
        {(view) => (
          <Stack gap="sm">
            <Title order={2}>What happened to the applications</Title>
            <OutcomesChart
              points={view.points}
              subject={who(form, view, views)}
              source={source}
              sourceName="All USCIS Application and Petition Form Types"
              breaks={view.breaks}
            />
          </Stack>
        )}
      </Choices>
      <Folds>
        <Choices name="category" options={views}>
          {(view) => (
            <ViewFolds
              view={view}
              subject={who(form, view, views)}
              form={form}
              ranges={ranges}
              republished={republished}
              monthly={monthly}
            />
          )}
        </Choices>
        {variants.length > 1 && (
          <Fold title={`All categories, ${newest.label}`}>
            <VariantsTable variants={variants} views={views} />
          </Fold>
        )}
      </Folds>
      {offices.length > 0 && (
        <Stack gap="sm">
          <Title order={2} id={OFFICES_ID} style={{ scrollMarginTop: "1rem" }}>
            Field offices
          </Title>
          <SearchBox
            label="Find your office"
            placeholder="e.g. San Francisco or CA"
            noun={["office", "offices"]}
            hint="Try the city or the state, such as Houston, Texas or TX."
          />
          <Text size="sm" c="dimmed">
            Not sure which one is yours? Use{" "}
            <Anchor
              href="https://www.uscis.gov/about-us/find-a-uscis-office/field-offices"
              target="_blank"
              rel="noopener"
            >
              USCIS&rsquo;s office finder
            </Anchor>
            .
          </Text>
          <Text size="sm" c="dimmed">
            {`${
              officeCategory === null ? "Cases" : `${officeCategory} cases`
            } decided in ${officeLabel ?? "the newest quarter"}:`}
          </Text>
          <ListRows limit={`Show all ${offices.length} offices`}>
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
                  figure={
                    // with the denials unpublished, the approvals are all
                    // there is to show
                    (completions !== null || approved !== null) && (
                      <RowFigure
                        value={
                          completions !== null
                            ? approximately(
                                formatCount(completions),
                                approximate,
                              )
                            : `${formatCount(approved)} approved`
                        }
                        note={category ?? undefined}
                      />
                    )
                  }
                  label={<PlaceLabel name={name} region={stateCode} />}
                />
              ),
            )}
          </ListRows>
        </Stack>
      )}
    </Stack>
  );
}
