import { Anchor, Stack, Text, Title } from "@mantine/core";
import { type GetStaticProps } from "next";
import Head from "next/head";
import Link from "next/link";
import React from "react";
import { getIvScheduleAsOf, getIvScheduleHistory } from "../api/consulates";
import { getData as getNvcData } from "../api/nvc";
import { getPathSummaryData } from "../api/timeline";
import { getMonthlyData } from "../api/uscis";
import { getData as getBulletinData } from "../api/visaBulletin";
import { formatMonthYear, formatShortDate } from "../components/dates";
import classes from "../components/Home.module.css";
import { ListRow, ListRows } from "../components/ListRow";
import { webSite } from "../components/structuredData";
import { GLOBAL_VISA_WAIT_TIMES_URL } from "../components/links";
import { latest } from "../components/nvcReview";
import { pathSummary } from "../components/timeline/estimateTimeline";
import { PATHS } from "../components/timeline/paths";
import { formatBulletinMonth, newestMonth } from "../components/visaBulletin";

// The front door: the visitor picks the path that matches their case and
// gets its timeline. Each path's line here is what its first steps take
// right now, from the same numbers its timeline page shows.

interface PathCard {
  slug: string;
  title: string;
  who: string;
  /** "I-130 most likely 11–22 months, NVC 24–54 days, then the interview
   * queue at your consulate." */
  summary: string;
}

interface Section {
  href: string;
  title: string;
  text: string;
}

interface Props {
  paths: PathCard[];
  sections: Section[];
}

/** The section pages, for people who want the numbers without a path. Each
 * line says what is newest there, so that a visitor who comes back sees from
 * here whether anything has changed. */
async function getSections(): Promise<Section[]> {
  const nvc = await getNvcData();
  const [, review] = latest(nvc.review);
  const [readOn, creation] = latest(nvc.creation);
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
      title: "USCIS processing times",
      text: `Every form and field office.${
        month === undefined ? "" : ` Newest: ${formatMonthYear(`${month}-01`)}.`
      }`,
    },
    {
      href: "/nvc",
      title: "National Visa Center wait times",
      text: `Document review ${review} days, case creation ${creation} days on ${formatShortDate(
        readOn,
      )}.`,
    },
    {
      href: "/consulates",
      title: "Consulate interview queues",
      text: `${moved} consulates moved forward on ${formatShortDate(asOf)}.`,
    },
    {
      href: "/visa-bulletin",
      title: "Visa Bulletin dates",
      text: `Priority date cutoffs. Newest: ${formatBulletinMonth(bulletin)}.`,
    },
  ];
}

export const getStaticProps: GetStaticProps<Props> = async () => ({
  props: {
    paths: await Promise.all(
      PATHS.map(async (path) => ({
        slug: path.slug,
        title: path.title,
        who: path.who,
        summary: pathSummary(path, await getPathSummaryData(path)),
      })),
    ),
    sections: await getSections(),
  },
});

// The site's name leads, for people who search for the site by name
const TITLE = "VisaWhen: when will your US visa or green card come?";
const DESCRIPTION =
  "Say where your US immigration case is, and see when each step will most likely come, as dates: USCIS processing times, National Visa Center waits, consulate interview queues and the Visa Bulletin, for family, fiancé(e), employment and citizenship cases.";

export default function Home({ paths, sections }: Props) {
  return (
    <>
      <Head>
        <title>{TITLE}</title>
        <meta name="description" content={DESCRIPTION} />
        <link rel="canonical" href="https://visawhen.com" />
        <meta property="og:title" content={TITLE} />
        <meta property="og:description" content={DESCRIPTION} />
        <meta property="og:url" content="https://visawhen.com" />
        <script {...webSite()} />
      </Head>
      <header className={classes.hero}>
        <Title order={1} className={classes.title}>
          When will your case move?
        </Title>
        <Text className={classes.lead}>Pick your path.</Text>
      </header>
      <ListRows>
        {paths.map(({ slug, title, who, summary }) => (
          <ListRow
            key={slug}
            href={`/timeline/${slug}`}
            label={
              // the figures are the row's reward, so they come right
              // under the title; the visa codes identify the path under them
              <Stack gap={4}>
                <Text fw={600}>{title}</Text>
                <Text>{summary}</Text>
                <Text size="sm" c="dimmed">
                  {who}
                </Text>
              </Stack>
            }
          />
        ))}
      </ListRows>
      <Stack gap="sm" className={classes.sections}>
        <Title order={2}>Or look up the numbers</Title>
        <ul className={classes.sectionList}>
          {sections.map(({ href, title, text }) => (
            <li key={href}>
              <Anchor component={Link} href={href} fw={600}>
                {title}
              </Anchor>
              <Text size="sm" c="dimmed">
                {text}
              </Text>
            </li>
          ))}
        </ul>
      </Stack>
      <Text size="xs" c="dimmed" className={classes.footnote}>
        Visitor or student visa? There is no petition to wait for: see the State
        Department&rsquo;s{" "}
        <Anchor
          href={GLOBAL_VISA_WAIT_TIMES_URL}
          target="_blank"
          rel="noopener"
        >
          Global Visa Wait Times
        </Anchor>{" "}
        for appointments. Not sure which path is yours? Ask an immigration
        lawyer.
      </Text>
    </>
  );
}
