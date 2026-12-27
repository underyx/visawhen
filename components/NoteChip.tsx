import type { RenderableProps } from "preact";
import { useId } from "./ids";
import { Group, Text } from "./ui";
import classes from "./NoteChip.module.css";

// A row of chips that each open a note (the NVC page's recent news and
// special cases). From sm up the note is between a tooltip and a dialog
// (Bence's ask): a mouse opens it by hovering, a click opens it until a
// click elsewhere or Escape, and it can hold links. On a phone it is a
// panel across the bottom of the screen with a close button, which stays
// while the page scrolls behind it, so a long note can be read.
//
// Every note is in the page's HTML, hidden, after its chip, so that the Tab
// key reaches what is in it; client/page.ts opens and places it.
//
// The site's conventions for chips and notes (Bence's, from the pass that
// moved the pages' asides into chips):
// - A plain chip, for a piece of news or a special case, has no icon.
// - A warning about our own reading of the numbers (USCIS deciding fewer
//   cases, old data, an interview month not moving) is no chip: it is an
//   open TemporaryNotice under the figure it is about.
// - A row's lead is "Recent news:" or "Special cases:", and nothing else.
//   The rows go in a <Stack gap="xs">, news first.
// - A note's content is <Text size="sm">, or a Stack of them with gap
//   "xs". A note never holds a MoreDetails toggle: the visitor has already
//   asked for it, so details go under a <Divider />. MoreDetails stays for
//   toggles in the page body.

interface NoteChipProps {
  /** The chip's text */
  label: string;
  /** The note's heading, when the label alone is not one: "Stalled" opens
   * "Document review has stalled". Without it the phone panel is headed by
   * the label, and the note from sm up has no heading. */
  title?: string;
}

/** A chip that opens its note on hover (a mouse) or on a tap or click */
export function NoteChip({
  label,
  title,
  children,
}: RenderableProps<NoteChipProps>) {
  const id = useId();
  return (
    <>
      <button
        type="button"
        className={classes.chip}
        data-note={id}
        aria-haspopup="dialog"
        aria-expanded="false"
        aria-controls={id}
      >
        {label}
      </button>
      <div
        id={id}
        role="dialog"
        aria-labelledby={`${id}t`}
        className={classes.note}
        hidden
      >
        <div
          className={
            title === undefined
              ? `${classes.head} ${classes.untitled}`
              : classes.head
          }
        >
          <strong id={`${id}t`}>{title ?? label}</strong>
          <button
            type="button"
            className={classes.close}
            data-close
            aria-label="Close"
          >
            <svg viewBox="0 0 15 15" width="20" height="20" aria-hidden="true">
              <path d="m3.5 3.5 8 8m0-8-8 8" stroke="currentColor" />
            </svg>
          </button>
        </div>
        <div className={classes.body}>{children}</div>
      </div>
    </>
  );
}

/** A lead ("Recent news:") and its chips, flowing as one wrapping line */
export function ChipRow({ lead, children }: RenderableProps<{ lead: string }>) {
  return (
    <Group gap={8}>
      <Text size="sm" fw={600} span>
        {lead}
      </Text>
      {children}
    </Group>
  );
}
