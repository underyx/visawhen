import { type ComponentType, createElement, hydrate } from "preact";

/** An island's script (islands.tsx): takes over the HTML the build wrote for
 * the component, with the props in the JSON after it */
export function island<P extends object>(Component: ComponentType<P>) {
  return (element: HTMLElement): void => {
    const props = JSON.parse(
      element.nextElementSibling?.textContent ?? "{}",
    ) as P;
    hydrate(createElement(Component, props), element);
  };
}
