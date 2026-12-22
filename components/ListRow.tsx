import { Badge, Highlight, NavLink, Text } from "@mantine/core";
import Link from "next/link";
import React from "react";
import classes from "./ListRow.module.css";

interface ListRowsProps {
  /** Two rows side by side on a wide screen, for rows with a short label (a
   * city): in one column their badge sits a screen's width away from it */
  twoColumns?: boolean;
}

/** The box the rows sit in. */
export function ListRows({
  twoColumns = false,
  children,
}: React.PropsWithChildren<ListRowsProps>) {
  return (
    <div
      className={
        twoColumns ? `${classes.list} ${classes.twoColumns}` : classes.list
      }
    >
      {children}
    </div>
  );
}

/** A row's number, at its right: "8–15 mo", with what it is for under it */
export function RowFigure({ value, note }: { value: string; note?: string }) {
  return (
    <div className={classes.figure}>
      <Badge size="lg" variant="outline" color="gray" fw={500}>
        {value}
      </Badge>
      {note !== undefined && (
        <Text span size="xs" c="dimmed" ta="right">
          {note}
        </Text>
      )}
    </div>
  );
}

interface CodeLabelProps {
  /** "I-130", "CR1/IR1" */
  code: string;
  /** What it is, in plain words, running on from the code */
  name: string;
  /** A small line under it, such as the form's official title */
  note?: React.ReactNode;
  /** What the visitor typed in the search box, to highlight */
  term: string;
  /** The code's badge as an outline, for a row that leads nowhere */
  quiet?: boolean;
}

/** The label of a row for something with a code: the code as a badge in the
 * line of its name, so that a long name wraps under the badge instead of
 * starting on a line of its own on a phone. */
export function CodeLabel({
  code,
  name,
  note,
  term,
  quiet = false,
}: CodeLabelProps) {
  return (
    <>
      <Badge
        size="lg"
        component="span"
        className={classes.code}
        color={quiet ? "gray" : "ink"}
        variant={quiet ? "outline" : "light"}
      >
        <Highlight highlight={term} component="span" inherit>
          {code}
        </Highlight>
      </Badge>{" "}
      <Highlight highlight={term} component="span">
        {name}
      </Highlight>
      {note !== undefined && <span className={classes.note}>{note}</span>}
    </>
  );
}

interface Props {
  href: string;
  /** Wraps onto as many lines as it needs */
  label: React.ReactNode;
  /** Kept at the right, never shrunk */
  rightSection?: React.ReactNode;
  /** For a CodeLabel with a RowFigure: on a phone the two share the first
   * line, and the name gets the row's whole width under them */
  coded?: boolean;
  /** Navigate with a full page load instead of next/link. The consulate
   * pages need this: their per-page _next/data JSON is not deployed (it
   * would push the site over Cloudflare's 20,000-file limit), so a Link
   * would prefetch the missing JSON on hover and, on click, fetch it again
   * just to 404 and fall back to the same hard navigation. */
  hardNavigation?: boolean;
}

export function ListRow({
  href,
  label,
  rightSection,
  coded = false,
  hardNavigation = false,
}: Props) {
  const shared = {
    href,
    label,
    rightSection,
    className: coded ? `${classes.row} ${classes.coded}` : classes.row,
    classNames: { label: classes.label },
  };
  return hardNavigation ? (
    <NavLink component="a" {...shared} />
  ) : (
    <NavLink component={Link} {...shared} />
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
