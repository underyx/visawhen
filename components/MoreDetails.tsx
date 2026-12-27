import { Stack } from "./ui";
import type { RenderableProps } from "preact";
import classes from "./MoreDetails.module.css";

// Notices and warnings open with a one- or two-sentence summary in plain
// English, since most visitors read English as a second language; the dates,
// the exact wording of the sources and the caveats go in here, closed until
// the visitor asks for them. A native <details>: it opens before the page's
// scripts have loaded, and its text stays in the prerendered HTML.

export default function MoreDetails({
  label = "Details",
  name,
  children,
}: RenderableProps<{
  label?: string;
  /** The toggle's name for screen readers, where several on one page share
   * the visible label: "Details: Visa services paused at this embassy". It
   * starts with the label, so a visitor who says the label to voice control
   * still finds it. */
  name?: string;
}>) {
  return (
    <details>
      <summary aria-label={name}>{label}</summary>
      <Stack gap="xs">{children}</Stack>
    </details>
  );
}

/** A whole section behind its heading, for the numbers that few visitors
 * need: a chart of ten years, a table of every month. Sections one after
 * another go in a Folds. */
export function Fold({ title, children }: RenderableProps<{ title: string }>) {
  return (
    <details className={classes.fold}>
      <summary>
        <h2>{title}</h2>
      </summary>
      <div className={classes.body}>
        <Stack gap="sm">{children}</Stack>
      </div>
    </details>
  );
}

export function Folds({ children }: RenderableProps<object>) {
  return <div className={classes.folds}>{children}</div>;
}
