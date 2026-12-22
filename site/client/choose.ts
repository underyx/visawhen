// The script of the pages with a control that chooses what they show
// (Choice.tsx): shows the version of each part that the control is at.

const controls = document.querySelectorAll<HTMLElement>("[data-choose]");

function show(control: HTMLElement) {
  const { choose } = control.dataset;
  const picked = control.matches("select")
    ? control
    : control.querySelector(":checked");
  const { value } = picked as HTMLInputElement | HTMLSelectElement;
  for (const choice of document.querySelectorAll<HTMLElement>(
    `[data-choice="${choose}"]`,
  ))
    choice.hidden = choice.dataset.value !== value;
  for (const row of document.querySelectorAll<HTMLElement>(
    `[data-row-of="${choose}"]`,
  ))
    row.toggleAttribute("data-chosen", row.dataset.value === value);
}

for (const control of controls)
  control.addEventListener("change", () => show(control));
// what was picked before this script arrived, or before a visit to another
// page, which the browser remembers
addEventListener("pageshow", () => controls.forEach(show));

export {};
