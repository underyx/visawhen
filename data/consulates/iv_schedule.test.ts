import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  matchSlugs,
  parseLastUpdated,
  parseMonth,
  parsePage,
  parseSnippet,
  searchTool,
} from "./iv_schedule";

describe("parseMonth", () => {
  it("reads months with two- and four-digit years", () => {
    assert.equal(parseMonth("Feb-26"), "2026-02");
    assert.equal(parseMonth("Feb-2026"), "2026-02");
    assert.equal(parseMonth("N/A"), null);
  });

  it("refuses what is not a month", () => {
    assert.throws(() => parseMonth("Sept-26"));
  });
});

describe("parseLastUpdated", () => {
  it("reads the spellings State has used", () => {
    assert.equal(
      parseLastUpdated("Last Updated: September 23, 2026"),
      "2026-09-23",
    );
    assert.equal(parseLastUpdated("Last Updated: Sept. 23 2026"), "2026-09-23");
    assert.equal(parseLastUpdated("Last Updated: 9/23/2026"), "2026-09-23");
  });

  it("needs exactly one date", () => {
    assert.throws(() => parseLastUpdated("no date"));
    assert.throws(() =>
      parseLastUpdated("Last Updated: 9/23/2026 Last Updated: 9/24/2026"),
    );
  });
});

describe("parsePage", () => {
  it("reads the table", () => {
    const [asOf, posts] = parsePage(`<p>Last Updated: October 7, 2026</p><table>
      <tr><th>Post</th><th>Employment Visa</th><th>Preference Visa</th><th>Relative Visa</th></tr>
      <tr><td>Mumbai (Bombay)</td><td>Oct-26</td><td>Jan-2025</td><td>N/A</td></tr>
      <tr><td>null</td><td>N/A</td><td>N/A</td><td>N/A</td></tr></table>`);
    assert.equal(asOf, "2026-10-07");
    assert.deepEqual(
      [...posts],
      [["Mumbai (Bombay)", ["2026-10", "2025-01", null]]],
    );
  });
});

describe("matchSlugs", () => {
  it("matches by letters, or by alias", () => {
    const [matched, unmatched] = matchSlugs(
      ["Mumbai (Bombay)", "Ho Chi Minh City", "Atlantis", "constructor"],
      ["mumbai", "ho-chi-minh-city"],
    );
    assert.deepEqual(
      [...matched],
      [
        ["Mumbai (Bombay)", "mumbai"],
        ["Ho Chi Minh City", "ho-chi-minh-city"],
      ],
    );
    assert.deepEqual(unmatched, ["Atlantis", "constructor"]);
  });
});

describe("parseSnippet", () => {
  const names = ["La Paz", "Lome", "London"];

  it("reads the rows quoted in full", () => {
    const pieces = parseSnippet(
      "Paz, Dec-2026, Sep-2026, Jul-2026. London, Feb-2026, Mar-2026, N/A. Lome, Dec ... Status by Post ; Lome, Dec-26, Dec-26, Dec-26 ; Luanda, Dec-2026, Dec-2026, Dec-20",
      names,
    );
    assert.deepEqual(
      pieces.map((piece) => [...piece]),
      [
        [["London", ["2026-02", "2026-03", null]]],
        [["Lome", ["2026-12", "2026-12", "2026-12"]]],
      ],
    );
  });
});

describe("searchTool", () => {
  const page =
    "https://travel.state.gov/content/travel/en/us-visas/visa-information-resources/iv-wait-times.html";
  const DATE = "Last Updated: December 08, 2026";
  const before = () =>
    new Map<string, [string | null, string | null, string | null]>([
      ["Lome", ["2026-11", "2026-11", "2026-11"]],
      ["London", ["2026-02", "2026-03", "2026-06"]],
    ]);
  const LONDON = "London, Feb-2026, Mar-2026, Jun-2026.";
  const google =
    (answers: Record<string, string>) => async (query: string) => ({
      organic: [
        { link: page, snippet: answers[query.slice(query.indexOf('"'))] ?? "" },
      ],
    });

  it("puts the table together from dated results", async () => {
    const found = await searchTool(
      "2026-11-06",
      before(),
      google({
        '"Last Updated"': `Dec-2026. ${DATE}. The IV Tool ...`,
        [`"${DATE}" "Lome"`]: `Lome, Dec-2026, Dec-2026, Dec-2026. La Paz ... ${DATE}.`,
        [`"${DATE}" "London"`]: `${LONDON} Lome ... ${DATE}.`,
      }),
    );
    assert.equal(found?.asOf, "2026-12-08");
    assert.deepEqual([...found!.posts].sort(), [
      ["Lome", ["2026-12", "2026-12", "2026-12"]],
      ["London", ["2026-02", "2026-03", "2026-06"]],
    ]);
  });

  it("takes an undated row only next to one that is known to be new", async () => {
    const answers = {
      '"Last Updated"': `${DATE}. The IV Tool ...`,
      [`"${DATE}" "Lome"`]: `Lome, Dec-2026, Dec-2026, Dec-2026. London ... ${DATE}.`,
    };
    assert.equal(
      await searchTool(
        "2026-11-06",
        before(),
        google({ ...answers, '"London"': `${LONDON} Lome ...` }),
      ),
      null,
    );
    const found = await searchTool(
      "2026-11-06",
      before(),
      google({
        ...answers,
        '"London"': `Lome, Dec-2026, Dec-2026, Dec-2026. ${LONDON} Lusaka ...`,
      }),
    );
    assert.equal(found?.posts.size, 2);
  });

  it("asks once when State has published nothing new", async () => {
    let asked = 0;
    const found = await searchTool("2026-12-08", before(), async () => {
      asked++;
      return { organic: [{ link: page, snippet: `${DATE}. The ...` }] };
    });
    assert.equal(found, null);
    assert.equal(asked, 1);
  });
});
