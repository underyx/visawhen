// The script of the pages with a control that chooses what they show
// (Choice.tsx): shows the version of each part that the control is at.

import { turnAnswer } from "./motion";

function show(main: HTMLElement, control: HTMLElement) {
  const { choose } = control.dataset;
  const picked = control.matches("select")
    ? control
    : control.querySelector(":checked");
  const { value } = picked as HTMLInputElement | HTMLSelectElement;
  for (const choice of main.querySelectorAll<HTMLElement>(
    `[data-choice="${choose}"]`,
  ))
    choice.hidden = choice.dataset.value !== value;
  for (const row of main.querySelectorAll<HTMLElement>(
    `[data-row-of="${choose}"]`,
  ))
    row.toggleAttribute("data-chosen", row.dataset.value === value);
}

export function start(main: HTMLElement) {
  const controls = main.querySelectorAll<HTMLElement>("[data-choose]");
  const showAll = () => controls.forEach((control) => show(main, control));
  for (const control of controls)
    control.addEventListener("change", () =>
      turnAnswer(main, () => show(main, control)),
    );
  // what was picked before this script arrived, or before a visit to another
  // site, which the browser fills in while the page loads
  showAll();
  if (document.readyState !== "complete")
    addEventListener("pageshow", showAll, { once: true });
}
