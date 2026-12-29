import { getData, type NvcData, type NvcSeries } from "../../api/nvc";
import type { ComponentChildren } from "preact";
import type { Dataset, WithContext } from "schema-dts";
import {
  addDays,
  daysBetween,
  formatDate,
  formatDateRange,
  formatMonthDay,
  formatShortDate,
} from "../../components/dates";
import MoreDetails from "../../components/MoreDetails";
import DiscordUpdates from "../../components/DiscordUpdates";
import NvcAudience from "../../components/NvcAudience";
import { PolicyNews } from "../../components/PolicyBanner";
import { Sign } from "../../components/Sign";
import { Stat, Stats } from "../../components/Stats";
import TimelineLink from "../../components/TimelineLink";
import TemporaryNotice from "../../components/TemporaryNotice";
import {
  front,
  getStall,
  latest,
  latestChange,
  reviewRange,
  type ReviewRange,
} from "../../components/nvcReview";
import { NVC_TIMEFRAMES_URL } from "../../components/links";
import { CREATOR, LICENSE_URL } from "../../components/structuredData";
import { Head, useToday } from "../context";
import { NvcChart } from "../islands";
import type { Page } from "../render";
import { Anchor, Stack, Text, Title } from "../../components/ui";
import classes from "./nvc.module.css";

// The page's sign has NVC's three times, and when NVC will most likely review
// documents submitted today. The notices and who the times are for come after
// it, and each queue's chart after those.

interface Props {
  data: NvcData;
}

export async function pages(): Promise<Page[]> {
  const data = await getData();
  return [{ path: "/nvc", render: async () => <Nvc data={data} /> }];
}

/** NVC updates its timeframes weekly, so data older than two weeks means our
 * updates have stopped, and the numbers may be far off by now. */
const MAX_AGE_DAYS = 14;

/** Where documents are submitted to NVC, and where its messages arrive */
const CEAC_URL = "https://ceac.state.gov/IV/Login.aspx";

/** The newest as-of date of any series, "2026-09-07". Each series has its
 * own: the scraper matches each of NVC's sentences separately, so one that
 * NVC rewords stops updating while the others go on. */
function getLatestDate(data: NvcData): string {
  return [data.creation, data.review, data.inquiry]
    .map((series) => latest(series)[0])
    .sort()
    .reverse()[0];
}

/** Whether a series' own newest reading is too old to go by */
function isStale(series: NvcSeries, today: string): boolean {
  return daysBetween(latest(series)[0], today) > MAX_AGE_DAYS;
}

/** "62 days" */
function formatDays(days: number): string {
  return `${days} ${days === 1 ? "day" : "days"}`;
}

function CeacLink() {
  return (
    <Anchor href={CEAC_URL} target="_blank" rel="noopener noreferrer">
      CEAC
    </Anchor>
  );
}

interface Queue {
  series: NvcSeries;
  label: string;
  /** The queue's submissions, for the note on a stall, as what NVC stays
   * at, "documents submitted", and as the subject of what the ones made
   * now will take, "Documents submitted now" */
  at: string;
  now: string;
}

/** One queue's newest time, with how it changed since the reading before
 * under it, "than last week" (Bence: a week, not the date; the date only when
 * readings are missing in between, when the week before is not the reading
 * before). */
function QueueStat({
  queue: { label, series },
  latestDate,
}: {
  queue: Queue;
  /** The newest date of any series: a figure whose own is older says so */
  latestDate: string;
}) {
  const [date, days] = latest(series);
  const change = latestChange(series);
  let line: string | null = null;
  if (date !== latestDate) line = `on ${formatShortDate(date)}`;
  else if (change !== null) {
    const before = change.weekly
      ? "last week"
      : `on ${formatMonthDay(change.previous[0])}`;
    line =
      change.days === 0
        ? `same as ${before}`
        : `${formatDays(Math.abs(change.days))} ${
            change.days > 0 ? "longer" : "shorter"
          } than ${before}`;
  }
  return <Stat label={label} value={formatDays(days)} line={line} />;
}

/** What it means that queues have stalled (getStall): the time each shows is
 * only how much older the queue got, and goes on growing. One notice for all
 * of them, as NVC tends to pause everything at once, over a holiday say. */
function StallNotice({ queues }: { queues: Queue[] }) {
  const stalled = queues.flatMap((queue) => {
    const stall = getStall(queue.series);
    if (stall === null) return [];
    return [
      {
        ...queue,
        since: formatMonthDay(stall.from[0]),
        reached: formatMonthDay(front(stall.to)),
      },
    ];
  });
  if (stalled.length === 0) return null;
  const [first, ...others] = stalled;
  if (others.length === 0)
    return (
      <TemporaryNotice title={`${first.label} has stopped moving`}>
        Since {first.since}, NVC has not moved past {first.at} around{" "}
        {first.reached}. {first.now} will take longer than{" "}
        {formatDays(latest(first.series)[1])}.
      </TemporaryNotice>
    );
  const together = others.every(({ since }) => since === first.since);
  return (
    <TemporaryNotice
      title={
        stalled.length === queues.length
          ? "NVC has stopped moving"
          : "Parts of NVC have stopped moving"
      }
    >
      {together && `Since ${first.since}, `}NVC has not moved past:
      <ul className={classes.stalled}>
        {stalled.map(({ label, at, since, reached }) => (
          <li key={label}>
            {at} around {reached}
            {!together && `, since ${since}`}
          </li>
        ))}
      </ul>
      New ones will take longer than the times above.
    </TemporaryNotice>
  );
}

interface SeriesAgeNoticeProps {
  series: NvcSeries;
  /** "document review" */
  what: string;
  today: string;
  /** Whether the whole page's data is stale, which its own notice says */
  pageStale: boolean;
}

/** Says that a series has not updated while the others have. */
function SeriesAgeNotice({
  series,
  what,
  today,
  pageStale,
}: SeriesAgeNoticeProps) {
  if (pageStale || !isStale(series, today)) return null;
  const [date] = latest(series);
  return (
    <TemporaryNotice>
      Our newest {what} time is from {formatDate(date)},{" "}
      {daysBetween(date, today)} days ago, so it may be out of date. See{" "}
      <Anchor
        href={NVC_TIMEFRAMES_URL}
        target="_blank"
        rel="noopener noreferrer"
      >
        today&rsquo;s time on NVC&rsquo;s website
      </Anchor>
      .
    </TemporaryNotice>
  );
}

/** What a range rests on, and how far it has held up (reviewRange). */
function RangeBasis({ range }: { range: ReviewRange }) {
  const [latestDate, latestDays] = range.latest;
  const { pace } = range;
  // within a week of each other, the two say the same
  const paceApart =
    pace !== null && Math.abs(daysBetween(range.queueDate, pace.date)) > 7;
  return (
    <>
      NVC&rsquo;s newest review time was {latestDays} days, on{" "}
      {formatDate(latestDate)}. If it stays the same, NVC would reach them
      around {formatDate(range.queueDate)}.
      {pace !== null && paceApart && (
        <>
          {" "}
          But its queue has been{" "}
          {pace.date > range.queueDate ? "growing" : "shrinking"}. From{" "}
          {formatDate(pace.from[0])} to {formatDate(latestDate)}, it moved from
          documents submitted on {formatDate(front(pace.from))} to documents
          submitted on {formatDate(front(range.latest))}:{" "}
          {daysBetween(front(pace.from), front(range.latest))} days of documents
          in {daysBetween(pace.from[0], latestDate)} days. At that speed, it
          would reach them around {formatDate(pace.date)}.
        </>
      )}
      {range.burstDays !== null && (
        <>
          {" "}
          Lately NVC has moved in bursts and pauses, so the range also goes up
          to its longest review time of the last six weeks: {
            range.burstDays
          }{" "}
          days.
        </>
      )}{" "}
      {range.gap !== null ? (
        <>
          We have no data from NVC&rsquo;s page between{" "}
          {formatDate(range.gap[0])} and {formatDate(range.gap[1])}, so we
          cannot tell if NVC moved steadily or in bursts and pauses, as it did
          in June 2026.
        </>
      ) : range.growing ? (
        <>
          We tested this method on NVC&rsquo;s timeframes since November 2020:
          more than 9 reviews in 10 fell inside the range. But when the queue
          was growing, as it is now, only about 4 in 5 did, and the rest came
          sooner.
        </>
      ) : (
        <>
          We tested this method on NVC&rsquo;s timeframes since November 2020:
          more than 9 reviews in 10 fell inside the range.
        </>
      )}
    </>
  );
}

/** The day NVC has reached, which visitors compare their own with: bold, and
 * never split over two lines */
function FrontDate({ reading }: { reading: ReturnType<typeof latest> }) {
  return (
    <Text span fw={700} inherit style={{ whiteSpace: "nowrap" }}>
      {formatDate(front(reading))}
    </Text>
  );
}

/** When NVC will most likely review documents submitted today (reviewRange),
 * and what that rests on. While the queue has stalled there is no pace to go
 * by, so it is only the day the current wait would end, "or later". */
function reviewEstimate(
  series: NvcSeries,
  today: string,
): { when: string; basis: ComponentChildren; gap: boolean } | null {
  const [reviewDate, reviewDays] = latest(series);
  const stall = getStall(series);
  if (stall !== null)
    // The current wait is the least the documents can take while NVC stays
    // put, and it grows every week NVC does.
    return {
      when: `${formatShortDate(addDays(today, reviewDays))} or later`,
      basis: (
        <>
          NVC&rsquo;s newest review time was {reviewDays} days, on{" "}
          {formatDate(reviewDate)}. But since {formatDate(stall.from[0])} it has
          not moved past documents submitted around{" "}
          {formatDate(front(stall.to))}. So documents submitted today will take
          at least {reviewDays} days.
        </>
      ),
      gap: false,
    };
  const range = reviewRange(series, today);
  if (range === null) return null;
  return {
    // The range can start before today, by when NVC may or may not have
    // reached documents submitted a while ago: no bound shown is before today.
    when:
      range.lower < today
        ? `by ${formatShortDate(range.upper)}`
        : formatDateRange({ low: range.lower, high: range.upper }),
    basis: <RangeBasis range={range} />,
    gap: range.gap !== null,
  };
}

/** In the words people search with: "NVC timeframes" (State's own name for
 * these numbers) and "NVC processing times" far more often than "wait times"
 * (Search Console, Oct. 2026), and NVC's full name, which some search for
 * instead */
const TITLE = "NVC timeframes: National Visa Center processing times";

function Nvc({ data }: Props) {
  const today = useToday();
  const latestDate = getLatestDate(data);
  const ageDays = daysBetween(latestDate, today);
  const stale = ageDays > MAX_AGE_DAYS;
  // the review series' own notice says when it alone is stale
  const reviewStale = stale || isStale(data.review, today);
  const review = latest(data.review);
  const creation = latest(data.creation);
  const inquiry = latest(data.inquiry);
  const [reviewDate, reviewDays] = review;
  const [creationDate, creationDays] = creation;
  const [inquiryDate, inquiryDays] = inquiry;
  const estimate = reviewStale ? null : reviewEstimate(data.review, today);
  const queues: Queue[] = [
    {
      label: "Document review",
      series: data.review,
      at: "documents submitted",
      now: "Documents submitted now",
    },
    {
      label: "Case creation",
      series: data.creation,
      at: "cases that USCIS sent",
      now: "Cases that USCIS sends now",
    },
    {
      label: "Answer to a question",
      series: data.inquiry,
      at: "questions sent",
      now: "Questions sent now",
    },
  ];
  const description =
    reviewDate === creationDate && reviewDate === inquiryDate
      ? `On ${formatDate(
          reviewDate,
        )}, the National Visa Center was taking ${reviewDays} days to review documents, ${creationDays} days to create cases and ${inquiryDays} days to answer inquiries.`
      : `The National Visa Center was taking ${reviewDays} days to review documents on ${formatDate(
          reviewDate,
        )}, ${creationDays} days to create cases on ${formatDate(
          creationDate,
        )} and ${inquiryDays} days to answer inquiries on ${formatDate(
          inquiryDate,
        )}.`;

  return (
    <Stack gap="xl">
      <Head
        title={TITLE}
        description={description}
        path="/nvc"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "Dataset",
            name: "NVC timeframes",
            url: "https://visawhen.com/nvc",
            distribution: {
              "@type": "DataDownload",
              // the file itself: the github.com/.../blob/ page is HTML
              contentUrl:
                "https://raw.githubusercontent.com/underyx/visawhen/main/data/nvc/data.json",
              encodingFormat: "application/json",
              uploadDate: latestDate,
              requiresSubscription: false,
            },
            dateModified: latestDate,
            description:
              "Weekly National Visa Center timeframes for case creation, document review and inquiry responses, since November 2020.",
            accessMode: "chartOnVisual",
            creator: CREATOR,
            inLanguage: "en",
            isBasedOn: NVC_TIMEFRAMES_URL,
            license: LICENSE_URL,
            temporalCoverage: "2020-11/..",
          } satisfies WithContext<Dataset>,
        ]}
      />
      <Stack gap="lg">
        <Stack gap="xs">
          <Title order={1}>NVC timeframes</Title>
          <Text size="lg">
            How long the National Visa Center takes, on {formatDate(latestDate)}
          </Text>
        </Stack>
        {stale && (
          <TemporaryNotice>
            Our newest data is from {formatDate(latestDate)}, {ageDays} days
            ago, but NVC usually updates every week, so it may be faster or
            slower now. See{" "}
            <Anchor
              href={NVC_TIMEFRAMES_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              today&rsquo;s times on NVC&rsquo;s website
            </Anchor>
            .
          </TemporaryNotice>
        )}
        <Stack gap="sm">
          <Sign
            foot={
              estimate !== null && (
                <>
                  If you submit documents today, NVC will most likely review
                  them <strong>{estimate.when}</strong>.
                </>
              )
            }
          >
            <Stats plain>
              {queues.map((queue) => (
                <QueueStat
                  key={queue.label}
                  queue={queue}
                  latestDate={latestDate}
                />
              ))}
            </Stats>
          </Sign>
          <StallNotice queues={queues} />
          {estimate !== null && (
            <MoreDetails label="How we worked this out">
              {estimate.gap && (
                <Text size="sm">
                  This range is less exact than usual, because some data is
                  missing.
                </Text>
              )}
              <Text size="sm">{estimate.basis}</Text>
            </MoreDetails>
          )}
        </Stack>
        <Stack gap="xs" className="vw-rows">
          <PolicyNews page="/nvc" />
          <NvcAudience />
        </Stack>
      </Stack>
      <Stack gap="sm">
        <TimelineLink />
        <DiscordUpdates when="when NVC posts new times" />
      </Stack>
      <Stack gap="sm">
        <Title order={2}>Document review</Title>
        <Text>
          NVC is now reviewing documents submitted on{" "}
          <FrontDate reading={review} />. Your wait starts when you last submit
          documents on <CeacLink />.
        </Text>
        <SeriesAgeNotice
          series={data.review}
          what="document review"
          today={today}
          pageStale={stale}
        />
        <NvcChart id="review" series={data.review} />
      </Stack>
      <Stack gap="sm">
        <Title order={2}>Case creation</Title>
        <Text>
          NVC is now creating cases that USCIS sent on{" "}
          <FrontDate reading={creation} />. Your wait starts when{" "}
          <Anchor
            href="https://egov.uscis.gov/casestatus/landing.do"
            target="_blank"
            rel="noopener noreferrer"
          >
            USCIS Case Status
          </Anchor>{" "}
          says{" "}
          <Text span fs="italic">
            &lsquo;Case Was Sent To The Department of State&rsquo;
          </Text>
          . This can be a few weeks after USCIS approves the case.
        </Text>
        <SeriesAgeNotice
          series={data.creation}
          what="case creation"
          today={today}
          pageStale={stale}
        />
        <NvcChart id="creation" series={data.creation} />
      </Stack>
      <Stack gap="sm">
        <Title order={2}>Answer to a question</Title>
        <Text>
          NVC is now answering questions sent on <FrontDate reading={inquiry} />{" "}
          through{" "}
          <Anchor
            target="_blank"
            rel="noopener noreferrer"
            href="https://travel.state.gov/content/travel/en/us-visas/visa-information-resources/ask-nvc.html"
          >
            NVC&rsquo;s public inquiry form
          </Anchor>
          .
        </Text>
        <SeriesAgeNotice
          series={data.inquiry}
          what="inquiry response"
          today={today}
          pageStale={stale}
        />
        <NvcChart id="inquiry" series={data.inquiry} />
      </Stack>
    </Stack>
  );
}
