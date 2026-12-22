// Post new numbers to a Discord channel: NVC's timeframes, USCIS's monthly
// numbers for the N-400, I-130 and I-485, the Visa Bulletin's cutoff dates and
// the consulates' interview months.
//
//     bun data/notify.ts                         # compare the data files with the commit before HEAD, post what is new
//     bun data/notify.ts --before <rev or dir>   # compare with another commit, or with a copy of data/
//     bun data/notify.ts --dry-run               # print the messages and post nothing
//     bun data/notify.ts --source nvc            # one source only: nvc, n400, i130, i485, bulletin or interview
//
// The data workflows run this right after they commit what their scraper
// found, so the commit before HEAD holds the data as it was before the run.
// Each source posts one message when its newest reading, month or update is newer
// than before, and nothing otherwise (the commit changed other data, or a
// fallback only filled in older readings), so a change is posted once, by the
// run that committed it:
//
// * nvc (data/nvc/data.json, Monday afternoons): for each timeframe, the
//   previous and the new number of days, with a circle for what the change
//   means: red when the wait got 3 or more days longer, yellow when it got 1
//   or 2 days longer, green when it got 3 or more days shorter and white
//   otherwise. A timeframe NVC gave no new number for says so.
// * n400, i130 and i485 (data/uscis/monthly.json, about four weeks after each
//   month): USCIS's average processing time, pending applications and
//   approvals for the month, against the month before (for the I-485, of its
//   family and employment categories), coloured by the relative change:
//   red when 5% or more worse (a longer time, more pending, fewer
//   approvals), yellow when worse by less, green when 5% or more better,
//   white otherwise. USCIS's quarterly report (data/uscis/forms.json) posts
//   nothing: by the time it comes out, the monthly posts have covered its
//   months.
// * bulletin (data/visa_bulletin/data.json, about the middle of the month
//   before): for each of the two charts, the categories and countries whose
//   cutoff moved since the bulletin before, green when forward and red when
//   back.
// * interview (data/consulates/iv_schedule.json, about once a month): for each
//   of the three groups of visas, the consulates whose interview month moved
//   since State's update before, green when forward and red when back. A
//   consulate that stays current has not moved, though its month has.
//
// Each message is a card (a Discord embed): the title, linking to the page
// on visawhen.com, with a line per number, in the site's violet. Over the
// card comes one plain line that repeats the numbers and pings the role: a
// phone's notification shows a message's text, not its card, and shows
// markdown as typed, so the line has none. (Discord's newer layout,
// Components V2, would suit the card better but its messages show nothing in
// notifications, an open Discord issue as of October 2026.) The webhook URL
// comes from the DISCORD_WEBHOOK_URL environment variable, a GitHub Actions
// secret of the same name (Discord: the channel's settings, Integrations,
// Webhooks, Copy Webhook URL). Without it, the messages are only printed and
// the run ends green, so that forks and runs before the secret is set do not
// fail. A post that Discord refuses fails the run: the data is committed by
// then, so the site is still built and deployed, and the red run says the
// webhook needs attention. The URL is never printed.
//
// Each source pings a role that members give themselves (the server's
// onboarding question). A webhook cannot name a role, only mention it by ID, so
// ROLES below has the IDs. They are not secret: every member can see them.
//
// Only Bun's built-in modules and the site's own plain modules are used, so
// this needs no install.
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import type { Cutoff, VisaBulletinData } from "../api/visaBulletin";
import {
  IV_CATEGORIES,
  type IvCategory,
  monthsBehind,
} from "../components/consulates";
import { daysBetween, formatDate } from "../components/dates";
import {
  AREAS,
  CATEGORIES,
  type ChartKey,
  CHARTS,
  cutoffDirection,
  formatCutoff,
  formatMonths as formatMonthCount,
  isDate,
  monthsBetweenDates,
} from "../components/visaBulletin";

const DATA = import.meta.dir;
const REPO = join(DATA, "..");
const WEBHOOK_ENV = "DISCORD_WEBHOOK_URL";
// The server's roles by name (Discord, with Developer Mode on: Server Settings,
// Roles, the role's menu, Copy Role ID)
const ROLES = {
  "nvc-watch": "1558910798469013635",
  "n400-watch": "1558910852323737730",
  "bulletin-watch": "1584953775599124480",
  "interview-watch": "1584953840300462130",
  "i130-watch": "1584953895325798510",
  "i485-watch": "1584953917379453080",
};
const SITE = "https://visawhen.com";
const TIMEOUT_MS = 30_000;
// Discord's rate limit answers with 429 and the seconds to wait; one retry
// is plenty for a few messages a month.
const MAX_RETRY_AFTER = 30;

// Between the old and the new number
const ARROW = "→";
// What a change means for the wait: much worse, worse, much better, and
// anything else (the same, or a little better)
const MUCH_WORSE = "\u{1F534}";
const WORSE = "\u{1F7E1}";
const MUCH_BETTER = "\u{1F7E2}";
const SAME = "⚪";
// NVC: a change of this many days is much worse or much better
const NVC_MUCH_DAYS = 3;
// USCIS: a change of this share of the number before is much worse or much
// better
const USCIS_MUCH_SHARE = 0.05;
// Interview months: how many consulates a line names, the ones that moved the
// most first
const MAX_POSTS = 10;
// Discord refuses a card with a longer field
const MAX_FIELD = 1024;
// The card's colour: the site's stamp violet (pages/_app.tsx)
const COLOR = 0x6c47aa;

export interface Message {
  // "New NVC numbers", "New N-400 numbers for August 2026"
  title: string;
  // ["Document review", "🔴 56 → 62 days"]; the text can have several lines
  lines: [string, string][];
  // What the notification says after the title, when the lines are too long to
  // repeat there
  summary?: string;
}

type NvcData = Record<string, Record<string, number> | undefined>;
interface MonthRow {
  averageMonths?: number | null;
  pending?: number | null;
  approved?: number | null;
}
interface MonthlyData {
  months?: Record<string, { forms?: Record<string, Record<string, MonthRow>> }>;
}

type IvLine = { name: string } & Record<IvCategory, string | null>;
interface IvData {
  snapshots: Record<string, Record<string, IvLine>>;
}

interface Source {
  name: string;
  // The data file, relative to data/
  path: string;
  // The role to ping
  role: keyof typeof ROLES;
  // Where the title links
  page: string;
  // The message for the new data, or null when it holds nothing newer
  // (a method, so that each source can take its own file's type)
  build(before: never, after: never): Message | null;
}

// --- formatting ---------------------------------------------------------------

const formatCount = (value: number) =>
  Math.trunc(value).toLocaleString("en-US");
const formatMonths = (value: number) => value.toFixed(1).replace(/\.0$/, "");

/** "2026-08" as "August 2026". */
export function formatMonth(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** The circle for a change, measured as how much worse it made things. */
export function circle(worseBy: number, much: number): string {
  if (worseBy >= much) return MUCH_WORSE;
  if (worseBy > 0) return WORSE;
  if (worseBy <= -much) return MUCH_BETTER;
  return SAME;
}

/** "🔴 778,489 → 813,453": a line for a USCIS number against the period
 * before, coloured by the relative change. */
export function compare(
  old: number | null | undefined,
  value: number | null | undefined,
  render: (value: number) => string,
  unit = "",
  worseWhenUp = true,
): string {
  if (value === null || value === undefined) return `${SAME} no number`;
  if (old === null || old === undefined || old === 0)
    return `${SAME} ${render(value)}${unit}`;
  const change = (value - old) / old;
  const worseBy = worseWhenUp ? change : -change;
  return `${circle(worseBy, USCIS_MUCH_SHARE)} ${render(old)} ${ARROW} ${render(value)}${unit}`;
}

// --- NVC ----------------------------------------------------------------------

// In the order the site shows them: the series' key in data.json and its name
const NVC_TIMEFRAMES: [string, string][] = [
  ["review", "Document review"],
  ["creation", "Case creation"],
  ["inquiry", "Inquiry response"],
];

type Reading = [asOf: string, days: number];

/** A series' newest [as-of date, days], or null for an empty series. */
function newestReading(series: Record<string, number>): Reading | null {
  const asOf = Object.keys(series).sort().at(-1);
  return asOf === undefined ? null : [asOf, series[asOf]];
}

/** "🔴 56 → 62 days", or what there is when a reading is missing. */
function nvcLine(reading: Reading | null, old: Reading | null): string {
  if (reading === null)
    return old === null
      ? `${SAME} no update`
      : `${SAME} ${old[1]} days (no update)`;
  const days = reading[1];
  const unit = days === 1 ? "day" : "days";
  if (old === null) return `${SAME} ${days} ${unit}`;
  return `${circle(days - old[1], NVC_MUCH_DAYS)} ${old[1]} ${ARROW} ${days} ${unit}`;
}

/** The newest reading of each timeframe against the newest before the run;
 * null when no timeframe has a newer one. */
export function nvcMessage(before: NvcData, after: NvcData): Message | null {
  let changed = false;
  const lines: [string, string][] = [];
  for (const [key, label] of NVC_TIMEFRAMES) {
    const reading = newestReading(after[key] ?? {});
    const old = newestReading(before[key] ?? {});
    if (reading !== null && (old === null || reading[0] > old[0])) {
      changed = true;
      lines.push([label, nvcLine(reading, old)]);
    } else {
      // nothing new: the newest reading stands
      lines.push([label, nvcLine(null, reading)]);
    }
  }
  return changed ? { title: "New NVC numbers", lines } : null;
}

// --- USCIS's monthly numbers ---------------------------------------------------

/** The months with the form's rows, oldest first. */
function formMonths(data: MonthlyData, form: string): string[] {
  const months = data.months ?? {};
  return Object.keys(months)
    .filter((month) => form in (months[month].forms ?? {}))
    .sort();
}

/** The newest month's numbers against the month before it; null when the
 * newest month is not new. `categories` are the form's rows to post, their key
 * and name: without them, the one row the report has for the whole form. */
export function monthlyMessage(
  form: string,
  before: MonthlyData,
  after: MonthlyData,
  categories: [string, string][] = [],
): Message | null {
  const month = formMonths(after, form).at(-1);
  const oldMonth = formMonths(before, form).at(-1);
  if (month === undefined || (oldMonth !== undefined && month <= oldMonth))
    return null;
  const previousMonth = formMonths(after, form).at(-2);
  const rows = after.months![month].forms![form];
  const oldRows =
    previousMonth === undefined
      ? {}
      : after.months![previousMonth].forms![form];

  const numbers = (row: MonthRow = {}, old: MonthRow = {}) => ({
    time: compare(
      old.averageMonths,
      row.averageMonths,
      formatMonths,
      " months",
    ),
    pending: compare(old.pending, row.pending, formatCount),
    approved: compare(old.approved, row.approved, formatCount, "", false),
  });
  const title = `New ${form} numbers for ${formatMonth(month)}`;
  if (categories.length === 0) {
    const whole = (all: Record<string, MonthRow>) =>
      all.all || Object.values(all)[0];
    const { time, pending, approved } = numbers(whole(rows), whole(oldRows));
    return {
      title,
      lines: [
        ["Processing time", time],
        ["Pending applications", pending],
        ["Approved", approved],
      ],
    };
  }
  const named = categories.map(
    ([key, name]) => [name, numbers(rows[key], oldRows[key])] as const,
  );
  return {
    title,
    lines: named.map(([name, { time, pending, approved }]) => [
      name,
      `Processing time ${time}\nPending ${pending}\nApproved ${approved}`,
    ]),
    summary: named
      .map(([name, { time }]) => `${name} processing time ${time}`)
      .join(", "),
  };
}

// The I-485's biggest groups. The report also has asylum, refugee, Cuban and
// "other" cases, whose averages jump with a few dozen approvals a month.
const I485_CATEGORIES: [string, string][] = [
  ["family", "Family"],
  ["employment", "Employment"],
];

// --- Visa Bulletin ---------------------------------------------------------------

/** How a cutoff moved: "+1 month", "−10 days", "Current → Jan 1, 2025". */
function cutoffMove(from: Cutoff, to: Cutoff): string {
  if (!isDate(from) || !isDate(to))
    return `${formatCutoff(from)} ${ARROW} ${formatCutoff(to)}`;
  const days = daysBetween(from, to);
  const months = monthsBetweenDates(from, to);
  const amount =
    months === 0
      ? `${Math.abs(days)} ${Math.abs(days) === 1 ? "day" : "days"}`
      : formatMonthCount(months);
  return `${days > 0 ? "+" : "−"}${amount}`;
}

/** What moved in one of the bulletin's charts: the card's lines, a line per
 * category and direction ("🟢 F3: Mexico +1 year, Philippines +10 days"), and
 * the names of the categories that moved forward and back. A move that every
 * country shares names none. */
function chartMoves(
  before: VisaBulletinData["bulletins"][string][ChartKey],
  after: VisaBulletinData["bulletins"][string][ChartKey],
) {
  const forward: string[] = [];
  const back: string[] = [];
  const lines: string[] = [];
  for (const { key, name } of CATEGORIES) {
    const cutoffs = after[key] ?? {};
    const old = before[key] ?? {};
    const areas = AREAS.filter(
      (area) => cutoffs[area.key] !== undefined && old[area.key] !== undefined,
    );
    for (const [direction, sign, names] of [
      [1, MUCH_BETTER, forward],
      [-1, MUCH_WORSE, back],
    ] as const) {
      // the countries by how far they moved, those listed by name first
      const moves = new Map<string, string[]>();
      for (const area of [...areas.slice(1), ...areas.slice(0, 1)]) {
        const from = old[area.key];
        const to = cutoffs[area.key];
        if (cutoffDirection(from, to) !== direction) continue;
        const move = cutoffMove(from, to);
        const place = area.key === "all" ? "other countries" : area.name;
        moves.set(move, [...(moves.get(move) ?? []), place]);
      }
      if (moves.size === 0) continue;
      names.push(name);
      const text = [...moves].map(([move, places]) =>
        places.length === areas.length ? move : `${places.join(", ")} ${move}`,
      );
      lines.push(`${sign} ${name}: ${text.join("; ")}`);
    }
  }
  return { forward, back, lines };
}

/** The newest bulletin against the one before it; null when it is not new. */
export function bulletinMessage(
  before: VisaBulletinData,
  after: VisaBulletinData,
): Message | null {
  const months = Object.keys(after.bulletins).sort();
  const month = months.at(-1);
  const previousMonth = months.at(-2);
  const oldMonth = Object.keys(before.bulletins).sort().at(-1);
  if (
    month === undefined ||
    previousMonth === undefined ||
    (oldMonth !== undefined && month <= oldMonth)
  )
    return null;
  const moves = (chart: ChartKey) =>
    chartMoves(
      after.bulletins[previousMonth][chart],
      after.bulletins[month][chart],
    );
  const { forward, back } = moves("finalAction");
  const parts = [
    ...(forward.length > 0
      ? [`${MUCH_BETTER} forward for ${forward.join(", ")}`]
      : []),
    ...(back.length > 0 ? [`${MUCH_WORSE} back for ${back.join(", ")}`] : []),
  ];
  return {
    title: `New Visa Bulletin for ${formatMonth(month)}`,
    lines: (Object.keys(CHARTS) as ChartKey[]).map((chart) => {
      const { lines } = moves(chart);
      return [
        CHARTS[chart],
        lines.length > 0
          ? fitLines([...lines, `${SAME} No change for the rest`])
          : `${SAME} No change`,
      ];
    }),
    summary: `${CHARTS.finalAction} ${
      parts.length > 0 ? parts.join(", ") : `${SAME} did not change`
    }`,
  };
}

// --- interview months -------------------------------------------------------------

const IV_LABELS: Record<IvCategory, string> = {
  relative: "Spouses, children and parents of US citizens",
  preference: "Family preference (F1 to F4)",
  employment: "Employment",
};

interface PostMove {
  name: string;
  // Months the interview month moved, forward or back
  months: number;
  // "+2 months", "now current", "was current"
  text: string;
}

/** How a consulate's interview month moved between two of State's updates, or
 * null when it did not. A month at or after the update's own means current:
 * going to or from it is a move, staying there is not. */
function postMove(
  name: string,
  [oldAsOf, old]: [string, string],
  [asOf, month]: [string, string],
): PostMove | null {
  const wasCurrent = monthsBehind(oldAsOf, old) <= 0;
  const current = monthsBehind(asOf, month) <= 0;
  if (wasCurrent && current) return null;
  // a post that was current stood at the front of the line, which has since
  // moved to the new update's month
  const months = wasCurrent
    ? -monthsBehind(asOf, month)
    : monthsBehind(month, old);
  if (months === 0) return null;
  return {
    name,
    months,
    text: wasCurrent
      ? "was current"
      : current
        ? "now current"
        : `${months > 0 ? "+" : "−"}${formatMonthCount(months)}`,
  };
}

/** "🟢 2 forward: Warsaw (now current), Tokyo (+3 months)": the ones that
 * moved the most first, and how many more there are. */
function postsLine(sign: string, word: string, moves: PostMove[]): string {
  const sorted = moves.toSorted(
    (a, b) =>
      Math.abs(b.months) - Math.abs(a.months) || a.name.localeCompare(b.name),
  );
  const named = sorted
    .slice(0, MAX_POSTS)
    .map(({ name, text }) => `${name} (${text})`);
  const more = sorted.length - named.length;
  return `${sign} ${sorted.length} ${word}: ${named.join(", ")}${
    more > 0 ? ` and ${more} more` : ""
  }`;
}

/** State's newest update against the one before it; null when it is not
 * new. */
export function interviewMessage(
  before: IvData,
  after: IvData,
): Message | null {
  const updates = Object.keys(after.snapshots).sort();
  const asOf = updates.at(-1);
  const oldAsOf = updates.at(-2);
  const seen = Object.keys(before.snapshots).sort().at(-1);
  if (
    asOf === undefined ||
    oldAsOf === undefined ||
    (seen !== undefined && asOf <= seen)
  )
    return null;
  const posts = after.snapshots[asOf];
  const oldPosts = after.snapshots[oldAsOf];
  const forwardPosts = new Set<string>();
  const backPosts = new Set<string>();
  const lines = IV_CATEGORIES.map((category): [string, string] => {
    const moves = Object.entries(posts).flatMap(([slug, post]) => {
      const month = post[category];
      const old = oldPosts[slug]?.[category];
      if (!month || !old) return [];
      return postMove(post.name, [oldAsOf, old], [asOf, month]) ?? [];
    });
    const forward = moves.filter(({ months }) => months > 0);
    const back = moves.filter(({ months }) => months < 0);
    for (const { name } of forward) forwardPosts.add(name);
    for (const { name } of back) backPosts.add(name);
    return [
      IV_LABELS[category],
      [
        ...(forward.length > 0
          ? [postsLine(MUCH_BETTER, "forward", forward)]
          : []),
        ...(back.length > 0 ? [postsLine(MUCH_WORSE, "back", back)] : []),
      ].join("\n") || `${SAME} No change`,
    ];
  });
  const consulates = (count: number) =>
    `${count} ${count === 1 ? "consulate" : "consulates"}`;
  const parts = [
    ...(forwardPosts.size > 0
      ? [`${MUCH_BETTER} forward at ${consulates(forwardPosts.size)}`]
      : []),
    ...(backPosts.size > 0
      ? [`${MUCH_WORSE} back at ${consulates(backPosts.size)}`]
      : []),
  ];
  return {
    title: `New consulate interview months, ${formatDate(asOf)}`,
    lines,
    summary: parts.length > 0 ? parts.join(", ") : `${SAME} no change`,
  };
}

/** The lines as one field's text, without the ones at the end that would make
 * it longer than Discord takes. */
export function fitLines(lines: string[]): string {
  const text = lines.join("\n");
  if (text.length <= MAX_FIELD) return text;
  const rest = "More on the page";
  const kept: string[] = [];
  let length = rest.length;
  for (const line of lines) {
    length += line.length + 1;
    if (length > MAX_FIELD) break;
    kept.push(line);
  }
  return [...kept, rest].join("\n");
}

const SOURCES: Source[] = [
  {
    name: "nvc",
    path: "nvc/data.json",
    role: "nvc-watch",
    page: `${SITE}/nvc`,
    build: nvcMessage,
  },
  {
    name: "n400",
    path: "uscis/monthly.json",
    role: "n400-watch",
    page: `${SITE}/uscis/n-400`,
    build: (before: MonthlyData, after: MonthlyData) =>
      monthlyMessage("N-400", before, after),
  },
  {
    name: "i130",
    path: "uscis/monthly.json",
    role: "i130-watch",
    page: `${SITE}/uscis/i-130`,
    build: (before: MonthlyData, after: MonthlyData) =>
      monthlyMessage("I-130", before, after),
  },
  {
    name: "i485",
    path: "uscis/monthly.json",
    role: "i485-watch",
    page: `${SITE}/uscis/i-485`,
    build: (before: MonthlyData, after: MonthlyData) =>
      monthlyMessage("I-485", before, after, I485_CATEGORIES),
  },
  {
    name: "bulletin",
    path: "visa_bulletin/data.json",
    role: "bulletin-watch",
    page: `${SITE}/visa-bulletin`,
    build: bulletinMessage,
  },
  {
    name: "interview",
    path: "consulates/iv_schedule.json",
    role: "interview-watch",
    page: `${SITE}/consulates`,
    build: interviewMessage,
  },
];

// --- loading, rendering and posting -------------------------------------------

/** A data file as it was: from a copy of data/, or at a git revision. */
function loadBefore(before: string, path: string): unknown {
  if (existsSync(before) && statSync(before).isDirectory()) {
    return JSON.parse(readFileSync(join(before, path), "utf8"));
  }
  const result = Bun.spawnSync(["git", "show", `${before}:data/${path}`], {
    cwd: REPO,
    stdout: "pipe",
    stderr: "pipe",
  });
  if (result.exitCode !== 0) {
    console.error(
      `ERROR: git show ${before}:data/${path} failed: ${result.stderr.toString().trim()}`,
    );
    process.exit(1);
  }
  return JSON.parse(result.stdout.toString());
}

const loadAfter = (path: string): unknown =>
  JSON.parse(readFileSync(join(DATA, path), "utf8"));

/** The message's text, shown over the card and as the notification on a
 * phone: one line with every number, or the message's summary, no markdown (a
 * notification shows it as typed), the role mention last. */
export function plainLine(message: Message, roleId: string): string {
  const numbers =
    message.summary ??
    message.lines.map(([label, line]) => `${label} ${line}`).join(", ");
  return `${message.title}: ${numbers} <@&${roleId}>`;
}

/** What is POSTed to the webhook: the plain line, and the card, its title
 * linking to the page, then a field per number. The fields are not inline:
 * three columns do not fit a phone. */
export function payload(message: Message, page: string, roleId: string) {
  return {
    content: plainLine(message, roleId),
    embeds: [
      {
        title: message.title,
        url: page,
        color: COLOR,
        fields: message.lines.map(([name, value]) => ({
          name,
          value,
          inline: false,
        })),
      },
    ],
    // Only that role can be pinged, whatever else the text says
    allowed_mentions: { parse: [], roles: [roleId] },
  };
}

/** The payload as text, for the log. */
function describe(body: ReturnType<typeof payload>): string {
  const lines = [body.content];
  for (const embed of body.embeds) {
    lines.push(`[${embed.title}](${embed.url})`);
    lines.push(
      ...embed.fields.map((field) => `  ${field.name}: ${field.value}`),
    );
  }
  return lines.join("\n");
}

/** The seconds Discord's rate limit answer asks to wait, 1 when it says none. */
function retryAfterSeconds(answer: string): number {
  try {
    return (
      Number(
        (JSON.parse(answer) as { retry_after?: unknown }).retry_after ?? 1,
      ) || 1
    );
  } catch {
    return 1;
  }
}

/** POST the message to the webhook; whether Discord accepted it. Prints what
 * went wrong without the URL, which is a secret. */
async function post(
  webhookUrl: string,
  body: ReturnType<typeof payload>,
): Promise<boolean> {
  let status = 0;
  let answer = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      // wait=true makes Discord answer 200 with the message instead of 204
      // on success, so that a refused message is told apart
      const response = await fetch(`${webhookUrl}?wait=true`, {
        method: "POST",
        body: JSON.stringify(body),
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "visawhen-bot (+https://github.com/underyx/visawhen)",
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      status = response.status;
      answer = await response.text();
    } catch (error) {
      console.error(
        `The request to Discord failed: ${error instanceof Error ? error.name : "error"}`,
      );
      return false;
    }
    if (status === 429 && attempt === 0) {
      const retryAfter = Math.min(
        Math.max(retryAfterSeconds(answer), 1),
        MAX_RETRY_AFTER,
      );
      console.log(
        `Discord asked to wait ${retryAfter.toFixed(0)}s (rate limit); retrying once`,
      );
      await Bun.sleep(retryAfter * 1000);
      continue;
    }
    break;
  }
  if (status !== 200) {
    console.error(`Discord answered HTTP ${status}: ${answer.slice(0, 500)}`);
    return false;
  }
  console.log("Posted to Discord");
  return true;
}

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      before: { type: "string", default: "HEAD~1" },
      source: { type: "string", multiple: true },
      "dry-run": { type: "boolean" },
    },
  });
  const names = SOURCES.map((source) => source.name);
  for (const name of values.source ?? []) {
    if (!names.includes(name))
      throw new Error(`--source takes ${names.join(", ")}, not ${name}`);
  }

  const webhookUrl = process.env[WEBHOOK_ENV] ?? "";
  let failed = false;
  let posted = 0;
  for (const source of SOURCES) {
    if (values.source && !values.source.includes(source.name)) continue;
    const message = source.build(
      loadBefore(values.before, source.path) as never,
      loadAfter(source.path) as never,
    );
    if (message === null) {
      console.log(`${source.name}: nothing newer than before`);
      continue;
    }
    const body = payload(message, source.page, ROLES[source.role]);
    console.log(`${source.name}:\n${describe(body)}\n`);
    if (values["dry-run"]) continue;
    if (!webhookUrl) {
      console.log(
        `::notice::${WEBHOOK_ENV} is not set, so the message above was not posted to Discord`,
      );
      continue;
    }
    if (await post(webhookUrl, body)) posted++;
    else failed = true;
  }
  if (posted) console.log(`Posted ${posted} message${posted !== 1 ? "s" : ""}`);
  return failed ? 1 : 0;
}

if (import.meta.main) process.exit(await main());
