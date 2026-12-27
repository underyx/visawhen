import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SearchResults } from "../lib/search";
import {
  parseDate,
  parsePage,
  parseSnippet,
  parseWait,
  searchTable,
  searchUpdate,
} from "./wait_times";

const waits = (...cells: (number | null)[]) => {
  const [visitorAverage, visitor, student, work, crew] = cells;
  return { visitorAverage, visitor, student, work, crew };
};
const LINK =
  "https://travel.state.gov/content/travel/en/us-visas/visa-information-resources/global-visa-wait-times.html";

describe("parseWait and parseDate", () => {
  it("reads State's cells and dates", () => {
    assert.deepEqual(
      [
        "NA",
        "< 0.5 Month",
        "0.5 Month",
        "1 Month",
        "7.5 Months",
        "5 months",
      ].map(parseWait),
      [null, 0, 0.5, 1, 7.5, 5],
    );
    assert.throws(() => parseWait("soon"));
    assert.equal(parseDate("18-DEC-2026"), "2026-12-18");
    assert.throws(() => parseDate("18-ABC-2026"));
  });
});

describe("parseSnippet", () => {
  const names = new Set(["Mumbai (Bombay)", "La Paz", "Munich"]);
  const parse = (snippet: string) => parseSnippet(snippet, names);

  it("takes whole rows, and only the names of cut ones", () => {
    assert.deepEqual(
      parse(
        "Mumbai (Bombay), 7 Months, 7.5 Months, 3 Months, 3 Months, 1 Month. Munich, NA, < 0.5 Month, < 0.5 Month, < 0.5 Month, < 0.5 Month. Muscat, NA ...",
      ),
      {
        posts: {
          "Mumbai (Bombay)": waits(7, 7.5, 3, 3, 1),
          Munich: waits(null, 0, 0, 0, 0),
        },
        cut: ["Muscat"],
      },
    );
    assert.deepEqual(
      parse("Visa Wait Times ; Lome, NA, 1 Month ; London, NA, < 0.5 ..."),
      { posts: {}, cut: ["Lome", "London"] },
    );
  });

  it("does not trust what a quote starts with", () => {
    // the end of "La Paz", and the end of another post's row
    assert.deepEqual(
      parse("Paz, NA, 1 Month, 1 Month, 1 Month, 1 Month. Lima, NA ..."),
      { posts: {}, cut: ["Lima"] },
    );
    assert.deepEqual(parse("NA, NA, NA, NA, NA, NA. 1 Month, 2 Months ..."), {
      posts: {},
      cut: [],
    });
  });

  it("refuses two rows of a post that differ", () => {
    assert.throws(() =>
      parse("Munich, NA, NA, NA, NA, NA. Munich, NA, NA, NA, NA, 1 Month."),
    );
  });
});

describe("parsePage", () => {
  const page = (rows: string) =>
    `<p>Last updated: 18-DEC-2026</p><table><tr><th>City/Post</th><th>a</th><th>b</th><th>c</th><th>d</th><th>e</th></tr>${rows}</table>`;

  it("reads a saved page", () => {
    assert.deepEqual(
      parsePage(
        page(
          "<tr><td> Lima </td><td>7.5 Months</td><td>8.5 Months</td><td>&lt; 0.5 Month</td><td>1 Month</td><td>NA</td></tr>",
        ),
      ),
      ["2026-12-18", { Lima: waits(7.5, 8.5, 0, 1, null) }],
    );
  });

  it("fails on a page without the table or the date", () => {
    assert.throws(() => parsePage(page("")));
    assert.throws(() => parsePage("<p>Just a moment...</p>"));
  });
});

describe("the search", () => {
  const TABLE: Record<string, string> = {
    Lima: "7.5 Months, 8.5 Months, < 0.5 Month, 1 Month, < 0.5 Month",
    Lisbon: "NA, < 0.5 Month, < 0.5 Month, < 0.5 Month, < 0.5 Month",
    Ljubljana: "NA, NA, NA, NA, NA",
  };
  /** Google, with a snippet for the rows that a search names and the name of
   * the row after them */
  const google =
    (table: Record<string, string>, date = "Dec 18, 2026") =>
    async (query: string): Promise<SearchResults> => {
      if (query.includes("Last updated"))
        return {
          organic: [{ link: LINK, snippet: "Last updated: 18-DEC-2026. The" }],
        };
      const names = Object.keys(table);
      const asked = names.filter((name) => query.includes(`"${name}"`));
      if (asked.length === 0) return {};
      const next = names[names.indexOf(asked.at(-1)!) + 1];
      const rows = asked.map((name) => `${name}, ${table[name]}.`);
      if (next !== undefined) rows.push(`${next}, NA ...`);
      return { organic: [{ link: LINK, snippet: rows.join(" "), date }] };
    };

  it("finds every post, one it did not know of too", async () => {
    const { posts, missing } = await searchTable(
      "18-DEC-2026",
      ["Lima", "Lisbon"],
      google(TABLE),
    );
    assert.deepEqual(Object.keys(posts).sort(), Object.keys(TABLE));
    assert.deepEqual(posts.Lima, waits(7.5, 8.5, 0, 1, 0));
    assert.deepEqual(missing, []);
  });

  it("does not use an older copy of the page", async () => {
    const { posts } = await searchTable(
      "18-DEC-2026",
      ["Lima"],
      google(TABLE, "Nov 20, 2026"),
    );
    assert.deepEqual(posts, {});
  });

  it("adds an update only when it is new and whole", async () => {
    const known = Object.keys(TABLE);
    const update = (newest: string, posts: string[], today: string) =>
      searchUpdate(newest, posts, today, google(TABLE));
    assert.equal(await update("2026-12-18", known, "2027-01-02"), null);
    const found = await update("2026-11-20", known, "2026-12-19");
    assert.equal(found?.[0], "2026-12-18");
    // a post is gone: more than the share that may be missing
    assert.equal(
      await update("2026-11-20", [...known, "Lome"], "2026-12-27"),
      null,
    );
  });

  it("goes on without a post that State dropped, a few days later", async () => {
    const table = Object.fromEntries(
      Array.from({ length: 40 }, (_, i) => [
        `Post ${String.fromCharCode(65 + (i % 26))}${i}`,
        "NA, NA, NA, NA, NA",
      ]),
    );
    const known = [...Object.keys(table), "Gone"];
    const update = (today: string) =>
      searchUpdate("2026-11-20", known, today, google(table));
    assert.equal(await update("2026-12-19"), null);
    const found = await update("2026-12-21");
    assert.equal(Object.keys(found![1]).length, 40);
  });
});
