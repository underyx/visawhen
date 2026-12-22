import React from "react";
import { formatDateRange, formatShortDate } from "../components/dates";
import { WarningIcon } from "../components/icons";
import MoreDetails from "../components/MoreDetails";
import { NotShown, Stat, Stats } from "../components/Stats";
import type { BulletinCell, TimelineData } from "../components/timeline/data";
import { estimateTimeline } from "../components/timeline/estimateTimeline";
import type { TimelineInputs } from "../components/timeline/inputs";
import { type PathSpec, pathMilestones } from "../components/timeline/paths";
import { movementStat } from "../components/timeline/priorityDate";
import { formatDuration } from "../components/timeline/ranges";
import type { StageResult, TimelineResult } from "../components/timeline/stage";
import stamp from "../components/UscisStats.module.css";
import { formatCutoff } from "../components/visaBulletin";
import MonthInput from "./MonthInput";
import { NoteChip } from "./NoteChip";
import classes from "./Planner.module.css";
import { Alert, Anchor, Box, NativeSelect, Stack, Text, Title } from "./ui";

// The two parts of a timeline page that depend on where the visitor says
// their case is: the form with its result over it, and the path's steps, in
// order, each with when it will most likely land. The build renders both for
// a visitor who has said nothing, and client/planner.tsx renders them again
// on every answer. What is between them stays as built.

/** What client/planner.tsx needs, as JSON in the page */
export interface PlannerData {
  /** The path's slug */
  slug: string;
  data: TimelineData;
  /** The day the page was built for */
  today: string;
}

interface Props {
  path: PathSpec;
  data: TimelineData;
  today: string;
  inputs: TimelineInputs;
}

/** A link to a page of this site, or to an official one in a new tab */
export function To({
  href,
  children,
}: React.PropsWithChildren<{ href: string }>) {
  return href.startsWith("/") ? (
    <Anchor href={href}>{children}</Anchor>
  ) : (
    <Anchor href={href} target="_blank" rel="noopener">
      {children}
    </Anchor>
  );
}

/** The stamp's first line, short enough for one line on a phone, which the
 *  range line finishes: "Interview most likely:" + "May – Nov 2027" */
function stampLabel({ spec }: StageResult): string {
  switch (spec.kind) {
    case "uscis":
      return `${spec.form} decision most likely:`;
    case "nvc-creation":
      return "NVC case number most likely:";
    case "nvc-review":
      return "NVC review done most likely:";
    case "interview":
      return "Interview most likely:";
    default:
      return "Most likely:";
  }
}

type Total = NonNullable<TimelineResult["total"]>;

/** The estimate the stamp shows, or null when there is nothing to foretell:
 * no step can be timed, or the last timed step should be over by now and
 * its own line says what to do */
function stampTotal({ total }: TimelineResult, today: string): Total | null {
  if (total === null) return null;
  if (total.end !== null && total.end.high <= today) return null;
  return total;
}

function Stamp({
  total,
  reported,
}: {
  total: Total;
  /** Whether the visitor said where their case is */
  reported: boolean;
}) {
  return (
    <div className={stamp.estimate}>
      <div className={stamp.stamp}>
        <div className={stamp.stampLabel}>{stampLabel(total.stage)}</div>
        <div className={stamp.stampRange}>
          {total.end !== null
            ? formatDateRange(total.end)
            : `in ${formatDuration(total.days)}`}
        </div>
        {!reported && <div className={stamp.stampFoot}>if you start today</div>}
      </div>
    </div>
  );
}

/** The chosen line's cutoffs in the newest Visa Bulletin, in the stamp's
 * place. A path whose next step is the priority date has no stamp: the site
 * gives no arrival date for a priority date, because the line moves
 * unevenly (priorityDateStage), so without this a visitor who has chosen
 * their category and country would see no figure above the form. The boxes
 * say where the line stands and how it moved, not when the visitor's date
 * comes; the priority-date step below says what the two dates mean. */
function CutoffStrip({ cell }: { cell: BulletinCell }) {
  const movement = movementStat(cell);
  // one box per row on a phone: family lines often move two or three years
  // in a year, and "+2 years and 10 months" takes four lines in a third of
  // the width
  return (
    <Stats columns={3} phoneColumns={1}>
      <Stat
        label="Final Action Date"
        value={formatCutoff(cell.final)}
        line={cell.finalChange?.text ?? null}
        lineColor={cell.finalChange?.color}
      />
      <Stat
        label="Date for Filing"
        value={formatCutoff(cell.filing)}
        line={cell.filingChange?.text ?? null}
        lineColor={cell.filingChange?.color}
      />
      <Stat
        label="Final Action Date moved in 12 months"
        value={movement.value ?? <NotShown>{movement.notShown}</NotShown>}
        line={movement.line}
        lineColor={movement.lineColor}
      />
    </Stats>
  );
}

/** One step's text: its headline, warning, what happens and the numbers
 * behind it */
function StepBody({
  result,
  side = false,
}: {
  result: StageResult;
  /** A step filed alongside another: smaller */
  side?: boolean;
}) {
  const {
    spec,
    status,
    headline,
    warning,
    news,
    warningLabel,
    warningLink,
    line,
    basis,
  } = result;
  return (
    <>
      {status === "done" ? (
        <Text size="sm" fw={600} c="dimmed">
          Done
        </Text>
      ) : (
        headline !== "" && (
          <Text className={side ? classes.sideHeadline : classes.headline}>
            {headline}
          </Text>
        )
      )}
      {/* a step filed alongside another has its own line, but two strips in
          one step are too much */}
      {status === "current" && line !== undefined && !side && (
        <Box mt="sm">
          <Stats columns={2}>
            <Stat
              label="Cases waiting before yours"
              value={`${line.ahead.toLocaleString("en-US")}+`}
              line={`on ${formatShortDate(line.asOf)}`}
            />
            <Stat
              label="Cases decided each month"
              value={line.perMonth.toLocaleString("en-US")}
              line="last 12 months"
            />
          </Stats>
        </Box>
      )}
      {/* Our own reading of the numbers (a stall, old data) is a warning
          chip that opens the text, as /nvc's "stalled" chip is: the
          headline already carries the figure it qualifies. A warning
          about the visitor's own case stays open. */}
      {status !== "done" &&
        warning !== null &&
        (news && warningLabel !== null ? (
          <Box mt="xs">
            <NoteChip
              label={warningLabel}
              icon={<WarningIcon />}
              tone="warning"
              title={warningLabel}
            >
              <Text size="sm">{warning}</Text>
            </NoteChip>
          </Box>
        ) : (
          <Alert color="yellow" role="note" mt="xs">
            {warning}
            {warningLink !== undefined && (
              <>
                {" See "}
                <To href={warningLink.href}>{warningLink.text}</To>.
              </>
            )}
          </Alert>
        ))}
      {status !== "done" && (
        <Text size="sm" className={classes.what} mt="xs">
          {spec.what}
          {spec.href !== null && spec.hrefText !== undefined && (
            <>
              {" See "}
              <To href={spec.href}>{spec.hrefText}</To>.
            </>
          )}
        </Text>
      )}
      {status !== "done" && basis.length > 0 && (
        <MoreDetails label="How we worked this out">
          {basis.map((sentence) => (
            <Text size="sm" key={sentence}>
              {sentence}
            </Text>
          ))}
        </MoreDetails>
      )}
    </>
  );
}

function Step({
  result,
  side,
}: {
  result: StageResult;
  /** The steps filed alongside this one */
  side: StageResult[];
}) {
  const { spec, status } = result;
  const className = [
    classes.step,
    status === "done" ? classes.done : "",
    status === "current" ? classes.current : "",
  ]
    .filter((name) => name !== "")
    .join(" ");
  return (
    <li className={className}>
      <Title order={2} className={classes.name}>
        {spec.name}
      </Title>
      <StepBody result={result} />
      {side.length > 0 && (
        <ul className={classes.side}>
          {side.map((sideResult) => (
            <li key={sideResult.spec.id}>
              <Title order={3} size="h5">
                {sideResult.spec.name}
              </Title>
              <StepBody result={sideResult} side />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** The office page's verdict on the chosen office, as one claim under the
 * office list: the method and the reasons for no verdict are on the
 * office's page, one tap away */
function officeVerdict(
  office: NonNullable<TimelineData["offices"]>[number],
  form: string,
): string {
  const base =
    form === "N-400" ? "the country as a whole" : "all field offices together";
  switch (office.verdict) {
    case "longer":
      return `${office.name}’s backlog would take clearly longer to clear than ${base}’s: plan for the later end of each range.`;
    case "shorter":
      return `${office.name}’s backlog would take clearly less time to clear than ${base}’s: your wait may be at the earlier end of each range.`;
    case "close":
      return `${office.name}’s backlog would take about as long to clear as ${base}’s.`;
    default:
      return `No verdict on ${office.name} this quarter.`;
  }
}

/** The form, under the numbers its answers give */
export function PlannerForm({
  path,
  data,
  today,
  inputs,
  set,
}: Props & { set?: (patch: Partial<TimelineInputs>) => void }) {
  const milestones = pathMilestones(path);
  const milestone = milestones.find(({ id }) => id === inputs.milestone);
  const result = estimateTimeline(path, data, inputs, today);
  const reported = result.stages.some(({ status }) => status !== "ahead");
  const stamped = stampTotal(result, today);
  // the Visa Bulletin line the visitor chose, on a path that asks for one
  const cell = path.inputs.includes("bulletin")
    ? data.bulletin?.cells[inputs.category]?.[inputs.area]
    : undefined;
  const office = data.offices?.find((option) => option.slug === inputs.office);
  const officeFormSlug = path.officeForm?.form.toLowerCase();
  return (
    <Stack gap="xl">
      {/* The stamp comes before the form (numbers first, as on /nvc): on
          a phone it was under 3-6 inputs, and off the first screen once a
          date was picked. "If you start today" says the inputs under it
          refine it. */}
      {stamped !== null ? (
        <Stamp total={stamped} reported={reported} />
      ) : (
        cell !== undefined && <CutoffStrip cell={cell} />
      )}
      <form
        className={classes.inputs}
        onSubmit={(event) => event.preventDefault()}
      >
        <NativeSelect
          className={classes.wide}
          name="milestone"
          label="Where is your case?"
          value={inputs.milestone}
          onChange={(event) =>
            set?.({ milestone: event.currentTarget.value, date: "" })
          }
          data={[
            { value: "", label: "Not started yet, or not sure" },
            ...milestones.map(({ id, label }) => ({ value: id, label })),
          ]}
        />
        {milestone !== undefined && (
          <MonthInput
            key={milestone.id}
            label={milestone.dateLabel}
            value={inputs.date}
            onChange={(date) => set?.({ date })}
            today={today}
          />
        )}
        {path.inputs.includes("consulate") && data.posts !== null && (
          <NativeSelect
            name="post"
            label="Your consulate"
            value={inputs.post}
            onChange={(event) => set?.({ post: event.currentTarget.value })}
            data={[
              { value: "", label: "Choose your consulate" },
              ...data.posts.map(({ slug: postSlug, name, country }) => ({
                value: postSlug,
                label: country === null ? name : `${name}, ${country}`,
              })),
            ]}
          />
        )}
        {path.inputs.includes("bulletin") && data.bulletin !== null && (
          <>
            <NativeSelect
              name="category"
              label="Your category"
              value={inputs.category}
              onChange={(event) =>
                set?.({ category: event.currentTarget.value })
              }
              data={[
                { value: "", label: "Choose your category" },
                ...data.bulletin.categories.map(({ key, name, who }) => ({
                  value: key,
                  label: `${name}: ${who}`,
                })),
              ]}
            />
            <NativeSelect
              name="area"
              label="Your country of birth"
              value={inputs.area}
              onChange={(event) => set?.({ area: event.currentTarget.value })}
              data={[
                { value: "", label: "Choose your country of birth" },
                ...data.bulletin.areas.map(({ key, name }) => ({
                  value: key,
                  label: name,
                })),
              ]}
            />
            <MonthInput
              label="Your priority date"
              value={inputs.priorityDate}
              onChange={(priorityDate) => set?.({ priorityDate })}
              today={today}
            />
          </>
        )}
        {path.inputs.includes("office") && data.offices !== null && (
          // the office page's verdict on the chosen office sits under the
          // list, as its description
          <NativeSelect
            name="office"
            label="Your USCIS field office"
            value={inputs.office}
            onChange={(event) => set?.({ office: event.currentTarget.value })}
            data={[
              { value: "", label: "Not sure" },
              ...data.offices.map(({ slug: officeSlug, name }) => ({
                value: officeSlug,
                label: name,
              })),
            ]}
            description={
              office !== undefined &&
              path.officeForm !== undefined && (
                <>
                  {officeVerdict(office, path.officeForm.form)}{" "}
                  <To href={`/uscis/${officeFormSlug}/${office.slug}`}>
                    See the office’s numbers
                  </To>
                  .
                </>
              )
            }
          />
        )}
        {/* The answers live in the page's address (Bence's ask in PR
            #444): one line keeps that findable. */}
        <Text size="xs" c="dimmed" className={classes.wide}>
          Bookmark this page to keep your answers.
        </Text>
      </form>
    </Stack>
  );
}

/** The path's steps */
export function PlannerSteps({ path, data, today, inputs }: Props) {
  const { stages } = estimateTimeline(path, data, inputs, today);
  return (
    <ol className={classes.steps}>
      {stages
        .filter(({ spec }) => spec.parallelTo === undefined)
        .map((stage) => (
          <Step
            key={stage.spec.id}
            result={stage}
            side={stages.filter(
              ({ spec }) => spec.parallelTo === stage.spec.id,
            )}
          />
        ))}
    </ol>
  );
}
