import React from "react";
import type { Dataset, WithContext } from "schema-dts";
import {
  type BulletinChart,
  getData,
  type VisaBulletinData,
} from "../../../api/visaBulletin";
import { VISA_BULLETIN_URL } from "../../../components/links";
import DiscordUpdates from "../../../components/DiscordUpdates";
import MoreDetails from "../../../components/MoreDetails";
import { CREATOR, LICENSE_URL } from "../../../components/structuredData";
import classes from "./CountryTable.module.css";
import {
  addMonthsToMonth,
  type Area,
  CATEGORIES,
  type Category,
  chartAreas,
  CHARTS,
  type ChartKey,
  cutoffChange,
  formatBulletinMonth,
  formatCutoff,
  getSeries,
  newestMonth,
  pagePath,
  PRIORITY_DATE_DEFINITION,
} from "../../../components/visaBulletin";
import { Choice, ChoiceButtons, ChoiceSelect } from "../../Choice";
import { Head } from "../../context";
import type { Page } from "../../render";
import { Anchor, Box, Stack, Table, Text, Title } from "../../ui";

// The page is a chooser: the newest bulletin's two charts as tables, with
// the switch between them right above, and what the dates mean behind one
// toggle. On a phone the visitor picks their country of birth instead, and
// sees both charts for it side by side. The rows and columns say what a lesson on the categories and
// the countries would.

interface Props {
  /** The newest bulletin's month, "2026-10" */
  month: string;
  /** The oldest bulletin's month in the data, "2015-10" */
  firstMonth: string;
  bulletinUrl: string;
  charts: Tables;
  moves: Moves;
}

export async function pages(): Promise<Page[]> {
  return [
    {
      path: "/visa-bulletin",
      render: async () => <Categories {...await getProps()} />,
    },
  ];
}

async function getProps(): Promise<Props> {
  const data = await getData();
  const month = newestMonth(data);
  const { url, finalAction, datesForFiling } = data.bulletins[month];
  const charts = { finalAction, datesForFiling };
  return {
    month,
    firstMonth: Object.keys(data.bulletins).sort()[0],
    bulletinUrl: url,
    charts,
    moves: getMoves(data, charts),
  };
}

type Tables = Record<ChartKey, BulletinChart>;
/** How far each cutoff moved since the bulletin before, by category and
 * area; only those that moved */
type Moves = Record<ChartKey, Record<string, Record<string, Move>>>;
type Move = NonNullable<ReturnType<typeof cutoffChange>>;

function getMoves(data: VisaBulletinData, charts: Tables): Moves {
  const month = newestMonth(data);
  const before = addMonthsToMonth(month, -1);
  const movesOf = (chartKey: ChartKey) =>
    Object.fromEntries(
      Object.entries(charts[chartKey]).map(([category, cutoffs]) => [
        category,
        Object.fromEntries(
          Object.keys(cutoffs).flatMap((area): [string, Move][] => {
            const series = getSeries(data, chartKey, category, area);
            const move = cutoffChange(series, { brief: true });
            return move === null ||
              // the footnote names the month before
              series[series.length - 2][0] !== before ||
              series[series.length - 2][1] === cutoffs[area]
              ? []
              : [[area, move]];
          }),
        ),
      ]),
    );
  return {
    finalAction: movesOf("finalAction"),
    datesForFiling: movesOf("datesForFiling"),
  };
}

/** The line under a cutoff that moved: "+1 month" */
function MoveLine({ move }: { move: Move | undefined }) {
  return (
    move !== undefined && (
      <Text size="xs" c={move.color}>
        {move.text}
      </Text>
    )
  );
}

interface CutoffTableProps {
  categories: Category[];
  charts: Tables;
  moves: Moves;
}

/** One kind's categories (family or employment), a row each, with a column
 * per chargeability area; each cell links to its page */
function CutoffTable({
  categories,
  charts,
  moves,
  chartKey,
}: CutoffTableProps & { chartKey: ChartKey }) {
  const chart = charts[chartKey];
  const shown = categories.filter(({ key }) => key in chart);
  const areas: Area[] = chartAreas(
    Object.fromEntries(shown.map(({ key }) => [key, chart[key]])),
  );
  return (
    <Table minWidth={720} striped>
      <thead>
        <tr>
          <th>Category</th>
          {areas.map((area) => (
            <th key={area.key}>{area.name}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {shown.map((category) => (
          <tr key={category.key}>
            <th scope="row" style={{ fontWeight: 400 }}>
              <Text span fw={700} inherit>
                {category.name}
              </Text>
              <Text size="xs" c="dimmed">
                {category.who}
              </Text>
            </th>
            {areas.map((area) => {
              const cutoff = chart[category.key][area.key];
              return (
                <td key={area.key} style={{ whiteSpace: "nowrap" }}>
                  {cutoff === undefined ? (
                    "–"
                  ) : (
                    <Anchor href={pagePath(category, area)}>
                      {formatCutoff(cutoff)}
                    </Anchor>
                  )}
                  <MoveLine move={moves[chartKey][category.key]?.[area.key]} />
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

/** The same categories for one country, on a phone, where five countries do
 * not fit: both of the bulletin's charts side by side, so that there is
 * nothing to scroll sideways or to switch. Who a category is for goes in a
 * row of its own, over the whole width. */
function CountryTable({
  categories,
  charts,
  moves,
  area,
}: CutoffTableProps & { area: Area }) {
  const shown = categories.filter(
    ({ key }) =>
      charts.finalAction[key]?.[area.key] !== undefined ||
      charts.datesForFiling[key]?.[area.key] !== undefined,
  );
  return (
    <Table className={classes.country}>
      <thead>
        <tr>
          <th>Category</th>
          <th>Final Action</th>
          <th>Filing</th>
        </tr>
      </thead>
      {shown.map((category) => (
        <tbody key={category.key}>
          <tr>
            <th scope="row">
              <Anchor href={pagePath(category, area)}>{category.name}</Anchor>
            </th>
            {(Object.keys(CHARTS) as ChartKey[]).map((key) => {
              const cutoff = charts[key][category.key]?.[area.key];
              return (
                <td key={key}>
                  {cutoff === undefined ? "–" : formatCutoff(cutoff)}
                  <MoveLine move={moves[key][category.key]?.[area.key]} />
                </td>
              );
            })}
          </tr>
          <tr>
            <td colSpan={3}>
              <Text size="xs" c="dimmed">
                {category.who}
              </Text>
            </td>
          </tr>
        </tbody>
      ))}
    </Table>
  );
}

const KINDS = [
  { id: "family", title: "Family" },
  { id: "employment", title: "Employment" },
] as const;

const TITLE = "Visa Bulletin dates";

function Categories({ month, firstMonth, bulletinUrl, charts, moves }: Props) {
  const chartKeys = Object.keys(CHARTS) as ChartKey[];
  const areas = chartAreas(charts.finalAction);
  // with the month, which people search for: "Visa Bulletin October 2026"
  const pageTitle = `${TITLE} for ${formatBulletinMonth(month)}`;
  const description = `The priority date cutoffs in the ${formatBulletinMonth(
    month,
  )} Visa Bulletin for every family and employment category, and how fast each one has moved.`;
  return (
    <Stack gap="xl">
      <Head
        title={pageTitle}
        description={description}
        path="/visa-bulletin"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "Dataset",
            name: "Visa Bulletin dates",
            url: "https://visawhen.com/visa-bulletin",
            distribution: {
              "@type": "DataDownload",
              // the file itself: the github.com/.../blob/ page is HTML
              contentUrl:
                "https://raw.githubusercontent.com/underyx/visawhen/main/data/visa_bulletin/data.json",
              encodingFormat: "application/json",
            },
            description: `The Final Action Dates and Dates for Filing of every family and employment preference category and chargeability area in each monthly Visa Bulletin of the U.S. State Department, since ${formatBulletinMonth(
              firstMonth,
            )}.`,
            creator: CREATOR,
            inLanguage: "en",
            isBasedOn: VISA_BULLETIN_URL,
            license: LICENSE_URL,
            temporalCoverage: `${firstMonth}/..`,
          } satisfies WithContext<Dataset>,
        ]}
      />
      <Stack gap="sm">
        <Stack gap="xs">
          <Title order={1}>{TITLE}</Title>
          <Text size="lg">
            The State Department&rsquo;s own monthly cutoff dates, by category
            and country of birth (not citizenship). Newest:{" "}
            {formatBulletinMonth(month)}.
          </Text>
        </Stack>
        <Stack gap="xs">
          {/* on a wide screen: one chart at a time, for every country */}
          <ChoiceButtons
            name="chart"
            options={chartKeys.map((key) => ({
              value: key,
              label: CHARTS[key],
            }))}
            style={{ alignSelf: "flex-start" }}
            visibleFrom="sm"
          />
          {/* on a phone: both charts, for one country */}
          <ChoiceSelect
            name="area"
            label="Your country of birth"
            options={areas.map(({ key, name }) => ({
              value: key,
              label: name,
            }))}
            hiddenFrom="sm"
          />
          <MoreDetails label="What the dates mean">
            <Text size="sm">
              Final Action Dates: you can get your visa or green card if your
              priority date is earlier than the date shown.
            </Text>
            <Text size="sm">
              Dates for Filing: you can send your documents to the National Visa
              Center if your priority date is earlier than the date shown. In
              the US, USCIS says each month which chart decides when you can
              file Form I-485.
            </Text>
            <Text size="sm">
              Current: there is no line, whatever your priority date is.
            </Text>
            <Text size="sm">
              Unavailable: no visas are left in the category this month.
            </Text>
            <Text size="sm">{PRIORITY_DATE_DEFINITION}</Text>
          </MoreDetails>
          <DiscordUpdates when="when a new Visa Bulletin comes out" />
        </Stack>
      </Stack>
      {KINDS.map(({ id, title }) => {
        const categories = CATEGORIES.filter(({ kind }) => kind === id);
        return (
          // below the fixed header when a link jumps here
          <Stack key={id} gap="xs" id={id} style={{ scrollMarginTop: "5rem" }}>
            <Title order={2}>{title}</Title>
            <Box visibleFrom="sm">
              {chartKeys.map((key, index) => (
                <Choice key={key} name="chart" value={key} chosen={index === 0}>
                  <CutoffTable
                    categories={categories}
                    charts={charts}
                    moves={moves}
                    chartKey={key}
                  />
                </Choice>
              ))}
            </Box>
            <Box hiddenFrom="sm">
              {areas.map((area, index) => (
                <Choice
                  key={area.key}
                  name="area"
                  value={area.key}
                  chosen={index === 0}
                >
                  <CountryTable
                    categories={categories}
                    charts={charts}
                    moves={moves}
                    area={area}
                  />
                </Choice>
              ))}
            </Box>
          </Stack>
        );
      })}
      <Text size="xs" c="dimmed">
        Under a date: how far it moved since the{" "}
        {formatBulletinMonth(addMonthsToMonth(month, -1))} bulletin, if it did.
        Source: the{" "}
        <Anchor href={bulletinUrl} target="_blank" rel="noopener">
          {formatBulletinMonth(month)} Visa Bulletin
        </Anchor>
        .
      </Text>
    </Stack>
  );
}
