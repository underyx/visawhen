import { Fragment } from "preact";
import { getTimelineData } from "../../api/timeline";
import { formatDate } from "../../components/dates";
import { ChevronLeftIcon } from "../../components/icons";
import { PolicyNews } from "../../components/PolicyBanner";
import { breadcrumbs } from "../../components/structuredData";
import type { TimelineData } from "../../components/timeline/data";
import { caseNote } from "../../components/timeline/estimateTimeline";
import { EMPTY_INPUTS } from "../../components/timeline/inputs";
import {
  type PathCase,
  PATHS,
  type PathSpec,
} from "../../components/timeline/paths";
import { formatBulletinMonth } from "../../components/visaBulletin";
import { getToday, Head, scriptUrls } from "../context";
import { escapeScript } from "../islands";
import { ChipRow, NoteChip } from "../../components/NoteChip";
import {
  type PlannerData,
  PlannerForm,
  PlannerSteps,
  To,
} from "../../components/Planner";
import classes from "../../components/Planner.module.css";
import { packProps } from "../props";
import type { Page } from "../render";
import { Button, Stack, Text, Title } from "../../components/ui";

// A path's timeline: its steps in order, each with when it will most likely
// land, from where the visitor says their case is. What the visitor enters
// lives only in the page's address, after the #, so that a filled-in
// timeline can be bookmarked: no cookie and no analytics (see
// TimelineInputs in components/timeline/inputs.ts).

export async function pages(): Promise<Page[]> {
  return PATHS.map((path) => ({
    path: `/timeline/${path.slug}`,
    render: async () => (
      <TimelinePage
        path={path}
        data={await getTimelineData(path, getToday())}
      />
    ),
  }));
}

/** The path's branches and exceptions as a "Special cases:" row of chips,
 * each opening its note (PathCase), or nothing for a path without one */
function TimelineCases({
  cases,
  data,
}: {
  cases: PathCase[];
  data: TimelineData;
}) {
  if (cases.length === 0) return null;
  return (
    <ChipRow lead="Special cases:">
      {cases.map((pathCase) => (
        <NoteChip key={pathCase.label} label={pathCase.label}>
          <Text size="sm">
            {caseNote(pathCase, data)}
            {pathCase.links !== undefined && pathCase.links.length > 0 && (
              <>
                {" See "}
                {pathCase.links.map(({ href, text }, index) => (
                  <Fragment key={href}>
                    {index > 0 && " and "}
                    <To href={href}>{text}</To>
                  </Fragment>
                ))}
                .
              </>
            )}
          </Text>
        </NoteChip>
      ))}
    </ChipRow>
  );
}

/** The script that redraws the planner, and what it needs */
function PlannerScript(props: PlannerData) {
  const [script, ...shared] = scriptUrls("planner");
  return (
    <>
      <script
        type="application/json"
        id="planner-data"
        dangerouslySetInnerHTML={{ __html: escapeScript(packProps(props)) }}
      />
      {shared.map((url) => (
        <link key={url} rel="modulepreload" href={url} />
      ))}
      <script type="module" async src={script} />
    </>
  );
}

function TimelinePage({ path, data }: { path: PathSpec; data: TimelineData }) {
  const today = getToday();
  const { slug } = path;
  const planner = { path, data, today, inputs: EMPTY_INPUTS };
  const sources = [
    data.quarterLabel !== "" ? `USCIS: ${data.quarterLabel}` : null,
    data.nvc !== null
      ? `NVC: ${formatDate(Object.keys(data.nvc.review).sort().reverse()[0])}`
      : null,
    data.ivAsOf !== null
      ? `consulate queues: ${formatDate(data.ivAsOf)}`
      : null,
    data.bulletin !== null
      ? `Visa Bulletin: ${formatBulletinMonth(data.bulletin.month)}`
      : null,
  ].filter((source): source is string => source !== null);

  return (
    <Stack gap="xl">
      <Head
        title={path.pageTitle}
        description={path.description}
        path={`/timeline/${slug}`}
        jsonLd={[
          breadcrumbs([
            { name: "Timelines", path: "/" },
            { name: path.title, path: `/timeline/${slug}` },
          ]),
        ]}
      />
      <Button
        href="/"
        leftSection={<ChevronLeftIcon />}
        style={{ alignSelf: "flex-start" }}
      >
        Change path
      </Button>
      <Stack gap="sm">
        <Title order={1}>{path.title}</Title>
        <Text size="lg">{path.who}</Text>
      </Stack>
      <div id="planner-form">
        <PlannerForm {...planner} />
      </div>
      <Stack gap="xs" className="vw-rows">
        <PolicyNews page={`/timeline/${slug}`} />
        <TimelineCases cases={path.cases} data={data} />
      </Stack>
      <div id="planner-steps">
        <PlannerSteps {...planner} />
      </div>
      <Text size="xs" c="dimmed" className={classes.footnote}>
        Newest numbers: {sources.join("; ")}. Your case can take longer: a
        request for evidence or a background check can add months.
      </Text>
      <PlannerScript slug={slug} data={data} today={today} />
    </Stack>
  );
}
