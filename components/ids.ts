import { createContext } from "preact";
import { useContext, useId as useIdInRoot } from "preact/hooks";

/** What the ids made by useId start with. Preact counts from zero again in
 * each island, so the browser gives every island a start of its own;
 * otherwise the buttons of two charts could be one group. */
export const IdStart = createContext("");

/** Preact's useId, with the island's start */
export function useId(): string {
  return useContext(IdStart) + useIdInRoot();
}
