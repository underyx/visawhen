import type {
  AllHTMLAttributes,
  CSSProperties,
  ComponentChildren,
  ComponentProps,
  GenericEventHandler,
  JSX,
  Ref,
  RenderableProps,
} from "preact";
import { useId } from "./ids";
import classes from "./ui.module.css";

// The site's own building blocks: text, layout, boxes and form controls, each
// a plain element with a class from ui.module.css. A page renders them
// once, at build time, and only the ones inside an island (islands.tsx) again
// in the browser, so they hold no state.

type Size = "xs" | "sm" | "md" | "lg" | "xl";

/** The gaps and paddings a size stands for, in rem */
const SPACING: Record<Size, string> = {
  xs: ".625rem",
  sm: ".75rem",
  md: "1rem",
  lg: "1.25rem",
  xl: "2rem",
};

type Length = Size | number | string;

/** A size's name, a number of pixels, or any CSS length */
function length(value: Length): string {
  if (typeof value === "number") return value === 0 ? "0" : `${value}px`;
  return SPACING[value as Size] ?? value;
}

/** The colours of the text and of the boxes, by the name the pages use */
const COLORS: Record<string, string> = {
  dimmed: "var(--vw-dimmed)",
  good: "var(--vw-good)",
  bad: "var(--vw-bad)",
};

/** The breakpoints of `visibleFrom` and `hiddenFrom` in use */
type Breakpoint = "xs" | "sm" | "md";

/** Style props any building block takes */
interface StyleProps {
  /** Colour: "dimmed", "good", "bad" */
  c?: string;
  /** Weight */
  fw?: number;
  /** Italics */
  fs?: "italic";
  fz?: Size;
  /** Line height */
  lh?: number;
  ta?: "right" | "left" | "center";
  mt?: Length;
  p?: Length;
  /** Maximum width */
  maw?: string;
  visibleFrom?: Breakpoint;
  hiddenFrom?: Breakpoint;
  className?: string;
  style?: CSSProperties;
}

function cx(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(" ");
}

/** The class and style attributes the style props stand for, and the other
 * props as they are */
function styled<P extends StyleProps>(
  {
    c,
    fw,
    fs,
    fz,
    lh,
    ta,
    mt,
    p,
    maw,
    visibleFrom,
    hiddenFrom,
    className,
    style,
    ...rest
  }: P,
  ...names: (string | false | undefined)[]
) {
  const all: Record<string, unknown> = {
    color: c === undefined ? undefined : (COLORS[c] ?? c),
    fontWeight: fw,
    fontStyle: fs,
    lineHeight: lh,
    textAlign: ta,
    marginTop: mt === undefined ? undefined : length(mt),
    padding: p === undefined ? undefined : length(p),
    maxWidth: maw,
    ...style,
  };
  const set = Object.entries(all).filter(([, value]) => value !== undefined);
  return {
    // the rest are attributes, which Props has checked
    ...(rest as object),
    className:
      cx(
        ...names,
        fz !== undefined && classes[`fz-${fz}`],
        visibleFrom !== undefined && classes[`from-${visibleFrom}`],
        hiddenFrom !== undefined && classes[`to-${hiddenFrom}`],
        className,
      ) || undefined,
    style:
      set.length === 0 ? undefined : (Object.fromEntries(set) as CSSProperties),
  };
}

type Tag = JSX.ElementType;
/** A building block's own props, its style props, and any attribute of the
 * element it renders */
type Props<P = object> = RenderableProps<
  P &
    StyleProps & { component?: Tag } & Omit<
      AllHTMLAttributes<HTMLElement>,
      | "size"
      | "label"
      | "title"
      | "icon"
      | "onChange"
      | "data"
      | "wrap"
      | "span"
      | keyof StyleProps
    > & { ref?: Ref<never> }
>;

export function Box({ component: Component = "div", ...props }: Props) {
  return <Component {...styled(props)} />;
}

export function Text({
  component,
  span = false,
  inherit = false,
  size,
  ...props
}: Props<{ span?: boolean; inherit?: boolean; size?: Size }>) {
  const Component = component ?? (span ? "span" : "p");
  return (
    <Component
      {...styled(
        props,
        inherit ? classes.inherit : classes.text,
        size !== undefined && size !== "md" && classes[`text-${size}`],
      )}
    />
  );
}

export function Title({
  order = 1,
  size,
  ...props
}: Props<{ order?: 1 | 2 | 3 | 4; size?: "h3" | "h4" | "h5" }>) {
  const Component = `h${order}` as Tag;
  return (
    <Component
      {...styled(props, classes.title, classes[size ?? `h${order}`])}
    />
  );
}

export function Anchor({ component: Component = "a", ...props }: Props) {
  return <Component {...styled(props, classes.anchor)} />;
}

export function Stack({
  gap = "md",
  align,
  style,
  ...props
}: Props<{ gap?: Length; align?: string }>) {
  return (
    <div
      {...styled(
        { ...props, style: { alignItems: align, ...style } },
        classes.stack,
        classes[`gap-${gap}`] ?? undefined,
      )}
    />
  );
}

export function Group({
  gap = "md",
  align,
  justify,
  wrap,
  grow = false,
  style,
  ...props
}: Props<{
  gap?: Length;
  align?: string;
  justify?: string;
  wrap?: "nowrap";
  grow?: boolean;
}>) {
  return (
    <div
      {...styled(
        {
          ...props,
          style: {
            alignItems: align,
            justifyContent: justify,
            flexWrap: wrap,
            ...style,
          },
        },
        classes.group,
        grow && classes.grow,
        classes[`gap-${gap}`] ?? undefined,
      )}
    />
  );
}

export function Paper({ component: Component = "div", ...props }: Props) {
  return <Component {...styled(props, classes.paper)} />;
}

export function Divider() {
  return <hr className={classes.divider} />;
}

/** Words that stay on one line, such as a date */
export function NoWrap(props: Props) {
  return <span {...styled(props, classes.noWrap)} />;
}

/** A text whose form numbers and visa classes stay whole: browsers may
 * otherwise end a line after the hyphen of "I-485". */
export function WholeCodes({ children }: { children: string }) {
  return (
    <>
      {children
        .split(/(\b[A-Z]+-\d+[A-Z]?\b)/)
        .map((part, i) =>
          i % 2 === 1 ? <NoWrap key={i}>{part}</NoWrap> : part,
        )}
    </>
  );
}

export function VisuallyHidden(props: Props) {
  return <span {...styled(props, classes.hidden)} />;
}

/** A notice: "yellow" and "orange" ones are highlighted, "gray" ones are
 * white slips */
export function Alert({
  color,
  icon,
  title,
  children,
  ...props
}: Props<{
  color?: string;
  icon?: ComponentChildren;
  title?: ComponentChildren;
}>) {
  const id = useId();
  return (
    <div
      aria-labelledby={title === undefined ? undefined : id}
      {...styled(
        props,
        classes.alert,
        (color === "yellow" || color === "orange") && classes.highlighted,
      )}
    >
      {icon !== undefined && <div className={classes.alertIcon}>{icon}</div>}
      <div className={classes.alertBody}>
        {title !== undefined && (
          <div id={id} className={classes.alertTitle}>
            {title}
          </div>
        )}
        <div>{children}</div>
      </div>
    </div>
  );
}

export type AlertProps = ComponentProps<typeof Alert>;

/** A link that looks like a button, with an icon before its text */
export function Button({
  component: Component = "a",
  leftSection,
  children,
  ...props
}: Props<{
  leftSection?: ComponentChildren;
}>) {
  return (
    <Component {...styled(props, classes.button)}>
      {leftSection}
      <span>{children}</span>
    </Component>
  );
}

/** A code, a figure or a status in a box. `color` "ink" or "gray";
 * "light" and "filled" have a background, "outline" a border. */
export function Badge({
  component: Component = "div",
  size,
  variant = "filled",
  color = "ink",
  children,
  ...props
}: Props<{
  size?: string;
  variant?: string;
  color?: string;
}>) {
  return (
    <Component
      {...styled(
        props,
        classes.badge,
        size === "lg" ? classes.badgeLarge : classes.badgeWrapping,
        classes[`badge-${variant}-${color}`] ?? classes[`badge-${variant}`],
      )}
    >
      <span>{children}</span>
    </Component>
  );
}

/** Text in which the search box's script (client/search.ts) marks what the
 * visitor typed */
export function Highlight({
  ...props
}: Props<{
  span?: boolean;
  inherit?: boolean;
  size?: Size;
}>) {
  return <Text data-hl {...props} />;
}

/** A row of a list that leads to a page */
export function NavLink({
  component: Component = "a",
  label,
  rightSection,
  classNames,
  ...props
}: Props<{
  label?: ComponentChildren;
  rightSection?: ComponentChildren;
  classNames?: { label?: string };
}>) {
  return (
    <Component {...styled(props, classes.navLink)}>
      <div className={cx(classes.navLinkLabel, classNames?.label)}>{label}</div>
      {rightSection !== undefined && (
        <div className={cx(classes.navLinkRight, "row-badge")}>
          {rightSection}
        </div>
      )}
    </Component>
  );
}

/** A table, with its rows as plain <tr>s. One with a `minWidth` scrolls
 * sideways where the screen is narrower, with its first column in view
 * (`pinned`). */
export function Table({
  minWidth,
  pinned = true,
  striped = false,
  right,
  spacing,
  style,
  ...props
}: Props<{
  minWidth?: number;
  pinned?: boolean;
  striped?: boolean;
  /** The columns that are set to the right: the "last" one, or all but the
   * first, which are "numbers" */
  right?: "last" | "numbers";
  /** The room at a cell's sides, in pixels */
  spacing?: number;
}>) {
  const table = (
    <table
      {...styled(
        {
          ...props,
          style: {
            "--cell": spacing === undefined ? undefined : `${spacing}px`,
            ...style,
          } as CSSProperties,
        },
        classes.table,
        striped && classes.striped,
        right !== undefined && classes[right],
      )}
    />
  );
  if (minWidth === undefined) return table;
  return (
    // it can take the focus, so that the keyboard can scroll it
    <div className={cx(classes.scroll, pinned && classes.pinned)} tabIndex={0}>
      <div style={{ minWidth: length(minWidth) }}>{table}</div>
    </div>
  );
}

/** Radio buttons as a row of chips */
export function ChipRadios({
  data,
  value,
  ...props
}: Props<{ data: { value: string; label: string }[]; value: string }>) {
  const name = useId();
  return (
    <div role="radiogroup" {...styled(props, classes.chips)}>
      {data.map((option) => (
        <label key={option.value} className={classes.chip}>
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={option.value === value}
          />
          <span>
            <svg viewBox="0 0 10 7" fill="none" aria-hidden="true">
              <path
                d="M4 4.586L1.707 2.293A1 1 0 1 0 .293 3.707l3 3a.997.997 0 0 0 1.414 0l5-5A1 1 0 1 0 8.293.293L4 4.586z"
                fill="currentColor"
              />
            </svg>
            {option.label}
          </span>
        </label>
      ))}
    </div>
  );
}

/** A search box with its label and an icon in it */
export function TextInput({
  label,
  leftSection,
  ...props
}: Props<{
  label: string;
  leftSection?: ComponentChildren;
}>) {
  const id = useId();
  return (
    <div>
      <label className={classes.inputLabel} htmlFor={id}>
        {label}
      </label>
      <div className={classes.inputBox}>
        <span className={classes.inputIcon}>{leftSection}</span>
        <input id={id} {...styled(props, classes.input)} />
      </div>
    </div>
  );
}

/** The label of a group of controls */
export function InputLabel(props: Props) {
  return <div {...styled(props, classes.selectLabel, classes["text-sm"])} />;
}

/** A drop-down list with its label, or an aria-label, over it, and a
 * `description` under it */
export function NativeSelect({
  label,
  description,
  data,
  className,
  size = "sm",
  visibleFrom,
  hiddenFrom,
  ...props
}: Props<{
  label?: string;
  description?: ComponentChildren;
  data: { value: string; label: string; disabled?: boolean }[];
  size?: "sm" | "md";
  onChange?: GenericEventHandler<HTMLSelectElement>;
}>) {
  const id = useId();
  return (
    <Box
      visibleFrom={visibleFrom}
      hiddenFrom={hiddenFrom}
      className={className}
    >
      {label !== undefined && (
        <label
          className={cx(
            classes.selectLabel,
            size === "sm" && classes["text-sm"],
          )}
          htmlFor={id}
        >
          {label}
        </label>
      )}
      <select
        id={id}
        aria-describedby={description ? `${id}d` : undefined}
        {...styled(props, classes.select, size === "sm" && classes.selectSmall)}
      >
        {data.map((option) => (
          <option
            key={option.value}
            value={option.value}
            disabled={option.disabled}
          >
            {option.label}
          </option>
        ))}
      </select>
      {description && (
        <div id={`${id}d`} className={classes.description}>
          {description}
        </div>
      )}
    </Box>
  );
}

/** A row of joined buttons of which one is on */
export function SegmentedControl({
  data,
  value,
  onChange,
  size,
  ...props
}: Props<{
  data: { value: string; label: string }[];
  value: string;
  onChange?: (value: string) => void;
  size?: string;
}>) {
  const name = useId();
  return (
    <div
      role="radiogroup"
      {...styled(
        props,
        classes.segments,
        size === "xs" && classes.segmentsSmall,
      )}
    >
      {data.map((option) => (
        <label key={option.value} className={classes.segment}>
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={option.value === value}
            onChange={onChange && (() => onChange(option.value))}
          />
          <span>{option.label}</span>
        </label>
      ))}
    </div>
  );
}
