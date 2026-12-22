import { isIsoDate, validMonth } from "./ranges";

// What the visitor told the page. It lives only in the page's address, after
// the #, so that a filled-in timeline can be bookmarked.

/** What the visitor told the page */
export interface TimelineInputs {
  /** A Milestone.id, or "" for none */
  milestone: string;
  /** Its month, "2026-03", or "" */
  date: string;
  /** A post slug, or "" */
  post: string;
  /** An office slug, or "" */
  office: string;
  /** A Visa Bulletin category key and area key, or "" */
  category: string;
  area: string;
  /** The month of the priority date, "2019-03", or "" */
  priorityDate: string;
}

export const EMPTY_INPUTS: TimelineInputs = {
  milestone: "",
  date: "",
  post: "",
  office: "",
  category: "",
  area: "",
  priorityDate: "",
};

// The answers in the page's address

/** The name each answer goes by in the page's address, after the #
 * ("#milestone=nvc-created&date=2026-03&consulate=manila"), so a
 * filled-in timeline can be bookmarked or shared */
const HASH_KEYS: [keyof TimelineInputs, string][] = [
  ["milestone", "milestone"],
  ["date", "date"],
  ["post", "consulate"],
  ["office", "office"],
  ["category", "category"],
  ["area", "country"],
  ["priorityDate", "priority"],
];

/** The answers as the page's fragment, or "" when nothing is filled in */
export function inputsToHash(inputs: TimelineInputs): string {
  const params = new URLSearchParams();
  for (const [field, key] of HASH_KEYS)
    if (inputs[field] !== "") params.set(key, inputs[field]);
  const query = params.toString();
  return query === "" ? "" : `#${query}`;
}

/** The answers a page's fragment holds. `allowed` lists the values each
 * select offers; a value it does not list, a name the page does not know, a
 * month that is not one, or a month without its milestone count as not
 * answered, so an old or edited link never shows a choice the page lacks.
 * A full date, as links made before the page asked for months have, counts
 * as its month. */
export function inputsFromHash(
  hash: string,
  allowed: Partial<Record<keyof TimelineInputs, readonly string[]>>,
): TimelineInputs {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const inputs = { ...EMPTY_INPUTS };
  for (const [field, key] of HASH_KEYS) {
    const value = params.get(key) ?? "";
    const options = allowed[field];
    inputs[field] =
      options !== undefined
        ? options.includes(value)
          ? value
          : ""
        : isIsoDate(value)
          ? value.slice(0, 7)
          : (validMonth(value, null) ?? "");
  }
  if (inputs.milestone === "") inputs.date = "";
  return inputs;
}
