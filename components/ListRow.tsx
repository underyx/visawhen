import { Highlight, NavLink } from "./ui";
import type { ComponentChildren, RenderableProps } from "preact";
import classes from "./ListRow.module.css";

interface ListRowsProps {
  /** Two rows side by side on a wide screen, for rows with a short label (a
   * city): in one column their badge sits a screen's width away from it */
  twoColumns?: boolean;
  /** Every row's label is a CodeLabel */
  codes?: boolean;
}

/** The box the rows sit in. */
export function ListRows({
  twoColumns = false,
  codes = false,
  children,
}: RenderableProps<ListRowsProps>) {
  return (
    <div
      className={[
        classes.list,
        twoColumns && classes.twoColumns,
        codes && classes.codes,
      ]
        .filter(Boolean)
        .join(" ")}
      data-rows
    >
      {children}
    </div>
  );
}

/** A row's number, at its right: "8–15 mo", with what it is for under it */
export function RowFigure({ value, note }: { value: string; note?: string }) {
  return (
    <div className={classes.figure}>
      <span className={classes.value}>{value}</span>
      {note !== undefined && <span className={classes.figureNote}>{note}</span>}
    </div>
  );
}

interface CodeLabelProps {
  /** "I-130", "CR1/IR1" */
  code: string;
  /** What it is, in plain words; null when we do not know */
  name: string | null;
  /** A small line under it, such as the form's official title */
  note?: ComponentChildren;
}

/** The label of a row for something with a code, in a list with codes
 * (ListRows): the codes make a column of their own, so that the names all
 * start at one edge. */
export function CodeLabel({ code, name, note }: CodeLabelProps) {
  return (
    <>
      <Highlight component="span" className={classes.code}>
        {code}
      </Highlight>
      <div className={classes.name}>
        {name === null ? (
          <span className={classes.unknown}>No description</span>
        ) : (
          <Highlight component="span">{name}</Highlight>
        )}
        {note !== undefined && <span className={classes.note}>{note}</span>}
      </div>
    </>
  );
}

interface Props {
  href: string;
  /** Wraps onto as many lines as it needs */
  label: ComponentChildren;
  /** Kept at the right, never shrunk */
  rightSection?: ComponentChildren;
  /** What a search box finds the row by, normalized (search.ts); without it,
   * by the texts it highlights */
  find?: string;
  /** For a place, which it is found by instead: its names, and its regions,
   * as rankPlace (search.ts) takes them */
  place?: { names: string[]; regions: string[] };
}

export function ListRow({ href, label, rightSection, find, place }: Props) {
  return (
    <NavLink
      href={href}
      data-find={find}
      data-place={place && JSON.stringify(place)}
      label={label}
      rightSection={rightSection}
      className={classes.row}
      classNames={{ label: classes.label }}
    />
  );
}

/** A row like ListRow's for an entry with no page to go to: plain text, not a
 * disabled link, so that keyboards and crawlers do not stop at it. */
export function ListItem({
  label,
  rightSection,
}: Pick<Props, "label" | "rightSection">) {
  return (
    <div className={`${classes.row} ${classes.item}`}>
      <div className={classes.label}>{label}</div>
      {rightSection}
    </div>
  );
}
