// Put a Visa Bulletin's charts together from what Google's search results
// quote of State's page (see data/lib/search.ts).
//
// A snippet quotes one to four rows of a chart, the first and the last often
// cut short, and does not say which chart: both have the same categories.
// What tells them apart:
//
// * A cutoff date for filing is never earlier than the final action date of
//   the same category and area. So where two quotes of a category differ, the
//   one with the earlier date is from Final Action Dates.
// * The EB-5 set-aside rows are labelled "Rural (20%, including NR, RR)" in
//   Final Action Dates and "(Rural: NR, RR - 20%)" in Dates for Filing.
// * Rows quoted one after the other are from one chart, so a row that is the
//   same in both charts is placed by its neighbors, and counts for a chart
//   only once it was quoted next to a row of that chart.
//
// Quotes that contradict each other throw rather than being resolved by a
// guess, and a bulletin is complete only when both charts have every cell of
// every category of the bulletin before it.
//
// Google does not always quote every row. A copy of the bulletin on another
// site can fill in the rest, but only after State's own words, as Google
// quotes them, bore out most of it and contradicted none of it; see settle().
import { searchPageUntil, type Search } from "../lib/search";
import {
  AREA_ORDER,
  ParseError,
  asCell,
  parseValue,
  rowCategory,
  type Chart,
} from "./charts";

export const CHARTS = ["finalAction", "datesForFiling"] as const;
export type ChartName = (typeof CHARTS)[number];
export type Charts = Record<ChartName, Chart>;

/** What a quote shows of one row: one entry per area of AREA_ORDER, null for
 * the cells that were cut off */
interface Row {
  category: string;
  cells: (string | null)[];
  // when the label alone tells
  chart?: ChartName;
}

/** What was quoted of each chart: the cells of each category, as in Row */
export type Quoted = Record<ChartName, Record<string, Row["cells"]>>;

const CELL = String.raw`(?:C|U|\d{2}[A-Z]{3}\d{2})`;
const CELLS = new RegExp(`^${CELL}(?:, ${CELL})*$`);
const ROW = new RegExp(
  String.raw`^(?<label>\S.*?), (?<cells>${CELL}(?:, ${CELL})*)$`,
);
// The other way Google shows rows, "F2A, 22NOV26, 22NOV26 ; F2B, C · C ;"
const LISTED = new RegExp(
  String.raw`^(?<label>\S.*?), (?<cells>${CELL}(?:(?:, | · )${CELL})*)$`,
);
// Where Google leaves out a part of the page
const CUT = /\s*(?:\.{3}|…)\s*/;

/** The category a label stands for. The first label of a quote may have lost
 * its start: "Rural (20%, including NR, RR)". */
function labelCategory(label: string, isFirst: boolean): string | null {
  return (
    rowCategory(label)?.[1] ??
    (isFirst ? (rowCategory(`5th Set Aside: ${label}`)?.[1] ?? null) : null)
  );
}

function labelChart(label: string): ChartName | undefined {
  if (/\((rural|high unemployment|infrastructure):/i.test(label))
    return "datesForFiling";
  if (/(rural|high unemployment|infrastructure) \(/i.test(label))
    return "finalAction";
}

/** The rows a snippet quotes, those that follow each other together. `order`
 * is the categories in the order of State's rows. */
export function parseSnippet(
  snippet: string,
  year: number,
  order: string[],
): Row[][] {
  const width = AREA_ORDER.length;
  const readCells = (cells: string) =>
    cells.split(", ").map((cell) => parseValue(cell, year));
  const missing = (count: number) => Array<null>(count).fill(null);

  return snippet.split(CUT).flatMap((quote) => {
    const runs: Row[][] = [[]];
    // the end of a row whose start was cut off
    let end: string[] | null = null;
    const sentences = quote.split(/\.(?:\s+|$)/).filter(Boolean);
    sentences.forEach((sentence, index) => {
      const isFirst = index === 0;
      const isLast = index === sentences.length - 1;
      if (isFirst && CELLS.test(sentence.trim())) {
        end = readCells(sentence.trim());
        return;
      }
      const match = ROW.exec(sentence.trim());
      const category = match && labelCategory(match.groups!.label, isFirst);
      if (match === null || category === null) {
        if (match !== null && !isFirst)
          throw new ParseError(`unknown category in ${JSON.stringify(quote)}`);
        runs.push([]);
        return;
      }
      const run = runs.at(-1)!;
      const above = order[order.indexOf(category) - 1];
      if (index === 1 && end !== null && above !== undefined) {
        if (end.length > width)
          throw new ParseError(`too many cells in ${JSON.stringify(quote)}`);
        run.push({
          category: above,
          cells: [...missing(width - end.length), ...end],
        });
      }
      const cells = readCells(match.groups!.cells);
      // only the end of the quote may cut a row short
      if (cells.length > width || (cells.length < width && !isLast))
        throw new ParseError(
          `${cells.length} cells instead of ${width} in ${JSON.stringify(quote)}`,
        );
      run.push({
        category,
        cells: [...cells, ...missing(width - cells.length)],
        chart: labelChart(match.groups!.label),
      });
    });
    return runs.filter((run) => run.length > 0);
  });
}

/** A value's place in time: unavailable, then the dates, then current */
const rank = (value: string) =>
  value === "U" ? "0" : value === "C" ? "9999" : value;

/** Whether quote a of a category has the earlier dates where it differs from
 * quote b, or null when they do not differ. No two charts have a row that is
 * earlier for one area and later for another. */
function isEarlier(a: Row["cells"], b: Row["cells"]): boolean | null {
  const earlier = new Set(
    a.flatMap((cell, i) => {
      const other = b[i];
      if (cell === null || other === null || cell === other) return [];
      return [rank(cell) < rank(other)];
    }),
  );
  if (earlier.size > 1) {
    throw new ParseError(
      `quotes contradict each other: ${JSON.stringify([a, b])}`,
    );
  }
  return [...earlier][0] ?? null;
}

/** Every quoted row that the runs of rows place in a chart, the parts of a
 * row put together. */
export function placeRows(runs: Row[][]): Quoted {
  const quotes = new Map<string, Row["cells"][]>();
  for (const { category, cells } of runs.flat())
    quotes.set(category, [...(quotes.get(category) ?? []), cells]);

  const placed: Quoted = { finalAction: {}, datesForFiling: {} };
  for (const run of runs) {
    const charts = new Set<ChartName>();
    for (const { category, cells, chart } of run) {
      if (chart !== undefined) charts.add(chart);
      for (const other of quotes.get(category)!) {
        const earlier = isEarlier(cells, other);
        if (earlier !== null)
          charts.add(earlier ? "finalAction" : "datesForFiling");
      }
    }
    if (charts.size > 1) {
      throw new ParseError(
        `quotes contradict each other about ${JSON.stringify(run)}`,
      );
    }
    for (const chart of charts) {
      for (const { category, cells } of run) {
        const known = placed[chart][category] ?? cells;
        if (isEarlier(known, cells) !== null) {
          throw new ParseError(
            `two different rows for ${category} in ${chart}: ${JSON.stringify([known, cells])}`,
          );
        }
        placed[chart][category] = known.map((cell, i) => cell ?? cells[i]);
      }
    }
  }

  return placed;
}

/** The rows of which every cell was quoted. */
export function fullRows(quoted: Quoted): Charts {
  const chart = (name: ChartName): Chart =>
    Object.fromEntries(
      Object.entries(quoted[name])
        .filter(([, cells]) => !cells.includes(null))
        .map(([category, cells]) => [
          category,
          Object.fromEntries(AREA_ORDER.map((area, i) => [area, cells[i]!])),
        ]),
    );
  return {
    finalAction: chart("finalAction"),
    datesForFiling: chart("datesForFiling"),
  };
}

/** The [chart, category] pairs of the bulletin before that are not there. */
export function missingRows(
  charts: Charts,
  before: Charts,
): [ChartName, string][] {
  return CHARTS.flatMap((chart) =>
    Object.keys(before[chart])
      .filter((category) => !(category in charts[chart]))
      .map((category): [ChartName, string] => [chart, category]),
  );
}

// --- what to search for -------------------------------------------------------

// How each row's label is searched for
const LABELS: Record<string, string | Record<ChartName, string>> = {
  "EB-1": "1st",
  "EB-2": "2nd",
  "EB-3": "3rd",
  EW: "Other Workers",
  "EB-4": "4th",
  SR: "Certain Religious Workers",
  "EB-5-unreserved": "5th Unreserved",
  "EB-5-rural": {
    finalAction: "20%, including NR, RR",
    datesForFiling: "Rural: NR, RR - 20%",
  },
  "EB-5-high-unemployment": {
    finalAction: "10%, including NH, RH",
    datesForFiling: "High Unemployment: NH, RH - 10%",
  },
  "EB-5-infrastructure": {
    finalAction: "2%, including RI",
    datesForFiling: "Infrastructure: RI - 2%",
  },
};
// State moves cutoff dates in steps of about a week
const STEP_DAYS = [1, 8, 15, 22];
const STEPS_AHEAD = 12;
// For one bulletin
const MAX_SEARCHES = 120;
// The largest share of the rows that may come from a copy alone
const MAX_FILLED = 0.2;

const phrase = (text: string) => `"${text}"`;

/** The dates State could have moved a cutoff on to, nearest first */
export function laterDates(date: string): string[] {
  const dates: string[] = [];
  let index = Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
  for (; dates.length < STEPS_AHEAD; index++) {
    const month = `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
    dates.push(
      ...STEP_DAYS.map(
        (day) => `${month}-${String(day).padStart(2, "0")}`,
      ).filter((later) => later > date),
    );
  }
  return dates.slice(0, STEPS_AHEAD);
}

/** The dates a snippet shows in part of a category's row, by category: rows
 * that Google cut short, and the first columns, which it shows as
 * "F2A, 22NOV26, 22NOV26 ;". They are no data, only something to search for
 * to get the row in full. */
export function dateHints(
  snippet: string,
  year: number,
): [category: string, date: string][] {
  return snippet
    .split(/\s*(?:\.{3}|…|;)\s*|\.\s+/)
    .flatMap((part): [string, string][] => {
      const match = LISTED.exec(part);
      const category = match && labelCategory(match.groups!.label, true);
      if (!match || !category) return [];
      return match
        .groups!.cells.split(/, | · /)
        .filter((cell) => cell.length > 1)
        .map((cell) => [category, parseValue(cell, year)]);
    });
}

/** Searches likely to make Google quote a row that is still missing, best
 * first. A quote starts at the words that were searched for, so the best ones
 * are dates in the row itself: those Google has shown part of, and those of
 * the bulletin before, since most rows keep one. Then the rows next to it,
 * and the dates it could have moved to. */
export function rowSearches(
  chart: ChartName,
  category: string,
  known: Charts,
  before: Charts,
  hints: string[],
): string[] {
  const categories = Object.keys(before[chart]);
  const index = categories.indexOf(category);
  const label = (name: string) => {
    const text = LABELS[name] ?? name;
    return phrase(typeof text === "string" ? text : text[chart]);
  };
  const dates = (name: string) => [
    ...new Set(
      Object.values(known[chart][name] ?? before[chart][name] ?? {}).filter(
        (value) => value.length > 1,
      ),
    ),
  ];
  const cell = (date: string) => phrase(asCell(date));
  // the same category's row in the other chart, if known, is no use here
  const other = chart === "finalAction" ? "datesForFiling" : "finalAction";
  const elsewhere = Object.values(known[other][category] ?? {});
  const own = [
    ...new Set([
      ...hints.filter((date) => !elsewhere.includes(date)),
      ...dates(category),
    ]),
  ];
  const [previous, next] = [categories[index - 1], categories[index + 1]];
  const around = [previous, next].filter((name) => name !== undefined);
  return [
    ...own.map((date) => cell(date)),
    // the end of the row above runs on into this one
    ...(previous === undefined ? [] : dates(previous).reverse().map(cell)),
    ...own.map((date) => `${label(category)} ${cell(date)}`),
    // the heading above the first row of a table, and a whole row
    ...own.map((date) => `"PHILIPPINES" ${cell(date)}`),
    phrase(
      Object.values(before[chart][category])
        .map((value) => (value.length > 1 ? asCell(value) : value))
        .join(" "),
    ),
    ...around.map((name) => `${label(name)} ${label(category)}`),
    ...around.flatMap((name) =>
      dates(name).flatMap((date) => [
        `${cell(date)} ${label(category)}`,
        `${label(name)} ${cell(date)}`,
      ]),
    ),
    label(category),
    `${label(category)} "C"`,
    ...own.map(
      (date) =>
        `${label(category)} (${laterDates(date).map(cell).join(" OR ")})`,
    ),
  ];
}

/** What Google quotes of the charts of the bulletin at path: every row, or
 * as many as MAX_SEARCHES searches get. `guide` is the charts that are
 * closest to what the rows should say, for the dates to search for: a copy of
 * the bulletin, or the bulletin before it. */
export async function searchCharts(
  path: string,
  year: number,
  guide: Charts,
  search?: Search,
): Promise<Quoted> {
  const order = Object.keys(guide.finalAction);
  const runs: Row[][] = [];
  const hints = new Map<string, Set<string>>();
  let quoted = placeRows(runs);
  await searchPageUntil(
    path,
    () => {
      const charts = fullRows(quoted);
      const lists = missingRows(charts, guide).map(([chart, category]) =>
        rowSearches(chart, category, charts, guide, [
          ...(hints.get(category) ?? []),
        ]),
      );
      // the best search for every missing row, then the second best, and so on
      const longest = Math.max(0, ...lists.map((list) => list.length));
      return Array.from({ length: longest }, (_, i) =>
        lists.flatMap((list) => list.slice(i, i + 1)),
      ).flat();
    },
    (snippets) => {
      for (const snippet of snippets) {
        runs.push(...parseSnippet(snippet, year, order));
        for (const [category, date] of dateHints(snippet, year)) {
          hints.set(category, (hints.get(category) ?? new Set()).add(date));
        }
      }
      quoted = placeRows(runs);
    },
    { budget: MAX_SEARCHES, search },
  );
  return quoted;
}

/** The charts with the categories in the order of another bulletin's, which
 * is State's; the quotes come in any order. */
const inOrderOf = (other: Charts, charts: Charts): Charts => {
  const chart = (name: ChartName) =>
    Object.fromEntries(
      Object.keys(other[name]).map((category) => [
        category,
        charts[name][category],
      ]),
    );
  return {
    finalAction: chart("finalAction"),
    datesForFiling: chart("datesForFiling"),
  };
};

/** The bulletin's charts, given what Google quotes of State's page and a copy
 * of the bulletin from another site, if there is one: State's words when
 * they are complete, else the copy when they bear it out. Otherwise the
 * reason why neither will do. */
export function settle(
  quoted: Quoted,
  copy: Charts | null,
  before: Charts,
): { charts: Charts; note: string } | { problem: string } {
  const total = missingRows({ finalAction: {}, datesForFiling: {} }, before);
  const charts = fullRows(quoted);
  const missing = missingRows(charts, before);
  if (missing.length === 0) {
    return {
      charts: inOrderOf(before, charts),
      note: "every row as Google quotes State's page",
    };
  }
  const count = `Google quotes ${total.length - missing.length} of the ${total.length} rows`;
  const list = missing.map((row) => row.join(" ")).join(", ");
  if (copy === null)
    return { problem: `${count}, and there is no copy for ${list}` };
  if (
    missingRows(copy, before).length > 0 ||
    missingRows(before, copy).length > 0
  )
    return { problem: `${count}, and the copy has other categories` };
  // also the rows that were quoted in part
  const different = CHARTS.flatMap((chart) =>
    Object.entries(quoted[chart])
      .filter(([category, cells]) =>
        cells.some(
          (cell, i) =>
            cell !== null && cell !== copy[chart][category][AREA_ORDER[i]],
        ),
      )
      .map(([category]) => `${chart} ${category}`),
  );
  if (different.length > 0)
    return { problem: `the copy differs from State's ${different.join(", ")}` };
  if (missing.length > MAX_FILLED * total.length)
    return { problem: `${count}, too few to trust the copy for ${list}` };
  return {
    charts: copy,
    note: `${count}, all as in the copy, which gives ${list}`,
  };
}
