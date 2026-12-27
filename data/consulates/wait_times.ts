// Add a snapshot of State's Global Visa Wait Times to wait_times.json: how
// long people wait for a visitor, student, work or crew visa appointment at
// each embassy and consulate.
//
//     bun data/consulates/wait_times.ts --search
//     bun data/consulates/wait_times.ts --from-file page.html
//
// State updates the page about monthly and shows only its latest update, so
// the older snapshots kept here are history.
//
// --search reads Google's search results, which quote State's page
// (data/lib/search.ts): travel.state.gov answers scripts with HTTP 403. It
// needs SERPER_API_KEY, and asks only once the newest snapshot is
// SEARCH_MIN_AGE_DAYS old: one search a day for the page's "Last updated"
// date, and when that is new, about 250 for the whole table. A row counts only
// when Google dates its result with the new date, or quotes that date in it,
// so that no row can come from an older copy of the page, and only when all
// five of its cells are there. Two results that disagree stop the run.
//
// The snapshot is added when every post of the newest one was found. State
// can also drop or rename a post, so once the update is GRACE_DAYS old, up to
// MAX_MISSING_SHARE of them may be missing; those are left out. A post that is
// new in the table is found next to the ones that are searched for.
//
// --from-file parses the page saved from a browser instead.
//
// Exit codes: 0 when a snapshot was added, when there was nothing newer, or
// when the search did not find enough (a `::warning::` annotation is printed
// then, and the freshness workflow opens an issue once the newest snapshot
// gets too old, see data/freshness.ts); 1 when a saved page does not parse.
import { join } from "node:path";
import { parseArgs } from "node:util";
import { findAll, parseHtml, strippedText, text } from "../lib/html";
import { errorMessage } from "../lib/http";
import { readJson, writeJson } from "../lib/json";
import {
  canSearch,
  googleSearch,
  reportCredits,
  searchPage,
  searchPageUntil,
  type Search,
} from "../lib/search";

const DATA_PATH = join(import.meta.dir, "wait_times.json");
const PAGE_PATH =
  "/content/travel/en/us-visas/visa-information-resources/global-visa-wait-times.html";
const SOURCE_URL = `https://travel.state.gov${PAGE_PATH}`;

const DAY_MS = 86_400_000;
const SEARCH_MIN_AGE_DAYS = 14;
const MAX_SEARCHES = 700;
const GRACE_DAYS = 3;
const MAX_MISSING_SHARE = 0.03;

/** The waits at a post, in months: 0 is less than half a month, and null is
 * State's "NA" */
export interface PostWaits {
  /** How long people with a visitor visa (B1/B2) interview last month had
   * waited for it; State gives it only for some posts */
  visitorAverage: number | null;
  /** The next available appointment for a visitor visa (B1/B2) */
  visitor: number | null;
  /** ... for a student or exchange visitor visa (F, M, J) */
  student: number | null;
  /** ... for a work visa that needs a petition (H, L, O, P, Q) */
  work: number | null;
  /** ... for a crew or transit visa (C, D, C1/D) */
  crew: number | null;
}
/** By State's name of the post */
export type Snapshot = Record<string, PostWaits>;

export interface WaitTimesData {
  source: string;
  snapshots: Record<string, Snapshot>;
}

class ParseError extends Error {}

const repr = (value: unknown) => JSON.stringify(value);

const CELL = String.raw`(?:NA|N/A|< ?0\.5 months?|\d+(?:\.\d+)? months?)`;
// "Mumbai (Bombay), 7 Months, 7.5 Months, 3 Months, 3 Months, 1 Month"
const QUOTED_ROW = new RegExp(
  String.raw`^(?<name>[^,]+), (?<cells>${CELL}(?:, ${CELL}){4})$`,
  "i",
);
// The same with cells left out: "London, NA, < 0.5 Month"
const QUOTED_NAME = new RegExp(
  String.raw`^(?<name>[^,]+), ${CELL}(?:,|$)`,
  "i",
);
const WHOLE_CELL = new RegExp(`^${CELL}$`, "i");
const LAST_UPDATED = /Last updated:\s*(?<date>\d{1,2}-[A-Z]{3}-\d{4})/gi;

/** "7.5 Months" as 7.5, "< 0.5 Month" as 0, "NA" as null */
export function parseWait(cell: string): number | null {
  if (!WHOLE_CELL.test(cell))
    throw new ParseError(`Unexpected wait ${repr(cell)}`);
  if (/^N/i.test(cell)) return null;
  return cell.startsWith("<") ? 0 : parseFloat(cell);
}

function parseWaits(cells: string[]): PostWaits {
  const [visitorAverage, visitor, student, work, crew] = cells.map(parseWait);
  return { visitorAverage, visitor, student, work, crew };
}

/** "18-DEC-2026" as "2026-12-18" */
export function parseDate(words: string): string {
  const date = new Date(`${words.replaceAll("-", " ")} UTC`);
  if (Number.isNaN(date.getTime()))
    throw new ParseError(`Unexpected date ${repr(words)}`);
  return date.toISOString().slice(0, 10);
}

/** The "Last updated" dates in a text, as the page writes them */
const lastUpdated = (pageText: string) => [
  ...new Set(
    [...pageText.matchAll(LAST_UPDATED)].map((match) => match.groups!.date),
  ),
];

function addPost(posts: Snapshot, name: string, waits: PostWaits): void {
  const known = posts[name];
  if (known !== undefined && repr(known) !== repr(waits))
    throw new ParseError(
      `Two rows for ${name}: ${repr(known)} and ${repr(waits)}`,
    );
  posts[name] = waits;
}

/** The date and the posts of the page, saved from a browser */
export function parsePage(html: string): [string, Snapshot] {
  const document = parseHtml(html);
  const dates = lastUpdated(text(document, " "));
  if (dates.length !== 1)
    throw new ParseError(
      `Expected one "Last updated" date, found ${dates.length}`,
    );
  const posts: Snapshot = {};
  for (const row of findAll(document, "tr")) {
    const [name, ...cells] = findAll(row, ["th", "td"]).map(strippedText);
    // the headers
    if (cells.length !== 5 || !cells.some((cell) => WHOLE_CELL.test(cell)))
      continue;
    addPost(posts, name, parseWaits(cells));
  }
  if (Object.keys(posts).length === 0)
    throw new ParseError("The page has no table of posts");
  return [parseDate(dates[0]), posts];
}

/** What a search result quotes of the table: the rows with every cell, and
 * the names of the posts whose rows are cut. `names` are the known posts. */
export function parseSnippet(
  snippet: string,
  names: ReadonlySet<string>,
): { posts: Snapshot; cut: string[] } {
  const posts: Snapshot = {};
  const cut: string[] = [];
  for (const quote of snippet.split(/\s*(?:\.{3}|…)\s*/)) {
    quote.split(/\.(?:\s+|$)|\s*;\s*/).forEach((sentence, index) => {
      const row = sentence.trim();
      const name = QUOTED_NAME.exec(row)?.groups!.name;
      if (name === undefined || WHOLE_CELL.test(name)) return;
      // Google may cut into what a quote starts with: "Paz" for "La Paz"
      if (index === 0 && !names.has(name)) return;
      const cells = QUOTED_ROW.exec(row)?.groups!.cells;
      if (cells === undefined) cut.push(name);
      else addPost(posts, name, parseWaits(cells.split(", ")));
    });
  }
  return { posts, cut };
}

/** Google's results of one update of the page only: those it dates with the
 * update's day, or that quote it */
function resultsOf(words: string, search: Search): Search {
  const shown = new Date(parseDate(words)).toLocaleDateString("en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  return async (query) => {
    const results = await search(query);
    return (
      results && {
        organic: results.organic?.filter(
          ({ date, snippet }) =>
            date === shown || (snippet ?? "").includes(words),
        ),
      }
    );
  };
}

/** The searches for a post's row, best first. Asking for the next post of the
 * table too most often gives both rows. */
function postSearches(words: string, name: string, names: string[]): string[] {
  const index = names.indexOf(name);
  const [next, before] = [names[index + 1], names[index - 1]];
  return [
    next !== undefined && `"${name}" "${next}"`,
    `"${name}"`,
    before !== undefined && `"${before}" "${name}"`,
    `"${words}" "${name}"`,
    `"${name}" "Crew and Transit"`,
    `"${name}" Month`,
    next !== undefined && `"${name}" "${next}" Crew`,
  ].filter((terms) => terms !== false);
}

/** The table as Google's search results quote it, in the update of `words`,
 * and the `known` posts that were not found */
export async function searchTable(
  words: string,
  known: string[],
  search: Search = googleSearch,
): Promise<{ posts: Snapshot; missing: string[] }> {
  const posts: Snapshot = {};
  const names = new Set(known);
  await searchPageUntil(
    PAGE_PATH,
    () => {
      const sorted = [...names].sort();
      const lists = sorted
        .map((name, index) => ({ name, index }))
        .filter(({ name }) => !Object.hasOwn(posts, name))
        // every other post first, since a search often finds its neighbor too
        .sort((a, b) => (a.index % 2) - (b.index % 2))
        .map(({ name }) => postSearches(words, name, sorted));
      const longest = Math.max(0, ...lists.map((list) => list.length));
      return Array.from({ length: longest }, (_, i) =>
        lists.flatMap((list) => list.slice(i, i + 1)),
      ).flat();
    },
    (snippets) => {
      for (const snippet of snippets) {
        const found = parseSnippet(snippet, names);
        for (const [name, waits] of Object.entries(found.posts))
          addPost(posts, name, waits);
        // new ones to search for
        for (const name of [...Object.keys(found.posts), ...found.cut])
          names.add(name);
      }
    },
    { budget: MAX_SEARCHES, search: resultsOf(words, search) },
  );
  return {
    posts,
    missing: [...names].filter((name) => !Object.hasOwn(posts, name)).sort(),
  };
}

/** The update Google has, when it is newer than the newest snapshot and
 * enough of its posts were found; otherwise null, with the reason in the log */
export async function searchUpdate(
  newest: string,
  known: string[],
  today: string,
  search: Search = googleSearch,
): Promise<[string, Snapshot] | null> {
  const found = await searchPage(PAGE_PATH, '"Last updated"', search);
  const dates = lastUpdated((found ?? []).join("\n"));
  if (dates.length !== 1) {
    console.log(
      `::warning::No new visa wait times: Google's search results show ${dates.length === 0 ? "no" : "more than one"} "Last updated" date`,
    );
    return null;
  }
  const [words] = dates;
  const asOf = parseDate(words);
  if (asOf <= newest) {
    console.log(`Google has the update of ${asOf}, not newer than ${newest}`);
    return null;
  }
  const { posts, missing } = await searchTable(words, known, search);
  if (missing.length > 0) {
    const age = (Date.parse(today) - Date.parse(asOf)) / DAY_MS;
    const enough =
      age >= GRACE_DAYS && missing.length <= MAX_MISSING_SHARE * known.length;
    console.log(
      `::warning::Google's search results for the visa wait times of ${asOf} do not show ${missing.length} posts: ${missing.join(", ")}. ${enough ? "Adding the others" : "Nothing is added; the next run tries again"}`,
    );
    if (!enough) return null;
  }
  return [asOf, posts];
}

const newestDate = (data: WaitTimesData) =>
  Object.keys(data.snapshots).sort().at(-1);

async function searchIfDue(
  data: WaitTimesData,
): Promise<[string, Snapshot] | null> {
  const newest = newestDate(data);
  if (newest === undefined) {
    console.log("No search: there is no snapshot to take the posts from");
    return null;
  }
  const age = Math.floor((Date.now() - Date.parse(newest)) / DAY_MS);
  if (age < SEARCH_MIN_AGE_DAYS) {
    console.log(
      `No search: the newest snapshot, ${newest}, is less than ${SEARCH_MIN_AGE_DAYS} days old`,
    );
    return null;
  }
  if (!canSearch()) {
    console.log("::notice::SERPER_API_KEY is not set, so no search");
    return null;
  }
  await reportCredits();
  return await searchUpdate(
    newest,
    Object.keys(data.snapshots[newest]),
    new Date().toISOString().slice(0, 10),
  );
}

/** Object.entries, sorted by key */
const sorted = <T>(record: Record<string, T>) =>
  Object.fromEntries(
    Object.entries(record).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      search: { type: "boolean" },
      "from-file": { type: "string" },
      data: { type: "string", default: DATA_PATH },
    },
  });
  const file = values["from-file"];
  if ((values.search === true) === (file !== undefined)) {
    console.error("Give one of --search or --from-file page.html");
    return 2;
  }
  const data: WaitTimesData = (await Bun.file(values.data).exists())
    ? await readJson(values.data)
    : { source: SOURCE_URL, snapshots: {} };
  let update: [string, Snapshot] | null;
  try {
    update =
      file === undefined
        ? await searchIfDue(data)
        : parsePage(await Bun.file(file).text());
  } catch (error) {
    if (file !== undefined) {
      console.error(`ERROR: cannot read ${file}: ${errorMessage(error)}`);
      return 1;
    }
    if (!(error instanceof ParseError)) throw error;
    console.log(`::warning::No new visa wait times: ${error.message}`);
    return 0;
  }
  if (update === null) return 0;
  const [asOf, posts] = update;
  if (asOf in data.snapshots) {
    console.log(`The snapshot of ${asOf} is there already`);
    return 0;
  }
  data.snapshots = sorted({ ...data.snapshots, [asOf]: sorted(posts) });
  await writeJson(values.data, data);
  console.log(`Added the ${Object.keys(posts).length} posts of ${asOf}`);
  return 0;
}

if (import.meta.main) process.exit(await main());
