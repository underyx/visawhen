import type { ComponentChildren, RenderableProps } from "preact";
import classes from "./Stats.module.css";

// A few figures: on a phone a row each, with what it is on the left and the
// figure on the right; side by side from sm up. In a Sign they are the
// page's answer; elsewhere they sit in a quiet box.

export interface StatProps {
  label: string;
  /** A quieter line under the label: what or whom it covers */
  detail?: string;
  /** Text set big, or null when there is no figure: the line says why */
  value: string | null;
  /** The line that goes with the value, such as how it changed */
  line: ComponentChildren;
  /** A colour for the line: "dimmed", "good", "bad" */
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
    <div className={classes.stat}>
      <dt className={classes.label}>
        {label}
        {detail !== undefined && (
          <span className={classes.detail}>{detail}</span>
        )}
      </dt>
      {value !== null && <dd className={classes.value}>{value}</dd>}
      {line !== null && line !== undefined && (
        <dd
          className={
            value === null ? `${classes.line} ${classes.alone}` : classes.line
          }
          style={{ color: `var(--vw-${lineColor})` }}
        >
          {line}
        </dd>
      )}
    </div>
  );
}

/** What the figures sit in. `plain`: in a Sign, which is the box already. */
export function Stats({
  plain = false,
  children,
}: RenderableProps<{ plain?: boolean }>) {
  return (
    <dl className={plain ? classes.stats : `${classes.stats} ${classes.box}`}>
      {children}
    </dl>
  );
}
