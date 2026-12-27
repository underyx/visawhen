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
import { ChevronLeftIcon } from "./icons";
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
  sm: ".875rem",
  md: "1.25rem",
  lg: "1.5rem",
  xl: "2.75rem",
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

/** A text whose form numbers, visa classes, lengths ("2-year") and ranges of
 * numbers ("5–16") stay whole: browsers may otherwise end a line after the
 * hyphen of "I-485". */
export function WholeCodes({ children }: { children: string }) {
  return (
    <>
      {children
        .split(/(\b(?:[A-Z]+-\d+[A-Z]?|\d+-year|[\d.]+–[\d.]+)\b)/)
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
 * quiet */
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

/** The link over a page's title to the list the page is from */
export function BackLink({
  href,
  children,
}: RenderableProps<{ href: string }>) {
  return (
    <a href={href} className={classes.back}>
      <ChevronLeftIcon />
      {children}
    </a>
  );
}

/** A status in a box: "filled" has a background, "default" a border */
export function Badge({
  variant = "filled",
  children,
  ...props
}: Props<{ variant?: "filled" | "default" }>) {
  return (
    <span {...styled(props, classes.badge, classes[`badge-${variant}`])}>
      {children}
    </span>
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

/** A table, with its rows as plain <tr>s. One with a `minWidth` scrolls
 * sideways where the screen is narrower, with its first column in view
 * (`pinned`). */
export function Table({
  minWidth,
  pinned = true,
  right,
  spacing,
  style,
  ...props
}: Props<{
  minWidth?: number;
  pinned?: boolean;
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

/** Radio buttons as tabs over a panel, `children`, which shows what the
 * chosen one stands for */
export function TabRadios({
  label,
  data,
  value,
  children,
  ...props
}: Props<
  RenderableProps<{
    label: string;
    data: { value: string; label: string }[];
    value: string;
  }>
>) {
  const name = useId();
  // on a phone, by the letters and the room around each label
  const fitsOneRow =
    data.reduce((width, option) => width + option.label.length + 3, 0) <= 40;
  return (
    <div>
      <p className={classes.tabsLabel} id={`${name}-label`}>
        {label}
      </p>
      <div className={classes.tabbed}>
        <div
          role="radiogroup"
          aria-labelledby={`${name}-label`}
          data-rows={fitsOneRow ? undefined : ""}
          {...styled(props, classes.tabs)}
        >
          {data.map((option) => (
            <label key={option.value} className={classes.tab}>
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={option.value === value}
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
        <div className={classes.tabPanel}>{children}</div>
      </div>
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
  return <div {...styled(props, classes.selectLabel)} />;
}

/** A drop-down list with its label, or an aria-label, over it, a `button`
 * at its right, and a `status`, which screen readers read when it changes,
 * and a `description` under it */
export function NativeSelect({
  label,
  description,
  button,
  status,
  data,
  className,
  visibleFrom,
  hiddenFrom,
  ...props
}: Props<{
  label?: string;
  description?: ComponentChildren;
  button?: ComponentChildren;
  status?: string;
  data: { value: string; label: string; disabled?: boolean }[];
  onChange?: GenericEventHandler<HTMLSelectElement>;
}>) {
  const id = useId();
  const select = (
    <select
      id={id}
      aria-describedby={description ? `${id}d` : undefined}
      {...styled(props, classes.select)}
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
  );
  return (
    <Box
      visibleFrom={visibleFrom}
      hiddenFrom={hiddenFrom}
      className={className}
    >
      {label !== undefined && (
        <label className={classes.selectLabel} htmlFor={id}>
          {label}
        </label>
      )}
      {button === undefined ? (
        select
      ) : (
        <div className={classes.withButton}>
          {select}
          {button}
        </div>
      )}
      {status !== undefined && (
        <div role="status" className={classes.description}>
          {status}
        </div>
      )}
      {description && (
        <div id={`${id}d`} className={classes.description}>
          {description}
        </div>
      )}
    </Box>
  );
}

/** The most options that are all in view as radio buttons */
const MAX_RADIOS = 3;

/** A question with one answer. Up to three options are radio buttons, so that
 * all are in view and one tap picks; more are a drop-down list. */
export function OneOf({
  label,
  name,
  data,
  value,
  onChange,
  className,
}: {
  label: string;
  name: string;
  data: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const id = useId();
  if (data.length > MAX_RADIOS) {
    return (
      <NativeSelect
        className={className}
        label={label}
        name={name}
        data={data}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
    );
  }
  return (
    <div role="radiogroup" aria-labelledby={id} className={className}>
      <InputLabel id={id}>{label}</InputLabel>
      <div className={classes.radios}>
        {data.map((option) => (
          <label key={option.value} className={classes.radio}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            <span>
              <WholeCodes>{option.label}</WholeCodes>
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}

/** A square button with only an icon, the `button` of a NativeSelect. Its
 * `label` says what it does. */
export function IconButton({
  label,
  busy = false,
  onClick,
  children,
}: RenderableProps<{
  label: string;
  busy?: boolean;
  onClick?: () => void;
}>) {
  return (
    <button
      type="button"
      className={classes.iconButton}
      aria-label={label}
      title={label}
      aria-busy={busy}
      onClick={onClick}
    >
      {children}
    </button>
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
