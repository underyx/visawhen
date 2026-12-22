// Backtest the USCIS planning ranges (components/estimate.ts) against what
// USCIS's quarterly reports said later, running the site's code itself:
//
//   bun data/uscis/backtest.ts [FORM ...]
//
// For each category of a form and each quarter t, the range is worked out as
// the page would have in t: from the reports up to the quarter before. The
// real wait of the people who filed in t is the median of the first later
// quarter t+k in which the median case was filed in t or after: the first k
// where the median is at most 3k months, and half a quarter. When no quarter
// has got there yet, all that is known is that the wait is longer than the
// time since t, which still counts as past a range that has already ended;
// the rest are left out. That leaves out more of the recent slow cases than
// of the fast ones, so the recent "later" shares are, if anything, too high
// for ranges that end soon and too low for the others: compare rules on the
// same rows, not years with each other.
//
// Forms given on the command line print their rows one by one.
import { readFileSync } from "node:fs";
import type { Form, UscisData } from "../../api/uscis";
import { categoryRanges, planningRange } from "../../components/estimate";
import { cleanData } from "../../components/uscis";

const data = cleanData(
  JSON.parse(
    readFileSync(new URL("forms.json", import.meta.url), "utf-8"),
  ) as UscisData,
);
const quarters = data.periods.map(({ quarter }) => quarter).sort();
/** The first quarter of the recent slowdowns */
const RECENT = "2024-Q4";

interface Row {
  form: string;
  key: string;
  quarter: string;
  q: number[];
  /** The range without the long-slowdown rule, when the rule moved it */
  plain: number[] | null;
  wait: number | null;
  /** Months since the quarter: the wait is longer, when it is not known */
  since: number;
}

/** The form as it was known before quarter `index` */
function before(form: Form, index: number): Form {
  const known = new Set(quarters.slice(0, index));
  return {
    ...form,
    quarters: Object.fromEntries(
      Object.entries(form.quarters).filter(([quarter]) => known.has(quarter)),
    ),
  };
}

const rows: Row[] = [];
for (const form of data.forms) {
  for (let index = 5; index < quarters.length; index++) {
    // the page's range is for the newest quarter the form has
    if (form.quarters[quarters[index - 1]] === undefined) continue;
    for (const range of categoryRanges(before(form, index))) {
      if (range.suppressed !== null || range.priorityDate) continue;
      let wait: number | null = null;
      for (let k = 0; index + k < quarters.length && wait === null; k++) {
        const median = form.quarters[quarters[index + k]]?.variants.find(
          ({ key }) => key === range.key,
        )?.processingTime;
        if (typeof median === "number" && median <= 3 * k + 1.5) wait = median;
      }
      rows.push({
        form: form.form,
        key: range.key,
        quarter: quarters[index],
        q: range.q,
        plain:
          range.queueMonths === null
            ? null
            : planningRange(range.median, range.level),
        wait,
        since: 3 * (quarters.length - 1 - index) + 1.5,
      });
    }
  }
}

function report(name: string, chosen: Row[]): void {
  const known = chosen.filter(
    ({ wait, since, q }) => wait !== null || since >= q[3],
  );
  const share = (test: (row: Row) => boolean) => {
    const count = known.filter(test).length;
    return `${count} (${Math.round((100 * count) / known.length)}%)`;
  };
  console.log(
    `${name}: ${chosen.length} estimates, ${known.length} with a known outcome.`,
    known.length === 0
      ? ""
      : `Sooner than most likely ${share(
          ({ wait, q }) => wait !== null && wait < q[1],
        )}, later ${share(
          ({ wait, q }) => wait === null || wait > q[3],
        )}; later than could be ${share(({ wait, since, q }) =>
          wait === null ? since >= q[4] : wait > q[4],
        )}.`,
  );
}

report("All", rows);
report(
  `Before ${RECENT}`,
  rows.filter(({ quarter }) => quarter < RECENT),
);
report(
  `Since ${RECENT}`,
  rows.filter(({ quarter }) => quarter >= RECENT),
);
for (const [name, recent] of [
  [`Long slowdowns before ${RECENT}`, false],
  [`Long slowdowns since ${RECENT}`, true],
] as const) {
  const slow = rows.filter(
    ({ plain, quarter }) => plain !== null && quarter >= RECENT === recent,
  );
  report(name, slow);
  report(
    "  the same, without the rule",
    slow.map((row) => ({ ...row, q: row.plain ?? row.q })),
  );
}

for (const name of process.argv.slice(2))
  for (const { form, key, quarter, q, plain, wait, since } of rows)
    if (form === name)
      console.log(
        `${form} ${key} filed ${quarter}: most likely ${q[1].toFixed(
          1,
        )}-${q[3].toFixed(1)}${plain !== null ? " (long slowdown)" : ""}, could be ${q[0].toFixed(
          1,
        )}-${q[4].toFixed(1)}; was ${
          wait === null ? `over ${since}` : wait.toFixed(1)
        }`,
      );
