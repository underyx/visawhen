import { sortBy } from "../../../components/sortBy";
import {
  getAllPosts,
  getAllVisaClasses,
  getIvSchedule,
  getIvScheduleAsOf,
  getIvScheduleSource,
  getPost,
  getPostActivity,
  getRecentIssuancesByClass,
  getRecentWindow,
  getVisaClassSlugsForPost,
  type RecentVisaClassIssuancesRow,
  type RecentWindow,
  type VisaClassRow,
} from "../../../api/consulates";
import { checkPolicies } from "../../../api/policy";
import {
  applicantCountry,
  CLASS_APPLICANT_COUNTRIES,
  countToolClassIssuances,
  describeInactivity,
  describeIvPostElsewhere,
  FEW_IMMIGRANT_VISAS,
  formatCount,
  formatMonth,
  formatMonthlyRate,
  formatShortIvMonth,
  IV_CATEGORIES,
  IV_POSTS_ELSEWHERE,
  type IvSchedule,
  monthsBehind,
  NVC_NONIMMIGRANT_CLASSES,
  summarizeInactivity,
  summarizeIvPostElsewhere,
} from "../../../components/consulates";
import TimelineLink from "../../../components/TimelineLink";
import ConsulateAudience from "../../../components/ConsulateAudience";
import DiscordUpdates from "../../../components/DiscordUpdates";
import IvScheduleCard, {
  describeRelativeQueue,
  listsPostAsCurrent,
  showsSuspension,
} from "../../../components/IvScheduleCard";
import {
  CodeLabel,
  ListItem,
  ListRow,
  ListRows,
  RowFigure,
} from "../../../components/ListRow";
import { PolicyNews, PolicyNotices } from "../../../components/PolicyBanner";
import { breadcrumbs } from "../../../components/structuredData";
import {
  hasEnded,
  issuanceSuspensionFor,
  overridesUpdate,
  scheduleOverrideFor,
} from "../../../components/policy";
import {
  formatDate,
  formatMonthRange,
  formatShortDate,
} from "../../../components/dates";
import { POST_COUNTRIES } from "../../../api/searchTerms";
import { Alert, BackLink, Stack, Text, Title } from "../../../components/ui";
import { Head, useToday } from "../../context";
import type { Page } from "../../render";
import { SearchBox } from "../../../components/SearchBox";

interface Props {
  postSlug: string;
  postName: string;
  /** "Canada" */
  country: string | null;
  visaClasses: VisaClassRow[];
  availableVisaClasses: string[];
  /** Visas issued per class in the last 12 months of the data */
  recentIssuances: RecentVisaClassIssuancesRow[];
  recentWindow: RecentWindow;
  /** The date of State's newest IV Scheduling Status Tool update we have */
  ivScheduleAsOf: string;
  /** The post's line in it, or null when it does not list the post */
  ivSchedule: IvSchedule | null;
  /** The tool's address */
  ivScheduleSource: string;
  /** That the post has issued no immigrant visas, or no visas, for a year,
   * if it has not (see describeInactivity) */
  inactivity: string | null;
  /** The same as a phrase for the title (see summarizeInactivity) */
  inactivitySummary: string | null;
}

export async function pages(): Promise<Page[]> {
  const posts = await getAllPosts();
  checkPolicies({
    postSlugs: posts.map((row) => row.postSlug),
    countries: [
      ...posts.map(({ postSlug }) =>
        applicantCountry(POST_COUNTRIES[postSlug] ?? null, postSlug),
      ),
      ...Object.values(CLASS_APPLICANT_COUNTRIES).flatMap((classes) =>
        Object.values(classes ?? {}),
      ),
    ].filter((country): country is string => country !== null),
    visaClassSlugs: (await getAllVisaClasses()).map(
      ({ visaClassSlug }) => visaClassSlug,
    ),
  });
  return posts.map(({ postSlug }) => ({
    path: `/consulates/${postSlug}`,
    render: async () => <Post {...await getProps(postSlug)} />,
  }));
}

async function getProps(postSlug: string): Promise<Props> {
  const postInfo = await getPost(postSlug);
  if (postInfo === undefined) throw new Error(`No post ${postSlug}`);
  const recentWindow = await getRecentWindow();
  const ivSchedule = await getIvSchedule(postSlug);
  const inactivityInput = {
    postName: postInfo.post,
    activity: await getPostActivity(postSlug),
    dataStart: recentWindow.first,
    dataEnd: recentWindow.to,
    immigrant: true,
    listedInTool: ivSchedule !== null,
  };

  return {
    postSlug,
    postName: postInfo.post,
    country: POST_COUNTRIES[postSlug] ?? null,
    visaClasses: await getAllVisaClasses(),
    availableVisaClasses: await getVisaClassSlugsForPost(postSlug),
    recentIssuances: await getRecentIssuancesByClass(postSlug),
    recentWindow,
    ivScheduleAsOf: await getIvScheduleAsOf(),
    ivSchedule,
    ivScheduleSource: await getIvScheduleSource(),
    inactivity: describeInactivity(inactivityInput),
    inactivitySummary: summarizeInactivity(inactivityInput),
  };
}

function sortItems(
  visaClasses: VisaClassRow[],
  recentMap: Map<string, number>,
): VisaClassRow[] {
  return sortBy(
    visaClasses,
    ({ visaClassSlug }) => -(recentMap.get(visaClassSlug) ?? -1),
    ({ visaClass }) => visaClass,
  );
}

function Post({
  postSlug,
  postName,
  country,
  visaClasses,
  availableVisaClasses,
  recentIssuances,
  recentWindow,
  ivScheduleAsOf,
  ivSchedule,
  ivScheduleSource,
  inactivity,
  inactivitySummary,
}: Props) {
  const recentMap = new Map(
    recentIssuances.map((row) => [row.visaClassSlug, row.issuances]),
  );
  // The classes the post has a page for, and those it never issued, which
  // have none: they are listed, collapsed, as text rather than as links
  const available = new Set(availableVisaClasses);
  const [issuedVisas, neverIssuedVisas] = [true, false].map((issued) =>
    sortItems(visaClasses, recentMap).filter(
      ({ visaClassSlug }) => available.has(visaClassSlug) === issued,
    ),
  );

  // The immigrant classes, and the K visas, whose holders come to settle too,
  // before the temporary ones: a post issues far more of the latter, so by
  // count alone crew and tourist visas led the list.
  const isSettled = ({ visaClassSlug, visaType }: VisaClassRow) =>
    visaType === "IV" || NVC_NONIMMIGRANT_CLASSES.includes(visaClassSlug);
  const settled = issuedVisas.filter(isSettled);
  const temporary = issuedVisas.filter((row) => !isSettled(row));
  const classRows = (rows: VisaClassRow[]) => (
    <ListRows limit={`Show all ${rows.length} visa classes`}>
      {rows.map(({ visaClass, visaClassSlug, description }) => (
        <ListRow
          key={visaClassSlug}
          href={`/consulates/${postSlug}/${visaClassSlug}`}
          figure={
            <RowFigure
              value={formatMonthlyRate(
                (recentMap.get(visaClassSlug) ?? 0) / 12,
              )}
            />
          }
          label={<CodeLabel code={visaClass} name={description} />}
        />
      ))}
    </ListRows>
  );

  // Posts State lists with a month for immediate relatives are titled by
  // their interview queue; the rest keep the issuance title. The post itself
  // is called current only when every category State lists is. Where a
  // policy means the month is no queue, such as a pause of visa services,
  // the policy takes the title and description instead, with its end date if
  // it has one, since the page may still be served after it. Next, a post
  // that looks closed (see describeInactivity) is titled by that, since
  // State's tool can list a post that issues nothing as current; then one
  // whose country State's list of immigrant visa posts sends elsewhere
  // (IV_POSTS_ELSEWHERE), by where it sends it. Next, where most applicants
  // are nationals whose visas are suspended, that takes the title, since NVC
  // scheduling their interviews does not mean a visa can be issued; but only
  // at a post that processes immigrant visas (showsSuspension): Caracas and
  // Kabul have issued none for years. Last, a post listed as current that
  // issued fewer than FEW_IMMIGRANT_VISAS of the visas the tool covers is
  // titled by what it issued.
  const relativeCutoff = ivSchedule?.relative ?? null;
  const today = useToday();
  const scheduleOverride = scheduleOverrideFor(postSlug, ivScheduleAsOf, today);
  const consulate = {
    postSlug,
    country: applicantCountry(country, postSlug),
  };
  const elsewhere = IV_POSTS_ELSEWHERE[postSlug];
  const suspension = showsSuspension({
    schedule: ivSchedule,
    inactive: inactivity !== null,
    elsewhere,
  })
    ? issuanceSuspensionFor(consulate.country, today)
    : null;
  // The card shows its suspension slip only while no pause overrides the
  // months (IvScheduleCard); the "Dual nationals" chip goes with the slip.
  const overridden =
    scheduleOverride !== null &&
    overridesUpdate(scheduleOverride, ivScheduleAsOf, today);
  // Whether the card shows months, which the subtitle dates: decided as the
  // card decides (overridden), so the two never disagree.
  const showsMonths =
    !overridden &&
    ivSchedule !== null &&
    IV_CATEGORIES.some((category) => ivSchedule[category] !== null);
  const recentToolIssued = countToolClassIssuances(recentIssuances);
  const issuedDescription = `How many visas ${postName} issued every month ${
    availableVisaClasses.length === 1
      ? "in one visa class"
      : `in each of ${availableVisaClasses.length} visa classes`
  }, from State Department statistics through ${formatMonth(recentWindow.to)}.`;
  const elsewhereDescription =
    elsewhere === undefined
      ? ""
      : `${describeIvPostElsewhere(postName, elsewhere)} `;
  let title: string;
  let description: string;
  if (scheduleOverride !== null) {
    const ends =
      scheduleOverride.end === null
        ? null
        : `${
            hasEnded(scheduleOverride, null) ? "ended" : "ends"
          } ${formatShortDate(scheduleOverride.end)}`;
    title = `${postName}: ${scheduleOverride.title}${
      ends === null ? "" : ` (${ends})`
    }`;
    description = `${postName}: ${scheduleOverride.title} (${
      scheduleOverride.status === "official"
        ? "State Department notice"
        : "reported; no State Department notice"
    }${ends === null ? "" : `, ${ends}`}, last checked ${formatShortDate(
      scheduleOverride.lastChecked,
    )}). ${elsewhereDescription}${issuedDescription}`;
  } else if (inactivity !== null && inactivitySummary !== null) {
    title = `${postName}: ${inactivitySummary}`;
    description = `${inactivity} ${elsewhereDescription}${issuedDescription}`;
  } else if (elsewhere !== undefined) {
    title = summarizeIvPostElsewhere(postName, elsewhere);
    description = `${elsewhereDescription}${issuedDescription}`;
  } else if (suspension !== null && consulate.country !== null) {
    title = `${postName}: immigrant visas suspended for nationals of ${consulate.country}`;
    description = `Most immigrant visa applicants at ${postName} are nationals of ${
      consulate.country
    }, whose immigrant visas are suspended: ${suspension.title} (${
      suspension.status === "official"
        ? "State Department notice"
        : "reported; no State Department notice"
    }, last checked ${formatShortDate(
      suspension.lastChecked,
    )}). ${issuedDescription}`;
  } else if (
    ivSchedule !== null &&
    relativeCutoff !== null &&
    monthsBehind(ivSchedule.asOf, relativeCutoff) <= 0 &&
    recentToolIssued < FEW_IMMIGRANT_VISAS
  ) {
    // State lists immediate relatives as current at a post that issues
    // almost none of the visas its tool covers: the data, not "current",
    // takes the title.
    const issued = `${
      recentToolIssued === 0 ? "no" : formatCount(recentToolIssued)
    } family or employment immigrant ${
      recentToolIssued === 1 ? "visa" : "visas"
    } issued`;
    title = `${postName}: ${issued}, ${formatMonth(
      recentWindow.from,
    )} to ${formatMonth(recentWindow.to)}`;
    description = `${postName} issued ${
      recentToolIssued === 0 ? "no" : `only ${formatCount(recentToolIssued)}`
    } family or employment immigrant ${
      recentToolIssued === 1 ? "visa" : "visas"
    } from ${formatMonth(recentWindow.from)} to ${formatMonth(
      recentWindow.to,
    )}, though State’s interview-scheduling tool lists it as current. ${issuedDescription}`;
  } else {
    title =
      ivSchedule === null || relativeCutoff === null
        ? `${postName} visas issued by class`
        : // Not a wait: the month is the one "for which NVC is scheduling
          // most interviews", in State's words, and it can move backwards.
          `${postName} immigrant visa interview scheduling: ${
            monthsBehind(ivSchedule.asOf, relativeCutoff) > 0
              ? `mostly ${formatShortIvMonth(relativeCutoff)} cases`
              : listsPostAsCurrent(ivSchedule)
                ? "listed as current"
                : "immediate relatives listed as current"
          }`;
    description =
      describeRelativeQueue(postName, ivSchedule) ?? issuedDescription;
  }

  return (
    <Stack gap="xl">
      <Head
        title={title}
        description={description}
        path={`/consulates/${postSlug}`}
        jsonLd={[
          breadcrumbs([
            { name: "Consulates", path: "/consulates" },
            { name: postName, path: `/consulates/${postSlug}` },
          ]),
        ]}
      />
      <Stack gap="lg">
        <Stack gap="xs">
          <BackLink href="/consulates">All consulates</BackLink>
          <Title order={1}>{postName}</Title>
          {/* The country alone: its other names (POST_COUNTRIES) are for the
              list's search box. The data's date only while the page shows
              interview months. */}
          <Text size="lg">
            {[
              consulate.country,
              showsMonths
                ? `Interview months on ${formatDate(ivScheduleAsOf)}`
                : "Visas issued",
            ]
              .filter((part) => part !== null)
              .join(". ")}
          </Text>
        </Stack>
        {inactivity !== null && (
          // role="note": a standing statement, which screen readers should not
          // announce on load as they would a role="alert"
          <Alert role="note">{inactivity}</Alert>
        )}
        <PolicyNotices consulate={consulate} />
        <IvScheduleCard
          postName={postName}
          asOf={ivScheduleAsOf}
          schedule={ivSchedule}
          source={ivScheduleSource}
          scheduleOverride={scheduleOverride ?? undefined}
          recentIssued={{
            count: recentToolIssued,
            from: recentWindow.from,
            to: recentWindow.to,
          }}
          elsewhere={elsewhere}
          inactive={inactivity !== null}
          suspension={
            suspension === null || consulate.country === null
              ? undefined
              : {
                  country: consulate.country,
                  applicants: "immigrant visa",
                }
          }
        />
        {/* The news and who the months are for come after the months, as on
            /nvc (Bence) */}
        <Stack gap="xs" className="vw-rows">
          <PolicyNews consulate={consulate} />
          <ConsulateAudience
            postSlug={postSlug}
            postName={postName}
            hasK1Page={available.has("k1")}
            suspended={suspension !== null && !overridden}
          />
        </Stack>
      </Stack>
      {showsMonths && (
        <Stack gap="sm">
          {relativeCutoff !== null && (
            <TimelineLink post={{ slug: postSlug, name: postName }} />
          )}
          <DiscordUpdates when="when consulates’ interview months change" />
        </Stack>
      )}
      <Stack gap="md">
        <Title order={2}>Visas issued at {postName}</Title>
        <SearchBox
          label="Find your visa class"
          placeholder="e.g. CR1 or spouse"
          noun={["visa class", "visa classes"]}
          hint="Try a class code such as CR1, or a word such as spouse."
        />
        <Text size="sm" c="dimmed">
          Average per month,{" "}
          {formatMonthRange(recentWindow.from, recentWindow.to)}
        </Text>
        {settled.length > 0 && (
          <Stack gap="sm" data-group>
            <Title order={3}>Immigrant and fianc&eacute;(e) visas</Title>
            {classRows(settled)}
          </Stack>
        )}
        {temporary.length > 0 && (
          <Stack gap="sm" data-group>
            <Title order={3}>Visitor, student, work and other visas</Title>
            {classRows(temporary)}
          </Stack>
        )}
        {neverIssuedVisas.length > 0 && (
          // Only when the search finds some of them. They have no page, so
          // they are text, not links.
          <Stack gap="sm" data-group data-search-only>
            <Title order={3}>
              Not issued here since {formatMonth(recentWindow.first)}
            </Title>
            <ListRows>
              {neverIssuedVisas.map(
                ({ visaClass, visaClassSlug, description }) => (
                  <ListItem
                    key={visaClassSlug}
                    label={<CodeLabel code={visaClass} name={description} />}
                  />
                ),
              )}
            </ListRows>
          </Stack>
        )}
      </Stack>
    </Stack>
  );
}
