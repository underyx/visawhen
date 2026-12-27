import { getIvScheduleAsOf, getIvScheduleHistory } from "../../api/consulates";
import { getData as getNvcData } from "../../api/nvc";
import { getPathSummaryData } from "../../api/timeline";
import { getMonthlyData } from "../../api/uscis";
import { getData as getBulletinData } from "../../api/visaBulletin";
import { getWaitTimes, typicalAppointmentWait } from "../../api/waitTimes";
import { formatMonthYear, formatShortDate } from "../../components/dates";
import { ListRow, ListRows, RowFigure } from "../../components/ListRow";
import { webSite } from "../../components/structuredData";
import { latest } from "../../components/nvcReview";
import { pathFigure } from "../../components/timeline/estimateTimeline";
import { PATHS, type PathSpec } from "../../components/timeline/paths";
import {
  formatBulletinMonth,
  newestMonth,
} from "../../components/visaBulletin";
import { formatWaitRange, type VisaKind } from "../../components/waitTimes";
import { getToday, Head } from "../context";
import type { Page } from "../render";
import { Stack, Text, Title, WholeCodes } from "../../components/ui";

// The front door: the visitor picks the path that matches their case and
// gets its timeline. The figure at each path's right is what its steps take
// right now, from the same numbers its timeline page shows.

interface Row {
  href: string;
  group: PathSpec["home"]["group"];
  title: string;
  who: string;
  figure: ReturnType<typeof pathFigure>;
}

interface Section {
  href: string;
  title: string;
  /** What is newest there, so that a visitor who comes back sees from here
   * whether anything has changed */
  text: string;
}

interface Props {
  rows: Row[];
  sections: Section[];
}

const GROUPS: { key: PathSpec["home"]["group"]; title: string }[] = [
  { key: "citizen", title: "Family of a US citizen" },
  { key: "other", title: "Other family and work" },
  { key: "temporary", title: "Temporary visas" },
  { key: "after", title: "After your green card" },
];

/** The visas whose only wait is the one for an appointment. They have no
 * timeline: their rows go to the waits at each consulate, with that visa's
 * tab open. */
const APPOINTMENT_ONLY: {
  kind: Exclude<VisaKind, "work">;
  title: string;
  who: string;
}[] = [
  {
    kind: "visitor",
    title: "Visitor visa",
    who: "Tourism, family visits and business, B-1 and B-2",
  },
  {
    kind: "student",
    title: "Student or exchange visa",
    who: "F-1, M-1 and J-1",
  },
  { kind: "crew", title: "Crew or transit visa", who: "C-1 and D" },
];

async function getRows(): Promise<Row[]> {
  const paths = PATHS.map(async (path) => ({
    href: `/timeline/${path.slug}`,
    group: path.home.group,
    title: path.home.title,
    who: path.who,
    figure: pathFigure(path, await getPathSummaryData(path, getToday())),
  }));
  const appointments = APPOINTMENT_ONLY.map(async ({ kind, title, who }) => {
    const wait = await typicalAppointmentWait(kind);
    return {
      href: `/visa-wait-times#visa=${kind}`,
      group: "temporary" as const,
      title,
      who,
      figure: wait && {
        value: formatWaitRange(wait.low, wait.high),
        note: "for visa appointment",
      },
    };
  });
  // the work visa, a path, comes before the crew visa, which few people need
  const [visitor, student, crew] = appointments;
  return Promise.all([visitor, student, ...paths, crew]);
}

/** The section pages, for people who want the numbers without a path */
async function getSections(): Promise<Section[]> {
  const nvc = await getNvcData();
  const [readOn, review] = latest(nvc.review);
  const asOf = await getIvScheduleAsOf();
  // the posts whose month for spouses, children and parents of US citizens
  // moved forward in the newest update
  const moved = (await getIvScheduleHistory("relative")).filter(
    ({ history }) => {
      const [before, now] = history.slice(-2).map(([, month]) => month);
      return (
        before !== null && now !== undefined && now !== null && now > before
      );
    },
  ).length;
  const { months } = await getMonthlyData();
  const month = Object.keys(months).sort().at(-1);
  const bulletin = newestMonth(await getBulletinData());
  return [
    {
      href: "/uscis",
      title: "USCIS",
      text: `Every form and field office.${
        month === undefined
          ? ""
          : ` New: ${formatMonthYear(`${month}-01`)} numbers.`
      }`,
    },
    {
      href: "/nvc",
      title: "National Visa Center (NVC)",
      text: `Document review took ${review} days on ${formatShortDate(readOn)}.`,
    },
    {
      href: "/consulates",
      title: "Consulates",
      text: `Interview dates moved forward at ${moved} on ${formatShortDate(asOf)}.`,
    },
    {
      href: "/visa-bulletin",
      title: "Visa Bulletin",
      text: `Priority dates for ${formatBulletinMonth(bulletin)}.`,
    },
    {
      href: "/visa-wait-times",
      title: "Visa appointments",
      text: `Waits at each consulate on ${formatShortDate((await getWaitTimes()).asOf)}.`,
    },
  ];
}

export async function pages(): Promise<Page[]> {
  return [{ path: "/", render: async () => <Home {...await getProps()} /> }];
}

async function getProps(): Promise<Props> {
  return {
    rows: await getRows(),
    sections: await getSections(),
  };
}

// The site's name leads, for people who search for the site by name
const TITLE = "VisaWhen: when will your US visa or green card come?";
const DESCRIPTION =
  "Say where your US immigration case is, and see when each step will most likely come, as dates: USCIS processing times, National Visa Center waits, consulate interview queues and the Visa Bulletin, for family, fiancé(e), employment and citizenship cases.";

function Home({ rows, sections }: Props) {
  return (
    <Stack gap="xl">
      <Head
        title={TITLE}
        description={DESCRIPTION}
        path="/"
        jsonLd={[webSite()]}
      />
      <Stack gap="xs">
        <Title order={1}>How long will your case take?</Title>
        <Text size="lg">
          Choose your case to see your dates. These are the most likely times if
          you start today.
        </Text>
      </Stack>
      {GROUPS.map(({ key, title }) => (
        <Stack key={key} gap="sm">
          <Title order={2}>{title}</Title>
          <ListRows>
            {rows
              .filter(({ group }) => group === key)
              .map(({ href, title, who, figure }) => (
                <ListRow
                  key={href}
                  href={href}
                  label={
                    <strong>
                      <WholeCodes>{title}</WholeCodes>
                    </strong>
                  }
                  detail={<WholeCodes>{who}</WholeCodes>}
                  figure={figure !== null && <RowFigure {...figure} />}
                />
              ))}
          </ListRows>
        </Stack>
      ))}
      <Stack gap="sm">
        <Title order={2}>Look up a number</Title>
        <ListRows>
          {sections.map(({ href, title, text }) => (
            <ListRow
              key={href}
              href={href}
              label={<strong>{title}</strong>}
              detail={text}
            />
          ))}
        </ListRows>
      </Stack>
    </Stack>
  );
}
