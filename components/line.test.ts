import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Form } from "../api/uscis";
import type { CategoryRange } from "./estimate";
import { planningRange, rangeAfterWaiting, spreadOf } from "./estimate";
import { casesAhead, filedLine, filedRange, placeInLine } from "./line";
import { periods } from "./testing";

/** Six quarters of one category: 300 decisions each, and these pending */
const PERIODS = periods("2025-Q2", "2026-Q3");

function form(pending: (number | null)[], decided = 300): Form {
  return {
    form: "I-000",
    slug: "i-000",
    title: "Form I-000",
    category: null,
    quarters: Object.fromEntries(
      PERIODS.map(({ quarter }, index) => [
        quarter,
        {
          received: null,
          approved: null,
          denied: null,
          pending: null,
          variants: [
            {
              key: "all",
              title: "Form I-000",
              received: null,
              approved: decided,
              denied: 0,
              pending: pending[index],
              processingTime: 10,
            },
          ],
        },
      ]),
    ),
    sources: {},
    offices: [],
    officeTotals: {},
    officeSources: {},
  };
}

const LINE = filedLine(
  form([500, 700, 1000, 1400, 1700, 2000]),
  "all",
  PERIODS,
);

describe("filedLine", () => {
  it("takes what USCIS decided since off the cases waiting then", () => {
    assert.deepEqual(LINE, {
      asOf: "2026-09-30",
      // 700 were waiting at the end of September 2025, and USCIS decided
      // 1,200 in the four quarters after
      ahead: [
        ["2025-09-30", 0],
        ["2025-12-31", 100],
        ["2026-03-31", 800],
        ["2026-06-30", 1400],
        ["2026-09-30", 2000],
      ],
      perMonth: 100,
      slow: false,
    });
  });

  it("stops where the counts do, and gives nothing without a year of them", () => {
    assert.deepEqual(
      filedLine(
        form([500, 700, null, 1400, 1700, 2000]),
        "all",
        PERIODS,
      )?.ahead.map(([, cases]) => cases),
      [800, 1400, 2000],
    );
    assert.equal(filedLine(form([1, 1, 1, 1, 1, null]), "all", PERIODS), null);
    assert.equal(filedLine(form([1, 1, 1, 1, 1, 1], 0), "all", PERIODS), null);
    assert.equal(filedLine(form([1, 1, 1, 1, 1, 1]), "x", PERIODS), null);
  });
});

describe("casesAhead and placeInLine", () => {
  it("reads the line between the ends of quarters", () => {
    assert.ok(LINE !== null);
    assert.equal(casesAhead(LINE, "2026-06-30"), 1400);
    // half of the way through the quarter
    assert.equal(casesAhead(LINE, "2026-08-15"), 1700);
    // before the first of them no one is left, after the last everyone is
    assert.equal(casesAhead(LINE, "2020-01-01"), 0);
    assert.equal(casesAhead(LINE, "2026-11-15"), 2000);
  });

  it("rounds the cases down, and leaves a short line out", () => {
    assert.ok(LINE !== null);
    // 1,713 cases
    assert.deepEqual(placeInLine(LINE, "2026-08-17"), {
      ahead: 1700,
      perMonth: 100,
    });
    // 100 cases are one month of decisions
    assert.equal(placeInLine(LINE, "2025-12-31"), null);
  });
});

describe("filedRange", () => {
  const range: CategoryRange = {
    key: "all",
    title: "Form I-000",
    name: "I-000",
    received: 1000,
    median: 10,
    level: "high",
    shock: false,
    shockRatio: 1,
    suppressed: null,
    priorityDate: false,
    premium: false,
    queueMonths: null,
    q: planningRange(10, "high", spreadOf("I-000", "all")),
  };
  const width = (q: number[]) => q[3] - q[1];

  it("is the range of filing today for a case filed after the newest quarter", () => {
    assert.deepEqual(filedRange(range, "I-000", LINE, "2026-11-15"), range.q);
    assert.deepEqual(filedRange(range, "I-000", null, "2025-01-15"), range.q);
  });

  it("gets shorter the longer the case has waited", () => {
    const widths = ["2026-09-30", "2026-03-31", "2025-09-30"].map((filed) =>
      width(filedRange(range, "I-000", LINE, filed)),
    );
    assert.ok(widths[0] > widths[1] && widths[1] > widths[2]);
    // and stays in order, however long ago it was filed
    const old = filedRange(range, "I-000", LINE, "2019-01-01");
    assert.deepEqual(
      old,
      [...old].sort((a, b) => a - b),
    );
    assert.ok(rangeAfterWaiting(old, 90).every((months) => months >= 90));
  });

  it("reaches as far as the case's own place in a long slowdown", () => {
    assert.ok(LINE !== null);
    const filed = "2026-06-30";
    const slow = { ...LINE, slow: true };
    const usual = filedRange(range, "I-000", LINE, filed)[3];
    // 3 months waited, and 1,400 cases at 100 a month
    assert.ok(usual > 17.1);
    assert.equal(filedRange(range, "I-000", slow, filed)[3], usual);
    const slower = filedRange(
      range,
      "I-000",
      { ...slow, perMonth: 1400 / 24 },
      filed,
    )[3];
    assert.ok(Math.abs(slower - 27) < 0.1);
  });
});
