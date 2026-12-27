import { type Cutoff, getData } from "../../../api/visaBulletin";
import { ListRow, ListRows, RowFigure } from "../../../components/ListRow";
import DiscordUpdates from "../../../components/DiscordUpdates";
import MoreDetails from "../../../components/MoreDetails";
import { VISA_BULLETIN_URL } from "../../../components/links";
import { PolicyNews } from "../../../components/PolicyBanner";
import { Sign } from "../../../components/Sign";
import { Stat, Stats } from "../../../components/Stats";
import VisaBulletinCases from "../../../components/VisaBulletinCases";
import { breadcrumbs } from "../../../components/structuredData";
import {
  addMonthsToMonth,
  type Area,
  bornInText,
  type Category,
  CATEGORIES,
  chartAreas,
  type ChartKey,
  cutoffChange,
  formatBulletinMonth,
  formatCutoff,
  formatMonths,
  getMovement,
  getSeries,
  isDate,
  monthsBetweenDates,
  monthStart,
  type Movement,
  newestMonth,
  pagePath,
  PRIORITY_DATE_DEFINITION,
  type Series,
} from "../../../components/visaBulletin";
import { daysBetween, signedChange } from "../../../components/dates";
import TemporaryNotice from "../../../components/TemporaryNotice";
import { Head, useToday } from "../../context";
import { VisaBulletinChart } from "../../islands";
import type { Page } from "../../render";
import { Anchor, BackLink, Stack, Text, Title } from "../../../components/ui";

// The page leads with the newest bulletin's two cutoffs as figures, each
// with how it moved since the bulletin before, then one sentence on what
// they mean. The news and the special cases come after the numbers as
// chips, and how the line has moved after those.

interface OtherLink {
  name: string;
  href: string;
  cutoff: string;
}

interface Props {
  category: Category;
  area: Area;
  /** For people "born in India" (bornInText) */
  bornIn: string;
  /** The newest bulletin's month, "2026-10" */
  month: string;
  bulletinUrl: string;
  series: Record<ChartKey, Series>;
  /** The same category in the bulletin's other areas */
  otherAreas: OtherLink[];
  /** The area's other categories of the same kind (family or employment) */
  otherCategories: OtherLink[];
}

export async function pages(): Promise<Page[]> {
  const data = await getData();
  const chart = data.bulletins[newestMonth(data)].finalAction;
  return CATEGORIES.filter(({ key }) => key in chart).flatMap((category) =>
    chartAreas({ [category.key]: chart[category.key] }).map((area) => ({
      path: pagePath(category, area),
      render: async () => <AreaPage {...await getProps(category, area)} />,
    })),
  );
}

async function getProps(category: Category, area: Area): Promise<Props> {
  const data = await getData();
  const month = newestMonth(data);
  const bulletin = data.bulletins[month];
  const chart = bulletin.finalAction;
  const areas = chartAreas({ [category.key]: chart[category.key] });
  return {
    category,
    area,
    bornIn: bornInText(area, areas),
    month,
    bulletinUrl: bulletin.url,
    series: {
      finalAction: getSeries(data, "finalAction", category.key, area.key),
      datesForFiling: getSeries(data, "datesForFiling", category.key, area.key),
    },
    otherAreas: areas
      .filter(({ key }) => key !== area.key)
      .map((other) => ({
        name: other.name,
        href: pagePath(category, other),
        cutoff: chart[category.key][other.key],
      })),
    otherCategories: CATEGORIES.filter(
      (other) =>
        other.kind === category.kind &&
        other.key !== category.key &&
        chart[other.key]?.[area.key] !== undefined,
    ).map((other) => ({
      name: other.name,
      href: pagePath(other, area),
      cutoff: chart[other.key][area.key],
    })),
  };
}

/** State publishes a month's bulletin around the middle of the month before.
 * A week into a month with no bulletin for it, ours are behind. */
const GRACE_DAYS = 7;

function StaleNotice({ month }: { month: string }) {
  const today = useToday();
  const due = monthStart(addMonthsToMonth(month, 1));
  if (daysBetween(due, today) <= GRACE_DAYS) return null;
  return (
    <TemporaryNotice>
      The State Department has probably published a bulletin newer than{" "}
      {formatBulletinMonth(month)}. See{" "}
      <Anchor
        href={VISA_BULLETIN_URL}
        target="_blank"
        rel="noopener noreferrer"
      >
        the newest bulletin on its website
      </Anchor>
      .
    </TemporaryNotice>
  );
}

interface CutoffStatProps {
  label: string;
  /** What a priority date before it lets you do */
  detail: string;
  cutoff: Cutoff | undefined;
  series: Series;
}

/** One chart's cutoff in the newest bulletin, with how it moved since the
 * bulletin before under it (cutoffChange), or what it means that there is
 * no date */
function CutoffStat({ label, detail, cutoff, series }: CutoffStatProps) {
  if (cutoff === undefined)
    return <Stat label={label} detail={detail} value={null} line="Not given" />;
  return (
    <Stat
      label={label}
      detail={detail}
      value={formatCutoff(cutoff)}
      line={
        cutoff === "C"
          ? "No line: any priority date is fine"
          : cutoff === "U"
            ? "No visas are left this month"
            : (cutoffChange(series)?.text ?? null)
      }
    />
  );
}

/** How far the line moved over a span, in months, or null when it cannot be
 * said (one end is "C" or "U") */
function MovedStat({
  label,
  movement,
}: {
  label: string;
  movement: Movement | null;
}) {
  if (movement === null) return null;
  const [, was] = movement.from;
  return (
    <Stat
      label={label}
      value={
        movement.months === null
          ? null
          : movement.months === 0
            ? "Did not move"
            : signedChange(
                movement.months,
                // in months alone, so that the two figures compare
                `${Math.abs(movement.months)} ${
                  Math.abs(movement.months) === 1 ? "month" : "months"
                }`,
              ).text
      }
      line={`from ${isDate(was) ? formatCutoff(was) : formatCutoff(was).toLowerCase()}`}
    />
  );
}

/** How long the people at the front of the line have waited, and how far
 * the line moved in the last year and the last 5 years */
function Movements({ series, month }: { series: Series; month: string }) {
  const latest = series[series.length - 1]?.[1];
  const year = getMovement(series, 12);
  const fiveYears = getMovement(series, 60);
  const lastDated = series.findLast(([, cutoff]) => isDate(cutoff));
  const waited =
    latest !== undefined && isDate(latest)
      ? monthsBetweenDates(latest, monthStart(month))
      : null;
  return (
    <>
      {(year !== null || fiveYears !== null) && (
        <Stats>
          <MovedStat label="Moved in 1 year" movement={year} />
          <MovedStat label="Moved in 5 years" movement={fiveYears} />
        </Stats>
      )}
      <Text>
        {waited !== null &&
          // "about 0 months" is nonsense on a page whose line is nearly gone
          (waited < 2
            ? "There is almost no line now. "
            : `People at the front of the line have waited about ${formatMonths(
                waited >= 24 ? Math.round(waited / 12) * 12 : waited,
              )}. `)}
        {latest === "U" &&
          lastDated !== undefined &&
          `The last date was ${formatCutoff(lastDated[1])}, in ${formatBulletinMonth(
            lastDated[0],
          )}. `}
        The line can stop, jump forward or move back. It often moves back in
        summer and forward in October.
      </Text>
    </>
  );
}

function OtherLinks({ title, links }: { title: string; links: OtherLink[] }) {
  if (links.length === 0) return null;
  return (
    <Stack gap="xs">
      <Title order={2}>{title}</Title>
      <ListRows>
        {links.map(({ name, href, cutoff }) => (
          <ListRow
            key={href}
            href={href}
            label={name}
            figure={<RowFigure value={formatCutoff(cutoff)} />}
          />
        ))}
      </ListRows>
    </Stack>
  );
}

function AreaPage({
  category,
  area,
  bornIn,
  month,
  bulletinUrl,
  series,
  otherAreas,
  otherCategories,
}: Props) {
  const finalAction = series.finalAction.at(-1);
  const filing = series.datesForFiling.at(-1);
  const finalActionCutoff =
    finalAction?.[0] === month ? finalAction[1] : undefined;
  const filingCutoff = filing?.[0] === month ? filing[1] : undefined;
  // a chart of fewer than two different dates would have nothing to show
  const hasDates =
    new Set(
      [...series.finalAction, ...series.datesForFiling]
        .map(([, cutoff]) => cutoff)
        .filter(isDate),
    ).size >= 2;
  // "priority date" is what people search for ("eb3 priority date india")
  const title = `${category.name} Visa Bulletin priority dates: ${area.name}`;
  const path = pagePath(category, area);
  const description = `${
    category.name
  } Final Action Date for people ${bornIn} in the ${formatBulletinMonth(
    month,
  )} Visa Bulletin: ${
    finalActionCutoff === undefined
      ? "not given"
      : formatCutoff(finalActionCutoff)
  }. How fast it moved in the last year and the last 5 years.`;

  return (
    <Stack gap="xl">
      <Head
        title={title}
        description={description}
        path={path}
        jsonLd={[
          breadcrumbs([
            { name: "Visa Bulletin", path: "/visa-bulletin" },
            { name: `${category.name}, ${area.name}`, path },
          ]),
        ]}
      />
      <Stack gap="lg">
        <Stack gap="xs">
          <BackLink href="/visa-bulletin">All categories</BackLink>
          <Title order={1}>
            {category.name} priority dates: {area.name}
          </Title>
          <Text size="lg">
            {category.who}, {bornIn}
          </Text>
        </Stack>
        <StaleNotice month={month} />
        <Sign
          lead={
            [finalActionCutoff, filingCutoff].some(
              (cutoff) => cutoff !== undefined && isDate(cutoff),
            )
              ? `In ${formatBulletinMonth(month)}, your priority date must be before`
              : `${formatBulletinMonth(month)} Visa Bulletin`
          }
        >
          <Stats plain>
            <CutoffStat
              label="Final Action Date"
              detail="to get your visa or green card"
              cutoff={finalActionCutoff}
              series={series.finalAction}
            />
            <CutoffStat
              label="Date for Filing"
              detail="to send your documents to NVC"
              cutoff={filingCutoff}
              series={series.datesForFiling}
            />
          </Stats>
        </Sign>
        <Stack gap="xs" className="vw-rows">
          <PolicyNews page={path} />
          <VisaBulletinCases area={area} />
        </Stack>
        <Stack gap="xs">
          <MoreDetails label="What is my priority date?">
            <Text>{PRIORITY_DATE_DEFINITION}</Text>
          </MoreDetails>
          <DiscordUpdates when="when a new Visa Bulletin comes out" />
        </Stack>
      </Stack>
      <Stack gap="sm">
        <Title order={2}>How fast the line moves</Title>
        <Movements series={series.finalAction} month={month} />
        {hasDates ? (
          // which names its source
          <VisaBulletinChart
            series={series}
            label={`${category.name}, ${area.name}`}
          />
        ) : (
          <Text size="xs" c="dimmed">
            Source: the{" "}
            <Anchor href={bulletinUrl} target="_blank" rel="noopener">
              {formatBulletinMonth(month)} Visa Bulletin
            </Anchor>
            .
          </Text>
        )}
      </Stack>
      <OtherLinks
        title={`${category.name} in other countries`}
        links={otherAreas}
      />
      <OtherLinks
        title={`Other ${category.kind} categories`}
        links={otherCategories}
      />
    </Stack>
  );
}
