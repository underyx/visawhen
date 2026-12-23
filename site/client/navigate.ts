// From one page of the site to the next without leaving the document: a click
// on a link fetches the next page's HTML and puts it in this one's place. When
// the browser changes the page itself there can be a moment with nothing on
// the screen, a flash; Zen and Firefox showed one now and then whatever the
// pages did about it. A page the visitor left stays as it was, for the back
// button. Whatever this cannot do, the browser does as usual.

interface Shown {
  /** Marks the page's entries in the browser's history */
  id: string;
  /** Its address without what is after the "#" */
  address: string;
  head: Element[];
  body: ChildNode[];
  scroll: number;
}

interface Fetched {
  url: URL;
  page: Document;
}

/** How many pages the back button finds as they were */
const KEPT = 10;

/** How long the mouse rests on a link before its page is fetched, and for how
 * long a page fetched early is good */
const REST_MS = 65;
const FRESH_MS = 30_000;

/** What a page has in its <head> for itself; the rest is the same on all */
const OWN_HEAD =
  'title, link[rel="canonical"], script[type="application/ld+json"], ' +
  'meta:not([charset], [name="viewport"], [name="theme-color"])';

const addressOf = ({ pathname, search }: URL | Location) => pathname + search;
const ownHead = (page: Document) => [...page.head.querySelectorAll(OWN_HEAD)];

/** The styles and the script that every page of one build shares */
const build = (page: Document) =>
  [
    page.querySelector("head style"),
    page.querySelector('script[type="module"]:not([src])'),
  ]
    .map((element) => element?.textContent)
    .join();

const ownBuild = build(document);
const kept = new Map<string, Shown>();
const early = new Map<string, { at: number; page: Promise<Fetched | null> }>();
/** Counts up at every page change, so that an answer that comes after a later
 * click is dropped */
let turn = 0;
let shown: Shown;

function newId(): string {
  return Math.random().toString(36).slice(2);
}

/** The page at an address; null when the browser has to go there itself: an
 * error, or a page of a newer build, whose styles are other ones */
async function load(address: string): Promise<Fetched | null> {
  try {
    const response = await fetch(address);
    const type = response.headers.get("content-type") ?? "";
    if (!response.ok || !type.startsWith("text/html")) return null;
    const page = new DOMParser().parseFromString(
      await response.text(),
      "text/html",
    );
    return build(page) === ownBuild
      ? { url: new URL(response.url), page }
      : null;
  } catch {
    return null;
  }
}

function fetchPage(address: string): Promise<Fetched | null> {
  const known = early.get(address);
  if (known !== undefined && Date.now() - known.at < FRESH_MS)
    return known.page;
  const page = load(address);
  early.set(address, { at: Date.now(), page });
  return page;
}

/** The address a link leads to, when it is another page of the site */
function pageOf(event: Event): URL | null {
  const link = (event.target as Element).closest?.("a");
  if (!link || link.target !== "" || link.hasAttribute("download")) return null;
  const url = new URL(link.href, location.href);
  return url.origin === location.origin &&
    // a file, such as an image
    !/\.\w+$/.test(url.pathname) &&
    // a place on this page
    !(url.hash !== "" && addressOf(url) === shown.address)
    ? url
    : null;
}

/** Puts a page on the screen, and keeps the one that was there */
function put(next: Shown) {
  kept.delete(shown.id);
  kept.set(shown.id, shown);
  for (const id of [...kept.keys()].slice(0, -KEPT)) kept.delete(id);
  // both as they are now: scripts change a page after it arrives
  shown.body = [...document.body.childNodes];
  for (const element of shown.head) element.remove();
  shown = next;
  document.head.append(...next.head);
  document.body.replaceChildren(...next.body);
}

/** Makes links change the page in place. `leave` is called before a page goes,
 * and `arrive` when one has come, with whether it was here before. */
export function startNavigation(
  leave: () => void,
  arrive: (again: boolean) => void,
) {
  shown = {
    id: newId(),
    address: addressOf(location),
    head: ownHead(document),
    body: [],
    scroll: scrollY,
  };
  const mark = () =>
    history.replaceState({ ...history.state, page: shown.id }, "");
  mark();

  async function go(to: URL) {
    const own = ++turn;
    const root = document.documentElement;
    root.toggleAttribute("data-loading", true);
    const fetched = await fetchPage(addressOf(to));
    if (own !== turn) return;
    root.removeAttribute("data-loading");
    early.clear();
    if (fetched === null) {
      location.assign(to);
      return;
    }
    const { url, page } = fetched;
    url.hash = to.hash;
    leave();
    const next: Shown = {
      id: newId(),
      address: addressOf(url),
      head: ownHead(page),
      body: [...page.body.childNodes],
      scroll: 0,
    };
    // as the browser does, a link to the page itself adds no step to go back
    if (url.href === location.href)
      history.replaceState({ page: next.id }, "", url);
    else history.pushState({ page: next.id }, "", url);
    put(next);
    const target = document.getElementById(
      decodeURIComponent(to.hash.slice(1)),
    );
    if (target === null) scrollTo({ top: 0, behavior: "instant" });
    else target.scrollIntoView({ behavior: "instant" });
    // the next Tab starts at the page's top, and screen readers read its title
    const title = document.querySelector("h1");
    title?.setAttribute("tabindex", "-1");
    title?.focus({ preventScroll: true });
    arrive(false);
  }

  document.addEventListener("click", (event) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const url = pageOf(event);
    if (url === null) return;
    event.preventDefault();
    void go(url);
  });

  addEventListener("popstate", () => {
    const id = (history.state as { page?: string } | null)?.page;
    if (id === shown.id) return;
    // a place on this page, whose step in the history has no mark yet
    if (id === undefined && addressOf(location) === shown.address) {
      mark();
      return;
    }
    turn++;
    document.documentElement.removeAttribute("data-loading");
    const back = id === undefined ? undefined : kept.get(id);
    if (back === undefined) {
      location.reload();
      return;
    }
    leave();
    put(back);
    scrollTo({ top: back.scroll, behavior: "instant" });
    arrive(true);
  });

  // Kept up to date, since the browser may move the page before it says that
  // the visitor went back
  addEventListener("scroll", () => (shown.scroll = scrollY), { passive: true });

  // The next page, fetched when the mouse rests on its link, or as soon as a
  // finger or the mouse button touches it
  let resting: ReturnType<typeof setTimeout> | undefined;
  document.addEventListener("pointerover", (event) => {
    clearTimeout(resting);
    const url = event.pointerType === "mouse" ? pageOf(event) : null;
    if (url !== null)
      resting = setTimeout(() => void fetchPage(addressOf(url)), REST_MS);
  });
  document.addEventListener("pointerdown", (event) => {
    const url = event.button === 0 ? pageOf(event) : null;
    if (url !== null) void fetchPage(addressOf(url));
  });
}
