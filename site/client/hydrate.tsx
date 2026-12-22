import {
  type ComponentChild,
  type ComponentType,
  createElement,
  hydrate,
} from "preact";
import { unpackProps } from "../props";
import { IdStart } from "../../components/ids";

/** A component whose ids start with `start`, as they must differ from those
 * of the page's other parts */
export function withIds<P extends object>(
  start: string,
  Component: ComponentType<P>,
  props: P,
): ComponentChild {
  return createElement(
    IdStart.Provider,
    { value: start, children: null },
    createElement(Component, props),
  );
}

let started = 0;

/** An island's script (islands.tsx): takes over the HTML the build wrote for
 * the component, with the props in the JSON after it */
export function island<P extends object>(Component: ComponentType<P>) {
  return (element: HTMLElement): void => {
    const props = unpackProps<P>(
      element.nextElementSibling?.textContent ?? "{}",
    );
    hydrate(withIds(`i${++started}-`, Component, props), element);
  };
}
