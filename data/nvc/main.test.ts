import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fetchSearch, parseDate, parsePage, timeframesDue } from "./main";

describe("parseDate", () => {
  it("reads State's day-month-year dates", () => {
    assert.equal(
      parseDate("21-Sep-26").toISOString(),
      "2026-09-21T00:00:00.000Z",
    );
    assert.equal(
      parseDate("1-September-2026").toISOString(),
      "2026-09-01T00:00:00.000Z",
    );
  });

  it("refuses what is not a date", () => {
    assert.throws(() => parseDate("31-Feb-26"));
    assert.throws(() => parseDate("21-Sept-26"));
  });
});

describe("parsePage", () => {
  it("reads each timeframe's date and backlog in days", () => {
    const html = `<p>Current case creation time frame: As of 26-Oct-26, we are working on cases that were received from USCIS on 17-Oct-26.</p>
      <p>Current case review time: As of 26-Oct-26, we are reviewing documents submitted to us on 18-Aug-26.</p>`;
    assert.deepEqual(parsePage(html), {
      creation: ["2026-10-26", 9],
      review: ["2026-10-26", 69],
    });
  });

  it("reads through no-break spaces", () => {
    const html =
      "As&nbsp;of 26-Oct-26, we are responding to inquiries received on 16-Oct-26.";
    assert.deepEqual(parsePage(html), { inquiry: ["2026-10-26", 10] });
  });

  it("reads through line breaks in pasted text", () => {
    const text =
      "Current case review time: As of 9-Nov-26, we are reviewing\ndocuments submitted to us on 31-Aug-26.";
    assert.deepEqual(parsePage(text), { review: ["2026-11-09", 70] });
  });
});

describe("fetchSearch", () => {
  const snippets = {
    creation:
      "Current case creation time frame: As of 9-Nov-26, we are working on cases that were received from USCIS on 26-Oct-26. Once USCIS ...",
    review:
      "Current case review time: As of 9-Nov-26, we are reviewing documents submitted to us on 31-Aug-26. Before the ...",
    inquiry:
      "Current Public Inquiry Form response time: As of 9-Nov-26, we are responding to inquiries received on 2-Nov-26. We will ...",
  };
  const dataAsOf = (asOf: string) => ({
    creation: { [asOf]: 9 },
    review: { [asOf]: 69 },
    inquiry: { [asOf]: 10 },
  });

  it("adds the readings Google quotes when they are new", async () => {
    const data = dataAsOf("2026-10-26");
    const asked: string[] = [];
    const [changed] = await fetchSearch(data, async (name) => {
      asked.push(name);
      return snippets[name];
    });
    assert.equal(changed, true);
    assert.deepEqual(asked, ["creation", "review", "inquiry"]);
    assert.deepEqual(data, {
      creation: { "2026-10-26": 9, "2026-11-09": 14 },
      review: { "2026-10-26": 69, "2026-11-09": 70 },
      inquiry: { "2026-10-26": 10, "2026-11-09": 7 },
    });
  });

  it("fills in a timeframe that the newest update is missing", async () => {
    const data = {
      ...dataAsOf("2026-11-09"),
      review: { "2026-10-26": 69 } as Record<string, number>,
    };
    const asked: string[] = [];
    const search = async (name: keyof typeof snippets) => {
      asked.push(name);
      return snippets[name];
    };
    const [changed] = await fetchSearch(data, search, ["review"]);
    assert.equal(changed, true);
    assert.deepEqual(asked, ["review"]);
    assert.deepEqual(data.review, { "2026-10-26": 69, "2026-11-09": 70 });
  });

  it("knows which timeframes are due", () => {
    const today = new Date().toISOString().slice(0, 10);
    assert.deepEqual(timeframesDue(dataAsOf(today)), []);
    assert.deepEqual(timeframesDue(dataAsOf("2026-10-26")), [
      "creation",
      "review",
      "inquiry",
    ]);
    assert.deepEqual(
      timeframesDue({ ...dataAsOf(today), review: { "2026-10-26": 69 } }),
      ["review"],
    );
  });

  it("stops after one search when Google has nothing new", async () => {
    const data = dataAsOf("2026-11-09");
    const asked: string[] = [];
    const [changed, reason] = await fetchSearch(data, async (name) => {
      asked.push(name);
      return snippets[name];
    });
    assert.equal(changed, false);
    assert.deepEqual(asked, ["creation"]);
    assert.match(reason, /nothing newer than 2026-11-09/);
    assert.deepEqual(data, dataAsOf("2026-11-09"));
  });

  it("adds nothing when the search fails or quotes half a sentence", async () => {
    const data = dataAsOf("2026-10-26");
    assert.deepEqual(await fetchSearch(data, async () => null), [
      false,
      "the search did not answer",
    ]);
    const [changed] = await fetchSearch(
      data,
      async () => "As of 9-Nov-26, we are working on cases that ...",
    );
    assert.equal(changed, false);
    assert.deepEqual(data, dataAsOf("2026-10-26"));
  });
});
