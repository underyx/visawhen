import { Text } from "./ui";
import type { CSSProperties, ComponentChildren, RenderableProps } from "preact";
import classes from "./Stats.module.css";

// The headline figures of a page, as a strip of boxes (UscisStats, the
// interview-scheduling card): a caption, a big value and a line under it.

// a non-breaking space keeps the boxes the same height when one has no
// line to show under its value
const NO_LINE = " ";

/** A box's big figure. Not a heading: screen readers' heading lists would
 * read "5.2 years" and "78%" as section titles. */
function StatValue({ children }: RenderableProps<object>) {
  return <Text className={classes.boxValue}>{children}</Text>;
}

/** A box's value when there is none to show, with why. */
export function NotShown({ children }: RenderableProps<object>) {
  return (
    <Text fw={700} lh={1.3} mt={2}>
      {children}
    </Text>
  );
}

export interface StatProps {
  label: string;
  /** A quieter line under the label: what or whom it covers */
  detail?: string;
  /** A string is set big (StatValue); anything else is placed as it is */
  value: ComponentChildren;
  /** The line under the value: text, or text with a chip after it
   * (NoteChip), such as a change with a note on what it means */
  line: ComponentChildren;
  /** A colour for the line: "dimmed", "teal.9", "red.9" */
  lineColor?: string;
}

export function Stat({
  label,
  detail,
  value,
  line,
  lineColor = "dimmed",
}: StatProps) {
  return (
    <div className={classes.box}>
      <Text className={classes.boxLabel}>
        {label}
        {detail !== undefined && (
          <span className={classes.detail}>{detail}</span>
        )}
      </Text>
      {/* one element, whatever the value is: the box's three parts take
          the strip's three rows (Stats.module.css) */}
      {typeof value === "string" ? (
        <StatValue>{value}</StatValue>
      ) : (
        <div>{value}</div>
      )}
      {/* a div: a chip's note opens inside the line. The line's size is
          xs, which Stats.module.css counts on to centre a chip on it. */}
      <Text size="xs" c={lineColor} component="div" className={classes.line}>
        {line ?? NO_LINE}
      </Text>
    </div>
  );
}

interface StatsProps {
  /** How many boxes go in a row from sm up (4), and on a phone (2) */
  columns?: number;
  phoneColumns?: number;
}

/** The strip the boxes sit in. */
export function Stats({
  columns,
  phoneColumns,
  children,
}: RenderableProps<StatsProps>) {
  const style = {
    "--stat-columns": columns,
    "--stat-columns-phone": phoneColumns,
  } as CSSProperties;
  return (
    <div className={classes.boxes} style={style}>
      {children}
    </div>
  );
}
