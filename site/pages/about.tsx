import type { ComponentChildren, RenderableProps } from "preact";
import {
  getIvScheduleAsOf,
  getIvScheduleSource,
  getRecentWindow,
} from "../../api/consulates";
import { getData as getNvcData } from "../../api/nvc";
import { getData as getUscisData, newestQuarter } from "../../api/uscis";
import { getData as getVisaBulletinData } from "../../api/visaBulletin";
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
import { Head } from "../context";
import type { Page } from "../render";
import { Anchor, Stack, Table, Text, Title } from "../../components/ui";

interface Props {
  /** "Apr–Jun 2026" */
  uscisQuarter: string;
  /** The newest NVC reading, "2026-09-21" */
  nvcDate: string;
  /** State's newest IV Scheduling Status Tool update, "2026-09-23" */
  ivScheduleAsOf: string;
  ivScheduleSource: string;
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
  issuancesTo,
  policyChecked,
  visaBulletinMonth,
}: Props) {
  // The first column stays in view while the rest scrolls on a phone, at
  // 11rem, so each row goes by its section's name, linked to it; the
  // Source column's link text carries the detail. Short cells and short
  // dates keep the narrow columns to a line or two.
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
      schedule: "Quarterly, a few months late",
      newest: uscisQuarter,
    },
    {
      data: "NVC wait times",
      href: "/nvc",
      source: <Source href={NVC_TIMEFRAMES_URL}>NVC Timeframes page</Source>,
      schedule: "Weekly",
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
      schedule: "About monthly",
      newest: formatShortDate(ivScheduleAsOf),
    },
    {
      data: "Visa Bulletin cutoffs",
      href: "/visa-bulletin",
      source: (
        <Source href={VISA_BULLETIN_URL}>State Department Visa Bulletin</Source>
      ),
      schedule: "Monthly, before the month starts",
      newest: `${formatBulletinMonth(visaBulletinMonth)} bulletin`,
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
      schedule: "Monthly, months late",
      newest: formatLongMonth(issuancesTo),
    },
    {
      data: "Policy notices",
      href: null,
      source: "State Department notices and news reports, each linked",
      schedule: "Checked about weekly",
      newest: `Checked ${formatShortDate(policyChecked)}`,
    },
  ];

  return (
    <Stack>
      <Head title={TITLE} description={DESCRIPTION} path="/about" />
      {/* The table comes first: its Newest column is the page's figures.
          The footer already says the site is independent and not legal
          advice, so the text under the table says only what that means
          for a visitor's own case. */}
      <Stack gap="xs">
        <Title order={1}>{TITLE}</Title>
        <Text size="lg">
          Each source, how often it updates, and the newest data here.
        </Text>
      </Stack>
      <Table minWidth={640} striped>
        <thead>
          <tr>
            <th>Data</th>
            <th>Source</th>
            <th>Updates</th>
            <th>Newest</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ data, href, source, schedule, newest }) => (
            <tr key={data}>
              <td>
                {href === null ? data : <Anchor href={href}>{data}</Anchor>}
              </td>
              <td>{source}</td>
              <td>{schedule}</td>
              <td>{newest}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      <Text>
        The numbers say how the agencies handle cases in general, not what will
        happen to yours. What the agencies tell you about your own case comes
        first.
      </Text>
      <Text size="sm">
        Not covered: PERM and prevailing wage decisions. The Department of Labor
        makes them; see{" "}
        <Source href={DOL_PROCESSING_TIMES_URL}>its processing times</Source>.
        Appointment waits for visitor, student and other temporary visas are in
        the State Department&rsquo;s{" "}
        <Source href={GLOBAL_VISA_WAIT_TIMES_URL}>
          Global Visa Wait Times
        </Source>
        .
      </Text>
      <Text size="xs" c="dimmed">
        We check each source every day. When one cannot be reached, its newest
        data stays up, with its date. The data and the code that collects it are
        on <Source href="https://github.com/underyx/visawhen">GitHub</Source>.
      </Text>
    </Stack>
  );
}
