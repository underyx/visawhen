// `bun run dev:site`: serves the pages site/ builds on http://localhost:3001,
// each bundled and rendered afresh when it is asked for.
import path from "node:path";
import { bundle, STATIC } from "./bundle";

const PUBLIC = path.join(import.meta.dir, "../public");

/** The hashed files of the newest bundle */
let files = new Map<string, Blob>();

const server = Bun.serve({
  port: 3001,
  async fetch(request) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith(STATIC)) {
      const file = files.get(pathname.slice(STATIC.length));
      return new Response(file, { status: file === undefined ? 404 : 200 });
    }
    if (path.extname(pathname) !== "")
      return new Response(Bun.file(path.join(PUBLIC, pathname)));
    const built = await bundle();
    files = built.files;
    built.renderer.setSite({
      today: new Date().toISOString().slice(0, 10),
      scripts: built.scripts,
    });
    const page = (await built.renderer.listPages()).find(
      (candidate) => candidate.path === pathname,
    );
    if (page === undefined)
      return new Response("No such page here", { status: 404 });
    return new Response(await built.renderer.renderPage(page, built.shell), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  },
});
console.log(`Serving on ${server.url}`);
