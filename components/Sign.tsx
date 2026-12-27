import { type ComponentChildren, Fragment, type RenderableProps } from "preact";
import classes from "./Sign.module.css";

// The violet sign: a page's answer, and the one loud thing on it. A page has
// at most one. It holds either one answer (SignAnswer) or a few figures side
// by side (Stats), and says in a few words what they are. What needs a longer
// text, a link or a warning goes under it.

export function Sign({
  lead,
  foot,
  children,
}: RenderableProps<{
  /** What the answer is, over it: "If you file today, decided" */
  lead?: ComponentChildren;
  /** A line or two under it */
  foot?: ComponentChildren;
}>) {
  return (
    <div className={classes.sign}>
      {lead !== undefined && <p className={classes.lead}>{lead}</p>}
      {children}
      {foot !== undefined && foot !== null && foot !== false && (
        <p className={classes.foot}>{foot}</p>
      )}
    </div>
  );
}

/** The answer itself: "Aug 2027 – Jul 2028". It may break after the dash, and
 * nowhere else: the other spaces are no-break ones. Each word is an element,
 * which turns over when it changes (client/motion.ts). */
export function SignAnswer({ children }: { children: string }) {
  return (
    <p className={classes.answer} data-flaps="">
      {children.split(" ").map((line, at) => (
        <Fragment key={at}>
          {at > 0 && " "}
          <span className={classes.unbroken}>
            {line.split("\u00a0").map((word, index) => (
              <Fragment key={index}>
                {index > 0 && "\u00a0"}
                <span>{word}</span>
              </Fragment>
            ))}
          </span>
        </Fragment>
      ))}
    </p>
  );
}
