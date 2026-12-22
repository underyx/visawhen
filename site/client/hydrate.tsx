import { unpackProps } from "../props";
import { type ComponentType, createElement, hydrate } from "preact";
import { IdStart } from "../react";

let started = 0;

/** An island's script (islands.tsx): takes over the HTML the build wrote for
 * the component, with the props in the JSON after it */
export function island<P extends object>(Component: ComponentType<P>) {
  return (element: HTMLElement): void => {
    const props = unpackProps<P>(
      element.nextElementSibling?.textContent ?? "{}",
    );
    const ids = { value: `i${++started}-`, children: null };
    hydrate(
      createElement(IdStart.Provider, ids, createElement(Component, props)),
      element,
    );
  };
}
