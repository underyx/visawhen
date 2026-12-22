// What the shared components' "react" stands for in this build: the parts of
// Preact they use
import { createContext, createElement, Fragment } from "preact";
import { useContext, useId as useIdInRoot } from "preact/hooks";

export { createContext, createElement, Fragment } from "preact";
export * from "preact/hooks";

/** What the ids made by useId start with. Preact counts from zero again in
 * each island, so the browser gives every island a start of its own;
 * otherwise the buttons of two charts could be one group. */
export const IdStart = createContext("");

export function useId(): string {
  return useContext(IdStart) + useIdInRoot();
}

const React = { createElement, Fragment };
export default React;
