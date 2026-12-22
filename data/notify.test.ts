import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  bulletinMessage,
  compare,
  fitLines,
  formatMonth,
  interviewMessage,
  monthlyMessage,
  nvcMessage,
  payload,
} from "./notify";

describe("nvcMessage", () => {
  it("compares each timeframe's newest reading with the one before", () => {
    const before = {
      review: { "2026-10-19": 56 },
      creation: { "2026-10-19": 9 },
      inquiry: { "2026-10-19": 8 },
    };
    const after = {
      review: { "2026-10-19": 56, "2026-10-26": 62 },
      creation: { "2026-10-19": 9, "2026-10-26": 5 },
      inquiry: { "2026-10-19": 8 },
    };
    assert.deepEqual(nvcMessage(before, after)?.lines, [
      ["Document review", "\u{1F534} 56 → 62 days"],
      ["Case creation", "\u{1F7E2} 9 → 5 days"],
      ["Inquiry response", "⚪ 8 days (no update)"],
    ]);
    assert.equal(nvcMessage(after, after), null);
  });
});

describe("monthlyMessage", () => {
  const month = (averageMonths: number, pending: number, approved: number) => ({
    forms: { "N-400": { all: { averageMonths, pending, approved } } },
  });

  it("compares the newest month with the month before, only when it is new", () => {
    const before = { months: { "2026-07": month(11.4, 778489, 16514) } };
    const after = {
      months: { ...before.months, "2026-08": month(12.7, 813453, 15349) },
    };
    assert.deepEqual(monthlyMessage("N-400", before, after), {
      title: "New N-400 numbers for August 2026",
      lines: [
        ["Processing time", "\u{1F534} 11.4 → 12.7 months"],
        ["Pending applications", "\u{1F7E1} 778,489 → 813,453"],
        ["Approved", "\u{1F534} 16,514 → 15,349"],
      ],
    });
    assert.equal(monthlyMessage("N-400", after, after), null);
  });

  it("gives each category its own lines, and the notification their times", () => {
    const rows = (family: number, employment: number) => ({
      forms: {
        "I-485": {
          family: { averageMonths: family, pending: 100, approved: 10 },
          employment: { averageMonths: employment, pending: 200, approved: 20 },
        },
      },
    });
    const before = { months: { "2026-10": rows(11.5, 10.8) } };
    const after = { months: { ...before.months, "2026-11": rows(11.5, 10) } };
    const message = monthlyMessage("I-485", before, after, [
      ["family", "Family"],
      ["employment", "Employment"],
    ]);
    assert.deepEqual(message?.lines[1], [
      "Employment",
      "Processing time \u{1F7E2} 10.8 → 10 months\nPending ⚪ 200 → 200\nApproved ⚪ 20 → 20",
    ]);
    assert.equal(
      message?.summary,
      "Family processing time ⚪ 11.5 → 11.5 months, Employment processing time \u{1F7E2} 10.8 → 10 months",
    );
  });
});

describe("formatting", () => {
  it("writes months, missing numbers and whole processing times", () => {
    assert.equal(formatMonth("2026-01"), "January 2026");
    assert.equal(
      compare(null, 5, (value) => String(value)),
      "⚪ 5",
    );
    assert.equal(compare(5, null, String), "⚪ no number");
  });
});

describe("bulletinMessage", () => {
  const bulletin = (
    finalAction: Record<string, Record<string, string>>,
    datesForFiling: Record<string, Record<string, string>> = {},
  ) => ({ url: "", finalAction, datesForFiling });
  const data = (bulletins: Record<string, ReturnType<typeof bulletin>>) => ({
    source: "",
    bulletins,
  });

  it("names the countries that moved, unless all moved alike", () => {
    const november = bulletin({
      F2A: { all: "2026-10-22", mexico: "2026-04-22" },
      F3: { all: "2015-10-22", mexico: "2001-07-15" },
      "EB-2": { all: "C", india: "2013-11-01" },
      "EB-3": { all: "2024-06-15", india: "2014-01-22" },
    });
    const december = bulletin({
      F2A: { all: "2026-11-22", mexico: "2026-05-22" },
      F3: { all: "2015-10-22", mexico: "2002-07-15" },
      "EB-2": { all: "2025-01-01", india: "2013-11-11" },
      "EB-3": { all: "2024-06-15", india: "2014-01-22" },
    });
    const before = data({ "2026-11": november });
    const after = data({ "2026-11": november, "2026-12": december });
    assert.deepEqual(bulletinMessage(before, after), {
      title: "New Visa Bulletin for December 2026",
      lines: [
        [
          "Final Action Dates",
          [
            "\u{1F7E2} F2A: +1 month",
            "\u{1F7E2} F3: Mexico +1 year",
            "\u{1F7E2} EB-2: India +10 days",
            "\u{1F534} EB-2: other countries Current → Jan 1, 2025",
            "⚪ No change for the rest",
          ].join("\n"),
        ],
        ["Dates for Filing", "⚪ No change"],
      ],
      summary:
        "Final Action Dates \u{1F7E2} forward for F2A, F3, EB-2, \u{1F534} back for EB-2",
    });
    // the same bulletin, or an older one filled in, is not news
    assert.equal(bulletinMessage(after, after), null);
    assert.equal(bulletinMessage(data({ "2026-12": december }), after), null);
  });

  it("keeps a chart within the longest field Discord takes", () => {
    const text = fitLines(Array.from({ length: 50 }, () => "x".repeat(40)));
    assert.ok(text.length <= 1024);
    assert.ok(text.endsWith("\nMore on the page"));
  });
});

describe("interviewMessage", () => {
  const post = (name: string, relative: string | null) => ({
    name,
    relative,
    preference: null,
    employment: null,
  });

  it("lists the consulates that moved, and not the ones that stay current", () => {
    const november = {
      london: post("London", "2026-11"),
      guayaquil: post("Guayaquil", "2026-04"),
      nassau: post("Nassau", "2022-12"),
      tokyo: post("Tokyo", "2026-07"),
      warsaw: post("Warsaw", "2026-09"),
      kyiv: post("Kyiv", "2026-11"),
      juba: post("Juba", null),
    };
    const december = {
      london: post("London", "2026-12"),
      guayaquil: post("Guayaquil", "2025-09"),
      nassau: post("Nassau", "2022-12"),
      tokyo: post("Tokyo", "2026-08"),
      warsaw: post("Warsaw", "2026-12"),
      kyiv: post("Kyiv", "2026-10"),
      juba: post("Juba", null),
    };
    const before = { snapshots: { "2026-11-06": november } };
    const after = {
      snapshots: { ...before.snapshots, "2026-12-08": december },
    };
    assert.deepEqual(interviewMessage(before, after), {
      title: "New consulate interview months, December 8, 2026",
      lines: [
        [
          "Spouses, children and parents of US citizens",
          "\u{1F7E2} 2 forward: Warsaw (now current), Tokyo (+1 month)\n\u{1F534} 2 back: Guayaquil (−7 months), Kyiv (was current)",
        ],
        ["Family preference (F1 to F4)", "⚪ No change"],
        ["Employment", "⚪ No change"],
      ],
      summary:
        "\u{1F7E2} forward at 2 consulates, \u{1F534} back at 2 consulates",
    });
    assert.equal(interviewMessage(after, after), null);
  });
});

describe("payload", () => {
  it("pings only the role, and puts a summary in place of the lines", () => {
    const body = payload(
      { title: "New NVC numbers", lines: [["Case creation", "x"]] },
      "https://visawhen.com/nvc",
      "1",
    );
    assert.equal(body.content, "New NVC numbers: Case creation x <@&1>");
    assert.deepEqual(body.allowed_mentions, { parse: [], roles: ["1"] });
    const short = payload(
      { title: "New", lines: [["Long", "x\ny"]], summary: "z" },
      "https://visawhen.com",
      "1",
    );
    assert.equal(short.content, "New: z <@&1>");
  });
});
