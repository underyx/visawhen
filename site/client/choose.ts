// The script of the pages with a control that chooses what they show
// (Choice.tsx): shows the version of each part that the control is at. A link
// can say where a control starts: /visa-wait-times#visa=student.

import { turnAnswer } from "./motion";

function valueOf(control: HTMLElement): string {
  const picked = control.matches("select")
    ? control
    : control.querySelector(":checked");
  return (picked as HTMLInputElement | HTMLSelectElement).value;
}

function show(main: HTMLElement, control: HTMLElement) {
  const { choose } = control.dataset;
  const value = valueOf(control);
  for (const choice of main.querySelectorAll<HTMLElement>(
    `[data-choice="${choose}"]`,
  ))
    choice.hidden = choice.dataset.value !== value;
  for (const row of main.querySelectorAll<HTMLElement>(
    `[data-row-of="${choose}"]`,
  ))
    row.toggleAttribute("data-chosen", row.dataset.value === value);
}

/** Puts the controls named in the page's address at the options it gives */
function readAddress(controls: Iterable<HTMLElement>) {
  const picks = new URLSearchParams(location.hash.slice(1));
  for (const control of controls) {
    const value = picks.get(control.dataset.choose as string);
    if (value === null) continue;
    if (control instanceof HTMLSelectElement) {
      if ([...control.options].some((option) => option.value === value))
        control.value = value;
      continue;
    }
    for (const option of control.querySelectorAll("input"))
      if (option.value === value) option.checked = true;
  }
}

/** Keeps an address that names the control true after the visitor's pick */
function writeAddress(control: HTMLElement, value: string) {
  const picks = new URLSearchParams(location.hash.slice(1));
  const name = control.dataset.choose as string;
  if (!picks.has(name)) return;
  picks.set(name, value);
  history.replaceState(history.state, "", `#${picks}`);
}

export function start(main: HTMLElement) {
  const controls = main.querySelectorAll<HTMLElement>("[data-choose]");
  const showAll = () => {
    readAddress(controls);
    controls.forEach((control) => show(main, control));
  };
  for (const control of controls)
    control.addEventListener("change", () => {
      writeAddress(control, valueOf(control));
      turnAnswer(main, () => show(main, control));
    });
  main.addEventListener("hashchange", showAll);
  // what was picked before this script arrived, or before a visit to another
  // site, which the browser fills in while the page loads
  showAll();
  if (document.readyState !== "complete")
    addEventListener("pageshow", showAll, { once: true });
}
