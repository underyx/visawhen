import type { ComponentChildren, RenderableProps } from "preact";
import {
  getIvScheduleAsOf,
  getIvScheduleSource,
  getRecentWindow,
} from "../../api/consulates";
import { getData as getNvcData } from "../../api/nvc";
import { getData as getUscisData, newestQuarter } from "../../api/uscis";
import { getData as getVisaBulletinData } from "../../api/visaBulletin";
import { getWaitTimes } from "../../api/waitTimes";
import { formatLongMonth } from "../../components/consulates";
import { formatShortDate } from "../../components/dates";
import {
  DOL_PROCESSING_TIMES_URL,
  GLOBAL_VISA_WAIT_TIMES_URL,
  ISSUANCE_STATISTICS_URLS,
  NVC_TIMEFRAMES_URL,
  USCIS_DATA_URL,
  VISA_BULLETIN_URL,
} from "../../components/links";
import { POLICY_ENTRIES } from "../../components/policy";
import { quarterLabel } from "../../components/uscis";
import {
  formatBulletinMonth,
  newestMonth,
} from "../../components/visaBulletin";
import { ListItem, ListRows } from "../../components/ListRow";
import { Head } from "../context";
import type { Page } from "../render";
import { Anchor, Stack, Text, Title } from "../../components/ui";

interface Props {
  /** "Apr–Jun 2026" */
  uscisQuarter: string;
  /** The newest NVC reading, "2026-09-21" */
  nvcDate: string;
  /** State's newest IV Scheduling Status Tool update, "2026-09-23" */
  ivScheduleAsOf: string;
  ivScheduleSource: string;
  waitTimesAsOf: string;
  /** The newest month of visa issuances, "2026-02-01T00:00:00.000Z" */
  issuancesTo: string;
  /** When the policy notices were last checked, "2026-09-25" */
  policyChecked: string;
  /** The newest Visa Bulletin's month, "2026-10" */
  visaBulletinMonth: string;
}

export async function pages(): Promise<Page[]> {
  return [
    { path: "/about", render: async () => <About {...await getProps()} /> },
  ];
}

async function getProps(): Promise<Props> {
  const uscis = await getUscisData();
  const quarter = newestQuarter(uscis);
  const period = uscis.periods.find((row) => row.quarter === quarter);
  const nvc = await getNvcData();
  const nvcDates = [nvc.creation, nvc.review, nvc.inquiry]
    .flatMap((series) => Object.keys(series))
    .sort();
  return {
    uscisQuarter: period === undefined ? "" : quarterLabel(period),
    nvcDate: nvcDates[nvcDates.length - 1],
    ivScheduleAsOf: await getIvScheduleAsOf(),
    ivScheduleSource: await getIvScheduleSource(),
    waitTimesAsOf: (await getWaitTimes()).asOf,
    issuancesTo: (await getRecentWindow()).to,
    policyChecked: POLICY_ENTRIES.map(({ lastChecked }) => lastChecked)
      .sort()
      .reverse()[0],
    visaBulletinMonth: newestMonth(await getVisaBulletinData()),
  };
}

function Source({ href, children }: RenderableProps<{ href: string }>) {
  return (
    <Anchor href={href} target="_blank" rel="noopener">
      {children}
    </Anchor>
  );
}

const TITLE = "Where VisaWhen’s data comes from";
const DESCRIPTION =
  "The official sources behind VisaWhen’s numbers, how often each one updates, and how recent the data on the site is.";

function About({
  uscisQuarter,
  nvcDate,
  ivScheduleAsOf,
  ivScheduleSource,
  waitTimesAsOf,
  issuancesTo,
  policyChecked,
  visaBulletinMonth,
}: Props) {
  const rows: {
    data: string;
    /** The section the row's numbers are in, or null for the notices */
    href: string | null;
    source: ComponentChildren;
    schedule: string;
    newest: string;
  }[] = [
    {
      data: "USCIS processing times",
      href: "/uscis",
      source: (
        <Source href={USCIS_DATA_URL}>
          USCIS&rsquo;s quarterly reports, per form and per office
        </Source>
      ),
      schedule: "Every quarter, a few months late",
      newest: uscisQuarter,
    },
    {
      data: "NVC wait times",
      href: "/nvc",
      source: <Source href={NVC_TIMEFRAMES_URL}>NVC Timeframes page</Source>,
      schedule: "Every week",
      newest: formatShortDate(nvcDate),
    },
    {
      data: "Consulate interview months",
      href: "/consulates",
      source: (
        <Source href={ivScheduleSource}>
          State Department IV Scheduling Status Tool
        </Source>
      ),
      schedule: "About every month",
      newest: formatShortDate(ivScheduleAsOf),
    },
    {
      data: "Visa Bulletin cutoffs",
      href: "/visa-bulletin",
      source: (
        <Source href={VISA_BULLETIN_URL}>State Department Visa Bulletin</Source>
      ),
      schedule: "Every month, before it starts",
      newest: `${formatBulletinMonth(visaBulletinMonth)} bulletin`,
    },
    {
      data: "Visitor, student and work visa waits",
      href: "/visa-wait-times",
      source: (
        <Source href={GLOBAL_VISA_WAIT_TIMES_URL}>
          State Department Global Visa Wait Times
        </Source>
      ),
      schedule: "About every month",
      newest: formatShortDate(waitTimesAsOf),
    },
    {
      data: "Visas issued per consulate",
      href: "/consulates",
      source: (
        <>
          State Department monthly{" "}
          <Source href={ISSUANCE_STATISTICS_URLS.IV}>immigrant</Source> and{" "}
          <Source href={ISSUANCE_STATISTICS_URLS.NIV}>nonimmigrant</Source> visa
          issuance statistics
        </>
      ),
      schedule: "Every month, months late",
      newest: formatLongMonth(issuancesTo),
    },
    {
      data: "Policy notices",
      href: null,
      source: "State Department notices and news reports, each linked",
      schedule: "Checked about every week",
      newest: `checked ${formatShortDate(policyChecked)}`,
    },
  ];

  return (
    <Stack gap="xl">
      <Head title={TITLE} description={DESCRIPTION} path="/about" />
      <Stack gap="xs">
        <Title order={1}>{TITLE}</Title>
        <Text size="lg">We check every source each day.</Text>
      </Stack>
      <ListRows>
        {rows.map(({ data, href, source, schedule, newest }) => (
          <ListItem
            key={data}
            label={
              <>
                <strong>
                  {href === null ? data : <Anchor href={href}>{data}</Anchor>}
                </strong>
                <Text>{source}</Text>
                <Text size="sm" c="dimmed">
                  {schedule}. Newest: {newest}.
                </Text>
              </>
            }
          />
        ))}
      </ListRows>
      <Stack gap="sm">
        <Text>
          These numbers show how cases go in general. For your own case, follow
          what the government tells you.
        </Text>
        <Text>
          Not on this site:{" "}
          <Source href={DOL_PROCESSING_TIMES_URL}>
            PERM and prevailing wage times
          </Source>{" "}
          from the Department of Labor.
        </Text>
        <Text>
          The data and the code are on{" "}
          <Source href="https://github.com/underyx/visawhen">GitHub</Source>.
        </Text>
      </Stack>
    </Stack>
  );
}
