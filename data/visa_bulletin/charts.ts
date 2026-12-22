// What the Visa Bulletin's charts are made of: the chargeability areas, the
// categories and the cells, as State writes them and as data.json keeps them.

const MONTHS = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
];
// "01JAN08"; the year has two digits
const DATE_PATTERN = /^(?<day>\d{1,2})(?<month>[A-Z]{3})(?<year>\d{2})$/;

// The chargeability areas, by a word of their column's heading
export const AREAS: Record<string, RegExp> = {
  all: /all chargeability/,
  china: /china/,
  india: /india/,
  mexico: /mexico/,
  philippines: /philippines/,
  "el-salvador-guatemala-honduras": /el salvador/,
  vietnam: /vietnam/,
};
// The areas in the order of State's columns, since 2023-10
export const AREA_ORDER = ["all", "china", "india", "mexico", "philippines"];
// The categories, by the start of their row's label, lowercased
const FAMILY_CATEGORIES: Record<string, RegExp> = {
  F1: /^f1$/,
  F2A: /^f2a$/,
  F2B: /^f2b$/,
  F3: /^f3$/,
  F4: /^f4$/,
};
const EMPLOYMENT_CATEGORIES: Record<string, RegExp> = {
  "EB-1": /^1st$/,
  "EB-2": /^2nd$/,
  "EB-3": /^3rd$/,
  // EB-3 for jobs that need less than two years of training or experience
  EW: /^other workers$/,
  "EB-4": /^4th$/,
  // EB-4 for religious workers other than ministers
  SR: /^certain religious workers$/,
  // the EB-5 rows since the EB-5 Reform and Integrity Act of 2022; in May
  // 2022 alone, the regional center investors (I5 and R5) had a row of their
  // own, "5th Unreserved (I5 and R5)"
  "EB-5-unreserved-regional-center": /^5th unreserved.*\bi5 and r5\b/,
  "EB-5-unreserved": /^5th unreserved/,
  "EB-5-rural": /^5th set aside.*rural/,
  "EB-5-high-unemployment": /^5th set aside.*high unemployment/,
  "EB-5-infrastructure": /^5th set aside.*infrastructure/,
  // and before it; until October 2015, the regional center row was
  // "5th Targeted Employment Areas/ Regional Centers and Pilot Programs"
  "EB-5-non-regional-center": /^5th non-regional center/,
  "EB-5-regional-center": /^5th (regional center|targeted employment areas)/,
};

// One chart: category -> area -> "2020-01-22", "C" or "U"
export type Chart = Record<string, Record<string, string>>;
export type Kind = "family" | "employment";

/** A page that does not look like a Visa Bulletin we know how to read */
export class ParseError extends Error {}

/** A cell: "C", "U", or a date as "2008-01-01". */
export function parseValue(text: string, bulletinYear: number): string {
  const value = text.toUpperCase().replaceAll(" ", "").replace(/\*+$/, "");
  if (value === "C" || value === "U") return value;
  const match = DATE_PATTERN.exec(value);
  const monthIndex = match ? MONTHS.indexOf(match.groups!.month) : -1;
  if (match === null || monthIndex === -1) {
    throw new ParseError(`cannot read the cell ${JSON.stringify(text)}`);
  }
  let year = 2000 + Number(match.groups!.year);
  // two-digit years: the cutoff dates of 2015 go back to the early 1990s
  if (year > bulletinYear + 1) year -= 100;
  const day = Number(match.groups!.day);
  const date = new Date(Date.UTC(year, monthIndex, day));
  if (day < 1 || date.getUTCMonth() !== monthIndex) {
    throw new ParseError(
      `cannot read the cell ${JSON.stringify(text)}: day is out of range for month`,
    );
  }
  return date.toISOString().slice(0, 10);
}

/** A date of a chart as State writes it: "2008-01-01" is "01JAN08" */
export const asCell = (date: string) =>
  `${date.slice(8)}${MONTHS[Number(date.slice(5, 7)) - 1]}${date.slice(2, 4)}`;

function matchLabel(
  label: string,
  patterns: Record<string, RegExp>,
): string | null {
  const normalized = label
    .toLowerCase()
    .replace(/[^a-z0-9%,.:()\- ]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .join(" ")
    .replace(/^[ *.]+|[ *.]+$/g, "");
  for (const [key, pattern] of Object.entries(patterns)) {
    if (pattern.test(normalized)) return key;
  }
  return null;
}

/** A row's ("family" or "employment", its category), or null */
export function rowCategory(label: string): [Kind, string] | null {
  const family = matchLabel(label, FAMILY_CATEGORIES);
  if (family !== null) return ["family", family];
  const employment = matchLabel(label, EMPLOYMENT_CATEGORIES);
  if (employment !== null) return ["employment", employment];
  return null;
}
