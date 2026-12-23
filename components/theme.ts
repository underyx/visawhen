// The site's colours: light or dark, as the visitor picks in the footer, or
// as their device asks for ("system"), which is where everyone starts.

export type Theme = "system" | "light" | "dark";

/** Where the browser keeps a picked theme. Nothing is kept for "system". */
export const THEME_KEY = "theme";

/** Puts a theme on the page: a data-theme for the styles (site.css). Every
 * page also carries this function as text at its very start (THEME_SCRIPT),
 * so that a page is never drawn in the wrong colours first: it cannot use
 * anything outside itself. */
export function showTheme(theme: string | null) {
  const dark =
    theme === "dark" ||
    (theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

/** Reading the storage throws where the visitor has turned it off. */
export const THEME_SCRIPT = `(t=>{try{t=localStorage.getItem("${THEME_KEY}")}catch{}(${showTheme.toString()})(t)})(null)`;
