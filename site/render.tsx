import "./site.css";
import { render as renderToString } from "preact-render-to-string";
import { createElement, type VNode } from "preact";
import { Head, type HeadProps, setSite, takeHead } from "./context";
import { escapeScript } from "./islands";
import Layout from "../components/Layout";
import { NoteChip } from "../components/NoteChip";
import * as aboutPage from "./pages/about";
import * as consulatePages from "./pages/consulates";
import * as consulatePage from "./pages/consulates/post";
import * as consulateClassPages from "./pages/consulates/visaClass";
import * as homePage from "./pages/home";
import * as notFoundPage from "./pages/notFound";
import * as nvcPage from "./pages/nvc";
import * as timelinePages from "./pages/timeline";
import * as uscisPage from "./pages/uscis";
import * as uscisFormPages from "./pages/uscis/form";
import * as uscisOfficePages from "./pages/uscis/office";
import * as visaBulletinPage from "./pages/visaBulletin";
import * as visaBulletinAreaPages from "./pages/visaBulletin/area";

// Turns the pages into HTML. build.ts bundles this file and what it imports,
// then imports the bundle.

/** A page of the site */
export interface Page {
  /** Its address without the site's, "/consulates/london" */
  path: string;
  render: () => Promise<VNode>;
}

/** Every module of pages, each with a pages() that lists them */
const MODULES: { pages: () => Promise<Page[]> }[] = [
  consulatePages,
  consulatePage,
  consulateClassPages,
  homePage,
  timelinePages,
  uscisPage,
  uscisFormPages,
  uscisOfficePages,
  nvcPage,
  visaBulletinPage,
  visaBulletinAreaPages,
  aboutPage,
  notFoundPage,
];

export async function listPages(): Promise<Page[]> {
  return (await Promise.all(MODULES.map(({ pages }) => pages()))).flat();
}

export { setSite };

/** For site.test.ts, whose components must come from the same bundle */
export const testing = {
  h: createElement,
  Head,
  NoteChip,
};

/** The parts of a page's HTML that are the same on every page */
export interface Shell {
  /** The style sheet */
  css: string;
  /** client/page.ts, bundled */
  script: string;
  /** The address of the font file every page uses */
  font: string;
}

const SITE_URL = "https://visawhen.com";

const ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
};

function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (character) => ENTITIES[character]);
}

function headHtml(
  { title, description, path, noindex = false, jsonLd = [] }: HeadProps,
  { css, font }: Shell,
): string {
  // the home page's address has no slash at its end
  const url =
    path === undefined ? undefined : SITE_URL + (path === "/" ? "" : path);
  const meta = (name: string, content: string | undefined) =>
    content === undefined
      ? ""
      : `<meta ${name.startsWith("og:") ? "property" : "name"}="${name}" content="${escapeHtml(content)}">`;
  return [
    '<meta charset="utf-8">',
    HOLD,
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(title)}</title>`,
    meta("description", description),
    noindex ? meta("robots", "noindex") : "",
    url === undefined ? "" : `<link rel="canonical" href="${url}">`,
    `<link rel="preload" href="${font}" as="font" type="font/woff2" crossorigin>`,
    `<style>${css}</style>`,
    meta("og:type", "website"),
    meta("og:site_name", "VisaWhen"),
    meta("og:title", title),
    meta("og:description", description),
    meta("og:url", url),
    meta("og:image", `${SITE_URL}/logo.png`),
    meta("twitter:card", "summary"),
    meta("twitter:creator", "@underyx"),
    meta("twitter:creator:id", "222041531"),
    // the header's navy, so a phone's browser bar runs into it
    meta("theme-color", "#16233f"),
    '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">',
    '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">',
    '<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">',
    '<link rel="manifest" href="/site.webmanifest">',
    ...jsonLd.map(
      (item) =>
        `<script type="application/ld+json">${escapeScript(JSON.stringify(item))}</script>`,
    ),
  ].join("");
}

/** Cloudflare Web Analytics: visits, pages, countries, devices and page
 * speed, without cookies. The token is not a secret; every page shows it. */
const ANALYTICS =
  '<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon=\'{"token": "fe12ee17d6d445aba52059c663f12235"}\'></script>';

/** On the way from another page of the site, draws nothing until the page is
 * here down to its footer: the old page stays on the screen (site.css, "From
 * one page"). A visitor who comes from elsewhere has no page to keep, and
 * sees this one as it arrives. */
const HOLD = `<script>if(document.referrer.startsWith(location.origin+"/")){const l=document.createElement("link");l.rel="expect";l.href="#footer";l.setAttribute("blocking","render");document.head.append(l)}</script>`;

export async function renderPage(page: Page, shell: Shell): Promise<string> {
  const element = await page.render();
  const body = renderToString(
    (<Layout path={page.path}>{element}</Layout>) as unknown as VNode,
  );
  const head = headHtml(takeHead(), shell);
  return `<!doctype html><html lang="en"><head>${head}</head><body>${body}<script type="module">${shell.script}</script>${ANALYTICS}</body></html>`;
}
