// Writes the site's pages to out/, as plain HTML with the styles inline and
// small scripts: `bun site/build.ts`, which `bun run build` runs after
// `next build` has written the pages that have not moved here yet.
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { bundle, STATIC } from "./bundle";

const OUT_DIR = path.resolve(import.meta.dir, process.env.OUT ?? "../out");

const start = performance.now();
const { renderer, shell, scripts, files } = await bundle();
renderer.setSite({
  // TODAY builds the site as of another day
  today: process.env.TODAY ?? new Date().toISOString().slice(0, 10),
  scripts,
});

for (const [name, file] of files)
  await Bun.write(path.join(OUT_DIR, STATIC, name), file);

const pages = await renderer.listPages();
const folders = new Set(pages.map((page) => path.dirname(page.path)));
for (const folder of folders)
  await mkdir(path.join(OUT_DIR, folder), { recursive: true });

const written = new Set<string>();
for (const page of pages) {
  if (written.has(page.path)) throw new Error(`Two pages at ${page.path}`);
  written.add(page.path);
  const html = await renderer.renderPage(page, shell);
  await Bun.write(
    path.join(OUT_DIR, page.path === "/" ? "index.html" : `${page.path}.html`),
    html,
  );
}
console.log(
  `site: ${pages.length} pages in ${((performance.now() - start) / 1000).toFixed(1)} s`,
);
