// The theme switch in the footer, and what else can change the theme while a
// page is open: the visitor's device, and the switch in another tab.
import { showTheme, THEME_KEY, type Theme } from "../../components/theme";

function saved(): Theme {
  try {
    const theme = localStorage.getItem(THEME_KEY);
    return theme === "light" || theme === "dark" ? theme : "system";
  } catch {
    return "system";
  }
}

function save(theme: Theme) {
  try {
    if (theme === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, theme);
  } catch {
    // the storage is off: the pick holds until the visitor leaves the site
  }
}

let theme = saved();

/** Sets the footer's switch to the theme. Each page comes with a footer of its
 * own, whose switch is at "system". */
export function setSwitch() {
  const button = document.querySelector<HTMLInputElement>(
    `[data-theme-switch] [value="${theme}"]`,
  );
  if (button !== null) button.checked = true;
}

function change(next: Theme) {
  theme = next;
  showTheme(theme);
}

export function startTheme() {
  document.addEventListener("change", ({ target }) => {
    const button = target as HTMLInputElement;
    if (button.closest("[data-theme-switch]") === null) return;
    change(button.value as Theme);
    save(theme);
  });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () =>
    showTheme(theme),
  );
  addEventListener("storage", () => {
    change(saved());
    setSwitch();
  });
  // a browser that reloads a page puts its buttons back as they were
  addEventListener("pageshow", setSwitch);
}
