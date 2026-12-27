import { normalize, rankPlace } from "../../components/search";

// The script of the pages with a search box (SearchBox): as the visitor
// types, it takes the rows that do not match out of the page's lists.
//
// - A list is a [data-rows] element; its children are its rows. A row is found
//   by its data-find, already normalized, by its data-place (rankPlace),
//   which puts the places it finds best first, or by its [data-hl] texts. In
//   those, what was typed is marked.
// - A [data-group] around a list, such as its heading, goes when the list is
//   empty.
// - A <details> around a list is open during a search.
// - A list has data-searching during a search: one that shows only its first
//   rows then shows all it found (site.css).
// - A [data-one] text counts the rows of its group during a search: "#
//   matching visa class", and data-many for other counts.
// - A [data-search-words] text shows while what was typed is one of its words,
//   or the start of one, from four letters on.

/** An element's [data-hl] parts, with their text as it was */
function highlights(row: Element): { element: Element; text: string }[] {
  return [...row.querySelectorAll("[data-hl]")].map((element) => ({
    element,
    text: element.textContent,
  }));
}

/** Writes a text with every place that has `typed` in it marked */
function mark(element: Element, text: string, typed: string) {
  if (typed === "") {
    element.textContent = text;
    return;
  }
  const pattern = new RegExp(
    `(${typed.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")})`,
    "gi",
  );
  element.replaceChildren(
    ...text.split(pattern).map((part, index) => {
      if (index % 2 === 0) return part;
      const marked = document.createElement("mark");
      marked.textContent = part;
      return marked;
    }),
  );
}

export function start(main: HTMLElement) {
  const input = main.querySelector<HTMLInputElement>("[data-search]");
  const status = main.querySelector<HTMLElement>("[role=status]");

  const lists = [...main.querySelectorAll<HTMLElement>("[data-rows]")].map(
    (list) => ({
      list,
      group: list.closest<HTMLElement>("[data-group]") ?? list,
      details: list.closest("details"),
      rows: [...list.children].map((row) => {
        const parts = highlights(row);
        const { find, place } = (row as HTMLElement).dataset;
        if (place !== undefined) {
          const { names, regions } = JSON.parse(place) as {
            names: string[];
            regions: string[];
          };
          return {
            row,
            parts,
            rank: (typed: string) => rankPlace(typed, names, regions),
          };
        }
        const text = find ?? normalize(parts.map(({ text }) => text).join(""));
        return {
          row,
          parts,
          rank: (typed: string) => (text.includes(normalize(typed)) ? 0 : null),
        };
      }),
    }),
  );

  const wordTexts = [
    ...main.querySelectorAll<HTMLElement>("[data-search-words]"),
  ];

  const counts = [...main.querySelectorAll<HTMLElement>("[data-one]")]
    .filter((element) => element !== input)
    .map((element) => ({ element, text: element.textContent }));

  let last = "";

  function search() {
    if (input === null || status === null || input.value === last) return;
    last = input.value;
    const typed = last.trim();
    const term = normalize(typed);
    let total = 0;
    for (const { list, group, details, rows } of lists) {
      const found = rows
        .flatMap(({ row, parts, rank }) => {
          const place = rank(typed);
          return place === null ? [] : [{ row, parts, place }];
        })
        .sort((a, b) => a.place - b.place);
      for (const { parts } of found)
        for (const { element, text } of parts) mark(element, text, typed);
      list.replaceChildren(...found.map(({ row }) => row));
      group.hidden = found.length === 0;
      group.dataset.count = String(found.length);
      if (details !== null) details.open = typed !== "";
      list.toggleAttribute("data-searching", typed !== "");
      total += found.length;
    }
    for (const { element, text } of counts) {
      const count =
        element.closest<HTMLElement>("[data-group]")?.dataset.count ?? "0";
      element.textContent =
        typed === ""
          ? text
          : (
              (count === "1" ? element.dataset.one : element.dataset.many) ?? ""
            ).replace("#", count);
    }
    for (const text of wordTexts)
      text.hidden = !(text.dataset.searchWords ?? "")
        .split(" ")
        .some(
          (word) =>
            word === term || (term.length >= 4 && word.startsWith(term)),
        );
    const { one = "", many = "", hint = "" } = input.dataset;
    status.className = total === 0 ? "" : "vw-hidden";
    status.textContent =
      typed === ""
        ? ""
        : total === 0
          ? `No ${many} match “${typed}”. ${hint}`
          : `${total} ${total === 1 ? `${one} matches` : `${many} match`}`;
  }

  input?.addEventListener("input", search);
  // what was typed before this script arrived, or before a visit to another
  // site, which the browser fills in while the page loads
  search();
  if (document.readyState !== "complete")
    addEventListener("pageshow", search, { once: true });
}
