// The script of the pages with a Choice (Choice.tsx): shows the version of
// each part that its control is at.

const controls = document.querySelectorAll<HTMLElement>("[data-choose]");

function show(control: HTMLElement) {
  const picked = control.matches("select")
    ? control
    : control.querySelector(":checked");
  const { value } = picked as HTMLInputElement | HTMLSelectElement;
  for (const choice of document.querySelectorAll<HTMLElement>(
    `[data-choice="${control.dataset.choose}"]`,
  ))
    choice.hidden = choice.dataset.value !== value;
}

for (const control of controls)
  control.addEventListener("change", () => show(control));
// what was picked before this script arrived, or before a visit to another
// page, which the browser remembers
addEventListener("pageshow", () => controls.forEach(show));

export {};
