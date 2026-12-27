// The site's small movements. Each starts by a data-moving attribute, whose
// animation is in a style sheet, and is over when that attribute is gone.
// None starts for a visitor who asks their device for less motion.

const less = matchMedia("(prefers-reduced-motion: reduce)");

function move(element: Element) {
  if (less.matches) return;
  element.removeAttribute("data-moving");
  // read the element's size, so that a movement still under way starts again
  element.getBoundingClientRect();
  element.setAttribute("data-moving", "");
}

/** Clears up after each movement, so that a page the visitor goes back to
 * does not play its movements again */
export function startMotion() {
  document.addEventListener("animationend", ({ target }) => {
    (target as Element).removeAttribute("data-moving");
  });
}

/** Whether something that moves once in a visit has */
let moved = false;

const seen = new IntersectionObserver((entries) => {
  for (const { isIntersecting, target } of entries) {
    if (!isIntersecting) continue;
    seen.unobserve(target);
    if (target.getAttribute("data-moves") === "once") {
      if (moved) continue;
      moved = true;
    }
    move(target);
  }
});

/** Has what a page has to move when it is first seen (data-moves) do so */
export function watch() {
  for (const element of document.querySelectorAll("[data-moves]"))
    seen.observe(element);
}

/** The words of the answers on the screen (SignAnswer) */
function words(main: HTMLElement): HTMLElement[] {
  return [
    ...main.querySelectorAll<HTMLElement>("[data-flaps] > span > span"),
  ].filter((word) => word.offsetParent !== null);
}

/** Makes a change to a page, and turns over the words of its answer that the
 * change made new, like the flaps of a departure board */
export function turnAnswer(main: HTMLElement, change: () => void) {
  const before = words(main).map((word) => word.textContent);
  change();
  words(main)
    .filter((word, index) => word.textContent !== before[index])
    .forEach((word, turn) => {
      word.style.setProperty("--turn", String(turn));
      move(word);
    });
}
