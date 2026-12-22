// The script every page carries inline, at its end: it opens the notes of
// the chips (NoteChip), fades the header's links where some are out of view,
// has the browser fetch the next page early, and loads the page's islands
// (islands.tsx). It is small, so that what is on the screen answers as soon
// as the page's HTML has arrived.

/** How long a note stays open after the mouse leaves its chip, so that it
 * can be moved onto the note itself */
const LEAVE_MS = 150;

/** Room between a note and its chip, and between a note and the screen's
 * edges */
const GAP = 10;
const EDGE = 8;

const phone = matchMedia("(max-width: 47.99em)");

// ---- Notes. One is open at a time: pinned by a click, or hovered.

let shownNote:
  { chip: HTMLElement; note: HTMLElement; pinned: boolean } | undefined;
let leaving: ReturnType<typeof setTimeout> | undefined;

function stay() {
  clearTimeout(leaving);
  leaving = undefined;
}

/** Puts the open note under its chip, or over it when only that fits. On a
 * phone the note's place is the style sheet's. */
function place() {
  if (shownNote === undefined || phone.matches) return;
  const { chip, note } = shownNote;
  const at = chip.getBoundingClientRect();
  const screen = document.documentElement.clientWidth;
  const left = Math.max(
    EDGE,
    Math.min(at.left, screen - note.offsetWidth - EDGE),
  );
  const above =
    at.bottom + GAP + note.offsetHeight > innerHeight &&
    at.top - GAP - note.offsetHeight > 64;
  const from = (note.offsetParent ?? document.body).getBoundingClientRect();
  note.toggleAttribute("data-above", above);
  note.style.left = `${left - from.left}px`;
  note.style.top = `${
    (above ? at.top - GAP - note.offsetHeight : at.bottom + GAP) - from.top
  }px`;
  note.style.setProperty(
    "--arrow",
    `${Math.max(8, at.left - left + Math.min(at.width / 2, 24) - 5)}px`,
  );
}

function close() {
  stay();
  if (shownNote === undefined) return;
  shownNote.note.hidden = true;
  shownNote.chip.setAttribute("aria-expanded", "false");
  shownNote = undefined;
}

function show(chip: HTMLElement, pinned: boolean) {
  stay();
  if (shownNote?.chip === chip) {
    shownNote.pinned ||= pinned;
    return;
  }
  close();
  const note = document.getElementById(chip.dataset.note ?? "");
  if (note === null) return;
  shownNote = { chip, note, pinned };
  note.hidden = false;
  chip.setAttribute("aria-expanded", "true");
  place();
}

/** The chip an event is on, or whose open note it is in */
function chipOf(event: Event): HTMLElement | null {
  const target = event.target as Element;
  if (shownNote?.note.contains(target)) return shownNote.chip;
  return target.closest?.<HTMLElement>("[data-note]") ?? null;
}

// A click pins a note that hovering opened, so that it stays when the mouse
// goes to read it, and closes a pinned one; a click elsewhere closes it. A
// touch or mouse-down does not, so that scrolling the page leaves it open.
document.addEventListener("click", (event) => {
  const target = event.target as Element;
  if (shownNote?.note.contains(target)) {
    if (target.closest("[data-close]") !== null) {
      shownNote.chip.focus();
      close();
    }
    return;
  }
  const chip = chipOf(event);
  if (chip === null || (shownNote?.chip === chip && shownNote.pinned)) close();
  else show(chip, true);
});

// A finger's tap also fires pointerover, so only a mouse hovers.
document.addEventListener("pointerover", (event) => {
  if (event.pointerType !== "mouse" || phone.matches) return;
  const chip = chipOf(event);
  if (chip !== null) show(chip, false);
  else if (shownNote !== undefined && !shownNote.pinned)
    leaving ??= setTimeout(close, LEAVE_MS);
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || shownNote === undefined) return;
  if (shownNote.note.contains(document.activeElement)) shownNote.chip.focus();
  close();
});

addEventListener("resize", place);

// ---- The header's links, a strip that scrolls sideways on a phone too
// narrow for all of them

const strip = document.querySelector<HTMLElement>("header nav");
if (strip !== null) {
  const current = strip.querySelector<HTMLElement>('[aria-current="page"]');
  if (current !== null) {
    const right = current.offsetLeft + current.offsetWidth;
    if (right > strip.clientWidth) strip.scrollLeft = right - strip.clientWidth;
  }
  // which edges have links past them: "left", "right", "both" or ""
  const fade = () => {
    const left = strip.scrollLeft > 1;
    const right = strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 1;
    strip.dataset.hidden = left
      ? right
        ? "both"
        : "left"
      : right
        ? "right"
        : "";
  };
  new ResizeObserver(fade).observe(strip);
  strip.addEventListener("scroll", fade, { passive: true });
}

// ---- The next page, fetched when the mouse rests on its link, or as soon as
// a finger touches it. Browsers without speculation rules skip this.
// Cloudflare answers these requests with an error while the zone's "Speed
// Brain" setting is on, and the page then loads as usual.

const rules = document.createElement("script");
rules.type = "speculationrules";
rules.textContent = JSON.stringify({
  prefetch: [
    {
      where: {
        and: [
          { href_matches: "/*" },
          { not: { selector_matches: '[href^="#"]' } },
        ],
      },
      eagerness: matchMedia("(hover: hover)").matches
        ? "moderate"
        : "conservative",
    },
  ],
});
document.head.append(rules);

// ---- Islands: the parts of a page that a script redraws, such as a chart.
// Each one's scripts are loaded when it comes near the screen.

const near = new IntersectionObserver(
  (entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      near.unobserve(target);
      const island = target as HTMLElement;
      // the island's own script first, then the ones it shares with others
      const [script, ...shared] = (island.dataset.island ?? "").split(" ");
      for (const src of shared) void import(src);
      void import(script).then(
        (module: { start: (island: HTMLElement) => void }) => {
          module.start(island);
        },
      );
    }
  },
  { rootMargin: "400px" },
);
for (const island of document.querySelectorAll("[data-island]"))
  near.observe(island);

export {};
