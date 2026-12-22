import React from "react";
import { scriptUrls } from "./context";
import { NativeSelect, SegmentedControl } from "./ui";

// A part of a page that has one version on it per option of a control, such
// as a table per country: the page has them all, and client/choose.ts shows
// the one that is picked. Without it the page shows the first.

interface ControlProps {
  /** What the control chooses, as its Choices name it */
  name: string;
  options: { value: string; label: string }[];
}

function Script() {
  return <script type="module" async src={scriptUrls("choose")[0]} />;
}

/** The control as a row of buttons */
export function ChoiceButtons({
  name,
  options,
  ...props
}: ControlProps & { style?: React.CSSProperties; visibleFrom?: "sm" }) {
  return (
    <>
      <SegmentedControl
        data={options}
        value={options[0].value}
        data-choose={name}
        {...props}
      />
      <Script />
    </>
  );
}

/** The control as a drop-down list */
export function ChoiceSelect({
  name,
  options,
  label,
  ...props
}: ControlProps & { label: string; hiddenFrom?: "sm" }) {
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

/** What the page shows while its control (`name`) is at `value` */
export function Choice({
  name,
  value,
  chosen,
  children,
}: React.PropsWithChildren<{
  name: string;
  value: string;
  /** Whether it is the option the control starts at */
  chosen: boolean;
}>) {
  return (
    <div data-choice={name} data-value={value} hidden={!chosen}>
      {children}
    </div>
  );
}
