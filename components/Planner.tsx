import type { ComponentProps, RenderableProps } from "preact";
import { useState } from "preact/hooks";
import { daysBetween, formatDateRange, formatShortDate } from "./dates";
import { LocateIcon } from "./icons";
import MoreDetails from "./MoreDetails";
import { Sign, SignAnswer } from "./Sign";
import { Stat, Stats } from "./Stats";
import TemporaryNotice from "./TemporaryNotice";
import type { AreaMap, Position } from "./timeline/areas";
import type { BulletinCell, TimelineData } from "./timeline/data";
import { estimateTimeline } from "./timeline/estimateTimeline";
import type { TimelineInputs } from "./timeline/inputs";
import {
  loadCountries,
  loadOffices,
  locate,
  locateAppointment,
  type Located,
  locateOffice,
  locatePost,
} from "./timeline/locate";
import { type PathSpec, pathMilestones } from "./timeline/paths";
import { movementStat } from "./timeline/priorityDate";
import { type DateRange, formatDuration } from "./timeline/ranges";
import type { StageResult, TimelineResult } from "./timeline/stage";
import { formatBulletinMonth, formatCutoff } from "./visaBulletin";
import MonthInput from "./MonthInput";
import classes from "./Planner.module.css";
import {
  Alert,
  Anchor,
  IconButton,
  NativeSelect,
  OneOf,
  Stack,
  Text,
  Title,
} from "./ui";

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
export function To({ href, children }: RenderableProps<{ href: string }>) {
  return href.startsWith("/") ? (
    <Anchor href={href}>{children}</Anchor>
  ) : (
    <Anchor href={href} target="_blank" rel="noopener">
      {children}
    </Anchor>
  );
}

/** What the sign's dates are of, "USCIS will most likely decide your I-485" */
function answerOf({ spec }: StageResult): string {
  switch (spec.kind) {
    case "uscis":
      return `USCIS will most likely decide your ${spec.form}`;
    case "nvc-creation":
      return "NVC will most likely create your case";
    case "nvc-review":
      return "NVC will most likely accept your documents";
    case "interview":
      return "your interview will most likely be";
    case "appointment":
      return "your visa appointment will most likely be";
    default:
      return "this will most likely be done";
  }
}

type Total = NonNullable<TimelineResult["total"]>;

/** The estimate the sign shows, or null when there is nothing to foretell:
 * no step can be timed, or the last timed step should be over by now and
 * its own line says what to do */
function signTotal({ total }: TimelineResult, today: string): Total | null {
  if (total === null) return null;
  if (total.end !== null && total.end.high <= today) return null;
  return total;
}

function TimelineSign({
  total,
  reported,
  choosePost,
}: {
  total: Total;
  /** Whether the visitor said where their case is */
  reported: boolean;
  /** What to say when the interview is next, and needs a consulate */
  choosePost: string | null;
}) {
  const answer = answerOf(total.stage);
  const foot = [
    !reported && total.end !== null
      ? `${formatDuration(total.days)} from now.`
      : null,
    choosePost,
  ].filter((part) => part !== null);
  return (
    <Sign
      lead={
        reported
          ? `${answer[0].toUpperCase()}${answer.slice(1)}:`
          : `If you start today, ${answer}:`
      }
      foot={foot.length === 0 ? null : foot.join(" ")}
    >
      <SignAnswer>
        {total.end !== null
          ? formatDateRange(total.end)
          : `in ${formatDuration(total.days)}`}
      </SignAnswer>
    </Sign>
  );
}

/** The chosen line's cutoffs in the newest Visa Bulletin, as the sign of a
 * path whose next step is the priority date: the site gives no arrival date
 * for one, because the line moves unevenly (priorityDateStage). */
function CutoffSign({ cell, month }: { cell: BulletinCell; month: string }) {
  const movement = movementStat(cell);
  return (
    <Sign lead={`${formatBulletinMonth(month)} Visa Bulletin`}>
      <Stats plain>
        <Stat
          label="Final Action Date"
          value={formatCutoff(cell.final)}
          line={cell.finalChange?.text ?? null}
        />
        <Stat
          label="Date for Filing"
          value={formatCutoff(cell.filing)}
          line={cell.filingChange?.text ?? null}
        />
        <Stat
          label="Moved in 1 year"
          value={movement.value}
          line={[movement.notShown, movement.line]
            .filter((part) => part !== null)
            .join(" ")}
        />
      </Stats>
    </Sign>
  );
}

/** The time the bars of the steps cover: from today to the last date */
interface Scale {
  from: string;
  to: string;
}

/** The part of a scale a date is at, in percent */
function at({ from, to }: Scale, date: string): number {
  const part = daysBetween(from, date) / daysBetween(from, to);
  return Math.round(Math.min(1, Math.max(0, part)) * 1000) / 10;
}

/** The January firsts of a scale: all, or every second or third of many. One
 * near the bar's end has its year on its left (`atEnd`), where the year
 * before may leave no room for it: it is left out then. */
function years(scale: Scale): { year: number; left: number; atEnd: boolean }[] {
  const first = Number(scale.from.slice(0, 4)) + 1;
  const last = Number(scale.to.slice(0, 4));
  const every = Math.ceil((last - first + 1) / 5);
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => {
    const left = at(scale, `${first + index}-01-01`);
    return { year: first + index, left, atEnd: left > 85 };
  })
    .filter((_, index) => index % every === 0)
    .filter(
      ({ left, atEnd }, index, all) =>
        !atEnd || index === 0 || left - all[index - 1].left > 30,
    );
}

/** The scale of a path's steps, or null when fewer than two have dates to
 * compare */
function stepsScale(stages: StageResult[], today: string): Scale | null {
  const ends = stages
    .filter(({ spec }) => spec.parallelTo === undefined)
    .flatMap((stage) =>
      hasBar(stage, today) && stage.end !== null ? [stage.end.high] : [],
    )
    .sort();
  return ends.length < 2 ? null : { from: today, to: ends[ends.length - 1] };
}

/** Whether a step has likely dates that are still to come */
function hasBar({ spec, status, end }: StageResult, today: string): boolean {
  return (
    status !== "done" &&
    spec.kind !== "your-step" &&
    end !== null &&
    end.high > today
  );
}

/** A step's likely dates as a bar on the scale, after the wait before them.
 * The headline says the same, so screen readers skip it. */
function StepBar({
  scale,
  start,
  end,
}: {
  scale: Scale;
  start: DateRange | null;
  end: DateRange;
}) {
  const from = at(scale, start?.low ?? scale.from);
  const low = at(scale, end.low);
  const high = at(scale, end.high);
  return (
    <div className={classes.bar} aria-hidden="true">
      {years(scale).map(({ year, left, atEnd }) => (
        <span
          key={year}
          className={classes.tick}
          data-end={atEnd ? "" : undefined}
          style={{ left: `${left}%` }}
        >
          {year}
        </span>
      ))}
      <span
        className={classes.wait}
        style={{ left: `${from}%`, width: `${Math.max(0, low - from)}%` }}
      />
      <span
        className={classes.likely}
        style={{ left: `${low}%`, width: `${Math.max(0, high - low)}%` }}
      />
    </div>
  );
}

/** What happens in a step, and where to read more */
function What({ spec }: Pick<StageResult, "spec">) {
  return (
    <Text className={classes.what}>
      {spec.what}
      {spec.href !== null && spec.hrefText !== undefined && (
        <>
          {" See "}
          <To href={spec.href}>{spec.hrefText}</To>.
        </>
      )}
    </Text>
  );
}

/** One step's text: its headline, warning, and behind a toggle what happens
 * and the numbers behind the dates. A step with nothing to foretell says
 * what happens in the open. */
function StepBody({
  result,
  scale = null,
  side = false,
}: {
  result: StageResult;
  scale?: Scale | null;
  /** A step filed alongside another: smaller */
  side?: boolean;
}) {
  const { spec, status, headline, warning, news, warningLabel, line, basis } =
    result;
  const { warningLink } = result;
  if (status === "done") return <Text c="dimmed">Done</Text>;
  if (headline === "") return <What spec={spec} />;
  return (
    <Stack gap="xs">
      <Text className={side ? classes.sideHeadline : classes.headline}>
        {headline}
      </Text>
      {scale !== null && result.end !== null && (
        <StepBar scale={scale} start={result.start} end={result.end} />
      )}
      {/* a step filed alongside another has its own line, but two strips in
          one step are too much */}
      {status === "current" && line !== undefined && !side && (
        <Stats>
          <Stat
            label="Cases before yours"
            value={`${line.ahead.toLocaleString("en-US")}+`}
            line={`on ${formatShortDate(line.asOf)}`}
          />
          <Stat
            label="Decided each month"
            value={line.perMonth.toLocaleString("en-US")}
            line="last 12 months"
          />
        </Stats>
      )}
      {warning !== null &&
        (news ? (
          <TemporaryNotice title={warningLabel ?? undefined}>
            {warning}
          </TemporaryNotice>
        ) : (
          <Alert color="yellow" role="note">
            {warning}
            {warningLink !== undefined && (
              <>
                {" See "}
                <To href={warningLink.href}>{warningLink.text}</To>.
              </>
            )}
          </Alert>
        ))}
      <MoreDetails name={`Details: ${spec.name}`}>
        <What spec={spec} />
        {basis.map((sentence) => (
          <Text size="sm" key={sentence}>
            {sentence}
          </Text>
        ))}
      </MoreDetails>
    </Stack>
  );
}

function Step({
  result,
  side,
  scale,
}: {
  result: StageResult;
  /** The steps filed alongside this one */
  side: StageResult[];
  scale: Scale | null;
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
      <Title order={3} className={classes.name}>
        {spec.name}
      </Title>
      <StepBody result={result} scale={scale} />
      {side.length > 0 && status !== "done" && (
        <ul className={classes.side}>
          {side.map((sideResult) => (
            <li key={sideResult.spec.id}>
              <Title order={4}>{sideResult.spec.name}</Title>
              <StepBody result={sideResult} side />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** A list with a button that picks its option from where the visitor is, and
 * says under the list what it found */
function LocatedSelect({
  what,
  loadMap,
  find,
  onPick,
  ...props
}: Omit<
  ComponentProps<typeof NativeSelect>,
  "button" | "status" | "onChange"
> & {
  /** What the list is of, "field office" */
  what: string;
  loadMap: () => Promise<AreaMap>;
  find: (map: AreaMap, position: Position) => Located;
  /** Missing in the page as built, where the button does nothing yet */
  onPick?: (value: string) => void;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const onLocate = async () => {
    if (busy || onPick === undefined) return;
    setBusy(true);
    setNote("Finding your location. We do not save it or send it anywhere.");
    const located = await locate(loadMap, find);
    setBusy(false);
    setNote(located.note);
    if (located.value !== null) onPick(located.value);
  };
  return (
    <NativeSelect
      {...props}
      onChange={(event) => {
        // the note is about what the button picked
        if (!busy) setNote("");
        onPick?.(event.currentTarget.value);
      }}
      button={
        <IconButton
          label={`Find my ${what} from my location`}
          busy={busy}
          onClick={() => void onLocate()}
        >
          <LocateIcon />
        </IconButton>
      }
      status={note}
    />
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
      return `${office.name} is slower than ${base}. Plan for the later dates.`;
    case "shorter":
      return `${office.name} is faster than ${base}. Your wait may be shorter.`;
    case "close":
      return `${office.name} is about as fast as ${base}.`;
    default:
      return `We cannot say if ${office.name} is faster or slower right now.`;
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
  const total = signTotal(result, today);
  const unchosen = result.stages.find(
    ({ needs, status }) => needs === "consulate" && status !== "done",
  );
  const choosePost =
    unchosen === undefined
      ? null
      : unchosen.spec.kind === "appointment"
        ? "Outside the US? Choose your consulate to see your appointment date."
        : "Choose your consulate to see your interview date.";
  // the Visa Bulletin line the visitor chose, on a path that asks for one
  const cell = path.inputs.includes("bulletin")
    ? data.bulletin?.cells[inputs.category]?.[inputs.area]
    : undefined;
  const office = data.offices?.find((option) => option.slug === inputs.office);
  const posts = data.posts ?? data.appointments?.posts ?? null;
  const officeFormSlug = path.officeForm?.form.toLowerCase();
  return (
    <Stack gap="lg">
      {/* The sign comes before the form: on a phone it was under 3-6 inputs,
          and off the first screen once a date was picked. */}
      {total !== null ? (
        <TimelineSign
          total={total}
          reported={reported}
          choosePost={choosePost}
        />
      ) : (
        cell !== undefined &&
        data.bulletin !== null && (
          <CutoffSign cell={cell} month={data.bulletin.month} />
        )
      )}
      <form
        className={classes.inputs}
        onSubmit={(event) => event.preventDefault()}
      >
        <OneOf
          className={classes.wide}
          name="milestone"
          label="Where is your case?"
          value={inputs.milestone}
          onChange={(milestone) => set?.({ milestone, date: "" })}
          data={[
            { value: "", label: "I have not started" },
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
        {posts !== null && (
          <LocatedSelect
            what="consulate"
            loadMap={loadCountries}
            find={(map, position) =>
              data.appointments !== null
                ? locateAppointment(map, position, data.appointments.posts)
                : locatePost(map, position, posts)
            }
            name="post"
            label={
              data.appointments !== null
                ? "Your consulate, if you are outside the US"
                : "Your consulate"
            }
            value={inputs.post}
            onPick={set && ((post) => set({ post }))}
            data={[
              { value: "", label: "Choose your consulate" },
              ...posts.map(({ slug: postSlug, name, country }) => ({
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
          <LocatedSelect
            what="field office"
            loadMap={loadOffices}
            find={(map, position) =>
              locateOffice(map, position, data.offices ?? [])
            }
            name="office"
            label="Your USCIS field office"
            value={inputs.office}
            onPick={set && ((office) => set({ office }))}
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
      </form>
    </Stack>
  );
}

/** The path's steps */
export function PlannerSteps({ path, data, today, inputs }: Props) {
  const { stages } = estimateTimeline(path, data, inputs, today);
  const scale = stepsScale(stages, today);
  return (
    <Stack gap="lg">
      <Stack gap="xs">
        <Title order={2}>Step by step</Title>
        <Text>Dates show when each step will most likely end.</Text>
      </Stack>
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
              scale={hasBar(stage, today) ? scale : null}
            />
          ))}
      </ol>
    </Stack>
  );
}
