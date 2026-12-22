import { createContext } from "react";
import type { Thing, WithContext } from "schema-dts";

// What the pages need to know from the build, and the build from the pages.
// The pages are rendered one after the other, so module variables do.

/** What the build gives the pages before it renders them */
interface Site {
  /** The day the pages are built for, "2026-12-22" */
  today: string;
  /** The addresses of the browser scripts, by name: the script's own first,
   * then those of the code it shares with others */
  scripts: Record<string, string[]>;
}

let site: Site | undefined;

export function setSite(value: Site): void {
  site = value;
}

function getSite(): Site {
  if (site === undefined) throw new Error("setSite() was not called");
  return site;
}

/** The addresses of a browser script, "/static/search-1a2b3c4d.js" */
export function scriptUrls(name: string): string[] {
  const urls = getSite().scripts[name];
  if (urls === undefined) throw new Error(`No browser script named ${name}`);
  return urls;
}

/** Whether what is rendered starts out of view, as the options of a control
 * that the page does not open with do (Choice.tsx) */
export const OutOfView = createContext(false);

/** The day the page is built for (UTC), "2026-12-22". The site is built and
 * published at least once a day (.github/workflows/daily_publish.yml), so
 * what a page says by it, such as that a notice has ended, is at most a day
 * or so late.
 *
 * A function rather than a constant, and named as a hook, for the components
 * that call it in the browser too. */
export function useToday(): string {
  return getSite().today;
}

/** What goes in a page's <head> */
export interface HeadProps {
  title: string;
  description?: string;
  /** The page's address without the site's, "/consulates/london" */
  path?: string;
  /** Whether search engines are asked not to list the page */
  noindex?: boolean;
  /** schema.org data (structuredData.ts) */
  jsonLd?: WithContext<Thing>[];
}

let head: HeadProps | undefined;

/** Says what goes in the <head> of the page it is rendered on */
export function Head(props: HeadProps): null {
  head = props;
  return null;
}

/** What the page just rendered said through <Head> */
export function takeHead(): HeadProps {
  if (head === undefined) throw new Error("The page has no <Head>");
  const taken = head;
  head = undefined;
  return taken;
}
