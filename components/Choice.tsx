import type { CSSProperties, ComponentChildren } from "preact";
import { OutOfView, scriptUrls } from "../site/context";
import { NativeSelect, SegmentedControl, TabRadios } from "./ui";

// The parts of a page that have one version per option of a control, such as
// a table per country: the page has them all, and client/choose.ts shows the
// one that is picked. Without it the page shows the one it opens with.

interface ControlProps {
  /** What the control chooses, as its Choices name it */
  name: string;
  options: { value: string; label: string }[];
  /** The option the page opens with; the first when left out */
  chosen?: string;
}

function Script() {
  return <script type="module" async src={scriptUrls("choose")[0]} />;
}

/** The control as a row of joined buttons */
export function ChoiceButtons({
  name,
  options,
  chosen = options[0].value,
  ...props
}: ControlProps & { style?: CSSProperties; visibleFrom?: "sm" }) {
  return (
    <>
      <SegmentedControl
        data={options}
        value={chosen}
        data-choose={name}
        {...props}
      />
      <Script />
    </>
  );
}

/** The control as tabs, joined to what they change: `children` of the chosen
 * option or, with `around`, one content that has Choices of its own in it, such
 * as a list whose numbers alone change. Every option is in view, also on a
 * phone, where the tabs take a few rows. With one option there are no tabs, and
 * nothing around the content. */
export function ChoiceTabs<T extends { key: string; name: string }>({
  name,
  label,
  options,
  chosen = options[0].key,
  ...props
}: {
  name: string;
  label: string;
  options: readonly T[];
  chosen?: string;
} & (
  | { around?: false; children: (option: T) => ComponentChildren }
  | { around: true; children: ComponentChildren }
)) {
  const content = props.around ? (
    <>{props.children}</>
  ) : (
    <Choices name={name} options={options} chosen={chosen}>
      {props.children}
    </Choices>
  );
  if (options.length === 1) return content;
  return (
    <TabRadios
      label={label}
      data={options.map((option) => ({
        value: option.key,
        label: option.name,
      }))}
      value={chosen}
      data-choose={name}
    >
      {content}
      <Script />
    </TabRadios>
  );
}

/** The control as a drop-down list */
export function ChoiceSelect({
  name,
  options,
  label,
  ...props
}: Omit<ControlProps, "chosen"> & { label: string; hiddenFrom?: "sm" }) {
  return (
    <>
      <NativeSelect
        label={label}
        data={options}
        data-choose={name}
        {...props}
      />
      <Script />
    </>
  );
}

/** What the page shows for each option of a control: `children` of the
 * option, of which only the chosen one's is in view. With one option there is
 * no control, and nothing around it. */
export function Choices<T extends { key: string }>({
  name,
  options,
  chosen = options[0].key,
  inline = false,
  children,
}: {
  name: string;
  options: readonly T[];
  chosen?: string;
  /** Whether they are part of a line of text */
  inline?: boolean;
  children: (option: T) => ComponentChildren;
}) {
  if (options.length === 1) return <>{children(options[0])}</>;
  const Element = inline ? "span" : "div";
  return options.map((option) => (
    <Element
      key={option.key}
      data-choice={name}
      data-value={option.key}
      hidden={option.key !== chosen}
    >
      <OutOfView.Provider value={option.key !== chosen}>
        {children(option)}
      </OutOfView.Provider>
    </Element>
  ));
}

/** A piece of a line of text that depends on what is chosen */
export function ChosenText({
  options,
  ...props
}: {
  name: string;
  options: { key: string; text: string }[];
  chosen?: string;
}) {
  // often the same for all of them
  if (options.every(({ text }) => text === options[0].text))
    return <>{options[0].text}</>;
  return (
    <Choices options={options} inline {...props}>
      {({ text }) => text}
    </Choices>
  );
}

/** The attributes of a table's row that is in bold while its option is the
 * chosen one */
export function chosenRow(name: string, value: string, isChosen: boolean) {
  return {
    "data-row-of": name,
    "data-value": value,
    "data-chosen": isChosen ? "" : undefined,
  };
}
