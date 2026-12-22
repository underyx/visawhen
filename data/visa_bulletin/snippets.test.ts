import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AREA_ORDER } from "./charts";
import {
  dateHints,
  fullRows,
  laterDates,
  parseSnippet,
  placeRows,
  settle,
  type Charts,
} from "./snippets";

const ORDER = [
  "F1",
  "F2A",
  "F2B",
  "F3",
  "F4",
  "EB-4",
  "SR",
  "EB-5-unreserved",
  "EB-5-rural",
  "EB-5-high-unemployment",
];
const parse = (snippet: string) => parseSnippet(snippet, 2026, ORDER);
const place = (...snippets: string[]) => placeRows(snippets.flatMap(parse));
const row = (...cells: string[]) =>
  Object.fromEntries(AREA_ORDER.map((area, i) => [area, cells[i]]));

// Quoted from State's bulletin for December 2026
const F3_FILING =
  "F3, 01NOV15, 01NOV15, 01NOV15, 01DEC02, 22OCT06. F4, 01NOV12, 01NOV12, 15AUG07, 30APR01, 15NOV09. 5. Section 203(b) of the INA prescribes ...";
const F4_FINAL =
  "F4, 22OCT12, 22OCT12, 15FEB07, 22APR01, 15MAY09. 22MAR05. 22MAR05. 22DEC10 ...";
const RURAL_FINAL =
  "5th Unreserved (including C5, T5, I5, R5, NU, RU), C, 01JAN17, 01DEC23, C, C. 5th Set Aside: Rural (20%, including NR, RR), C, C, C, C, C. 5th Set Aside: High ...";

describe("parseSnippet", () => {
  it("reads full rows and rows cut short at the end", () => {
    const [run] = parse(
      "(F2B) Unmarried Sons ... 01SEP20, 22MAR11, 01OCT14. F3, 01NOV15, 01NOV15 ...",
    );
    assert.deepEqual(run, [
      {
        category: "F2B",
        cells: [null, null, "2020-09-01", "2011-03-22", "2014-10-01"],
      },
      {
        category: "F3",
        cells: ["2015-11-01", "2015-11-01", null, null, null],
        chart: undefined,
      },
    ]);
  });

  it("does not read the rows Google puts together itself", () => {
    // it left out India's date here
    assert.deepEqual(
      parse("This bulletin summarizes ... 2nd 01APR25 01OCT21 01APR25 01APR25"),
      [],
    );
    assert.deepEqual(
      parse(
        "Visa Bulletin For December 2026 ; F3, 22OCT15, 22OCT15 ; F4, C · C",
      ),
      [],
    );
  });

  it("fails on a category it does not know", () => {
    assert.throws(
      () => parse("F3, C, C, C, C, C. F5, C, C, C, C, C. F4 ..."),
      /unknown category/,
    );
  });

  it("fails when a table has more areas", () => {
    assert.throws(() => parse("F3, C, C, C, C, C, C. F4 ..."), /cells/);
  });
});

describe("placeRows", () => {
  it("tells the charts apart by the earlier date", () => {
    const charts = fullRows(place(F3_FILING, F4_FINAL));
    assert.deepEqual(charts, {
      finalAction: {
        F4: row(
          "2012-10-22",
          "2012-10-22",
          "2007-02-15",
          "2001-04-22",
          "2009-05-15",
        ),
      },
      datesForFiling: {
        // placed by the row that follows it
        F3: row(
          "2015-11-01",
          "2015-11-01",
          "2015-11-01",
          "2002-12-01",
          "2006-10-22",
        ),
        F4: row(
          "2012-11-01",
          "2012-11-01",
          "2007-08-15",
          "2001-04-30",
          "2009-11-15",
        ),
      },
    });
  });

  it("does not place a row it saw only one version of", () => {
    assert.deepEqual(place(F4_FINAL), { finalAction: {}, datesForFiling: {} });
  });

  it("tells the charts apart by the set-aside rows' labels", () => {
    const charts = fullRows(
      place(
        RURAL_FINAL,
        "(Rural: NR, RR - 20%), C, C, C, C, C. 5th Set Aside: (High ...",
      ),
    );
    assert.deepEqual(Object.keys(charts.finalAction), [
      "EB-5-unreserved",
      "EB-5-rural",
    ]);
    assert.deepEqual(Object.keys(charts.datesForFiling), ["EB-5-rural"]);
  });

  it("puts the parts of a row together", () => {
    const quoted = place(
      F4_FINAL,
      "F3, 01NOV15, 01NOV15, 01NOV15, 01DEC02, 22OCT06. F4, 01NOV12, 01NOV12 ...",
      "... 01NOV15, 01DEC02, 22OCT06. F4, 01NOV12, 01NOV12, 15AUG07, 30APR01, 15NOV09. 5. Section",
    );
    assert.deepEqual(quoted.datesForFiling.F4, [
      "2012-11-01",
      "2012-11-01",
      "2007-08-15",
      "2001-04-30",
      "2009-11-15",
    ]);
  });

  it("fails on quotes that contradict each other", () => {
    const third = "F4, 08NOV12, 08NOV12, 15AUG07, 30APR01, 15NOV09. 5. Section";
    assert.throws(() => place(F3_FILING, F4_FINAL, third), /contradict|two/);
    // earlier for one area and later for another
    assert.throws(
      () =>
        place(
          F4_FINAL,
          "F4, 01NOV12, 01NOV12, 15JAN07, 22APR01, 15MAY09. 5. Section",
        ),
      /contradict|two/,
    );
  });
});

describe("dateHints", () => {
  it("finds dates in cut and listed rows", () => {
    assert.deepEqual(
      dateHints(
        "Visa Bulletin ; F2A, 22NOV26, 22NOV26 ; F3, C · 22OCT15 ; F4 ...",
        2026,
      ),
      [
        ["F2A", "2026-11-22"],
        ["F2A", "2026-11-22"],
        ["F3", "2015-10-22"],
      ],
    );
  });
});

describe("laterDates", () => {
  it("steps by State's four days of the month", () => {
    assert.deepEqual(laterDates("2026-12-15").slice(0, 3), [
      "2026-12-22",
      "2027-01-01",
      "2027-01-08",
    ]);
  });
});

describe("settle", () => {
  const same = row("C", "C", "C", "C", "C");
  const names = ["F1", "F2A", "F2B", "F3", "F4"];
  const charts = (): Charts => ({
    finalAction: Object.fromEntries(names.map((name) => [name, { ...same }])),
    datesForFiling: Object.fromEntries(
      names.map((name) => [name, { ...same }]),
    ),
  });
  const quoted = () => {
    const cells = () =>
      Object.fromEntries(names.map((name) => [name, [..."CCCCC"]])) as Record<
        string,
        (string | null)[]
      >;
    return { finalAction: cells(), datesForFiling: cells() };
  };

  it("takes State's words when they are complete, whatever a copy says", () => {
    const copy = charts();
    copy.finalAction.F1.china = "U";
    const settled = settle(quoted(), copy, charts());
    assert.deepEqual("charts" in settled && settled.charts, charts());
  });

  it("keeps State's order of the categories", () => {
    const { finalAction, datesForFiling } = quoted();
    const reversed = {
      finalAction: Object.fromEntries(Object.entries(finalAction).reverse()),
      datesForFiling,
    };
    const settled = settle(reversed, null, charts());
    assert.deepEqual(
      "charts" in settled && Object.keys(settled.charts.finalAction),
      names,
    );
  });

  it("takes the last rows from a copy that State's words bear out", () => {
    const partly = quoted();
    partly.finalAction.F4 = ["C", "C", null, null, null];
    assert.ok("problem" in settle(partly, null, charts()));
    const settled = settle(partly, charts(), charts());
    assert.deepEqual("charts" in settled && settled.charts, charts());
  });

  it("refuses a copy that differs, also from a row quoted in part", () => {
    const partly = quoted();
    partly.finalAction.F4 = ["C", "U", null, null, null];
    assert.match(
      JSON.stringify(settle(partly, charts(), charts())),
      /the copy differs from State's finalAction F4/,
    );
  });

  it("refuses a copy when State's words cover too little of it", () => {
    const partly = quoted();
    partly.finalAction = {};
    assert.match(
      JSON.stringify(settle(partly, charts(), charts())),
      /too few to trust the copy/,
    );
  });
});
