import type { ComponentChildren, RenderableProps } from "preact";
import { ChevronRightIcon } from "./icons";
import classes from "./ListRow.module.css";
import { Highlight, WholeCodes } from "./ui";

// A list of links, each a full-width row: what it is on the left, its number
// on the right.

interface ListRowsProps {
  /** Shows only the first eight until the visitor asks for the rest with
   * this link ("Show all 88 offices") or searches the list: a phone's thumb
   * should not have to pass two hundred rows to get to the page's end */
  limit?: string;
}

/** With one more or two, showing them is shorter than the link to them */
const LIMIT = 8 + 2;

export function ListRows({ limit, children }: RenderableProps<ListRowsProps>) {
  if (Array.isArray(children) && children.length === 0) return null;
  const limited =
    limit !== undefined && Array.isArray(children) && children.length > LIMIT;
  return (
    <div>
      <div
        className={classes.list}
        data-rows
        data-limit={limited ? "" : undefined}
      >
        {children}
      </div>
      {limited && (
        <details>
          <summary className={classes.more}>{limit}</summary>
        </details>
      )}
    </div>
  );
}

/** A row's number, at its right: "8–15 mo", with what it is for under it */
export function RowFigure({ value, note }: { value: string; note?: string }) {
  return (
    <div className={classes.figure}>
      <span className={classes.value}>{value}</span>
      {note !== undefined && (
        <span className={classes.note}>
          <WholeCodes>{note}</WholeCodes>
        </span>
      )}
    </div>
  );
}

/** The label of a row for something with a code: "I-130 Family petition".
 * `name` is null when we do not know what it is. */
export function CodeLabel({
  code,
  name,
}: {
  code: string;
  name: string | null;
}) {
  return (
    <span className={classes.coded}>
      <Highlight component="span" inherit className={classes.code}>
        {code}
      </Highlight>{" "}
      {name !== null && (
        <Highlight component="span" inherit>
          <WholeCodes>{name}</WholeCodes>
        </Highlight>
      )}
    </span>
  );
}

/** The label of a row for a place: its name, and its state or country */
export function PlaceLabel({
  name,
  region,
}: {
  name: string;
  region: string | null;
}) {
  return (
    <>
      <Highlight span inherit className={classes.code}>
        {name}
      </Highlight>
      {region !== null && (
        <Highlight span inherit className={classes.region}>
          {region}
        </Highlight>
      )}
    </>
  );
}

interface Props {
  href: string;
  /** Wraps onto as many lines as it needs */
  label: ComponentChildren;
  /** A quieter line under it */
  detail?: ComponentChildren;
  /** Kept at the right, never shrunk */
  figure?: ComponentChildren;
  /** What a search box finds the row by, normalized (search.ts); without it,
   * by the texts it highlights */
  find?: string;
  /** For a place, which it is found by instead: its names, and its regions,
   * as rankPlace (search.ts) takes them */
  place?: { names: string[]; regions: string[] };
}

export function ListRow({ href, label, detail, figure, find, place }: Props) {
  return (
    <a
      href={href}
      className={classes.row}
      data-find={find}
      data-place={place && JSON.stringify(place)}
    >
      <div className={classes.label}>
        {label}
        {detail !== undefined && <div className={classes.note}>{detail}</div>}
      </div>
      {figure}
      <ChevronRightIcon className={classes.chevron} />
    </a>
  );
}

/** A row like ListRow's for an entry with no page to go to: plain text, not a
 * disabled link, so that keyboards and crawlers do not stop at it. */
export function ListItem({ label, figure }: Pick<Props, "label" | "figure">) {
  return (
    <div className={classes.row}>
      <div className={classes.label}>{label}</div>
      {figure}
    </div>
  );
}
