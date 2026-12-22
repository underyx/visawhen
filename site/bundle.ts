import type { BunPlugin } from "bun";
import { readdirSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import type * as Renderer from "./render";

// Bundles the site's code: render.tsx, which the build runs, and the browser
// scripts, one for each file in client/ and client/islands/.

const SITE = import.meta.dir;
const COMPONENTS = path.join(SITE, "../components");

/** Where the hashed files are served from */
export const STATIC = "/static/";

/** Until the last page has moved here from pages/, the components in
 * components/ are shared with the pages Next.js builds, and written for
 * React and Mantine. In this build they get Preact and the site's own
 * building blocks in their place. */
const shared: BunPlugin = {
  name: "shared-components",
  setup(build) {
    const replace = (filter: RegExp, file: string) =>
      build.onResolve({ filter }, () => ({ path: path.join(SITE, file) }));
    replace(/^@mantine\/core$/, "ui.tsx");
    replace(/^next\/link$/, "Link.ts");
    replace(/^react$/, "react.ts");
    replace(/^\.\/NoteChip$/, "NoteChip.tsx");
    replace(/^\.\/Freshness$/, "context.ts");
    // React's names for SVG attributes are not Preact's
    build.onLoad({ filter: /\.tsx$/ }, async ({ path: file }) => {
      if (!file.startsWith(COMPONENTS)) return undefined;
      const source = await Bun.file(file).text();
      return {
        loader: "tsx",
        contents: source.replace(/\b(stroke[A-Z]\w+|textAnchor)=/g, (name) =>
          name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`),
        ),
      };
    });
  },
};

const OPTIONS: Omit<Bun.BuildConfig, "entrypoints"> = {
  plugins: [shared],
  jsx: { runtime: "automatic", importSource: "preact", development: false },
  define: { "process.env.NODE_ENV": '"production"' },
  publicPath: STATIC,
  naming: {
    entry: "[name]-[hash].[ext]",
    chunk: "shared-[hash].[ext]",
    asset: "[name]-[hash].[ext]",
  },
};

/** Bun would write fonts of this size into the style sheet itself */
const FONTS = path.join(COMPONENTS, "fonts");

export interface Bundle {
  renderer: typeof Renderer;
  shell: { css: string; script: string; font: string };
  scripts: Record<string, string[]>;
  /** The files to serve under STATIC, by name */
  files: Map<string, Blob>;
}

/** Bundles everything afresh */
export async function bundle(): Promise<Bundle> {
  const outdir = await mkdtemp(path.join(SITE, "../node_modules/.site-"));
  try {
    const client = (directory: string) =>
      readdirSync(path.join(SITE, directory))
        .filter((file) => /\.tsx?$/.test(file) && file !== "hydrate.tsx")
        .map((file) => path.join(SITE, directory, file));
    const [server, browser] = await Promise.all([
      Bun.build({
        ...OPTIONS,
        entrypoints: [path.join(SITE, "render.tsx")],
        outdir: path.join(outdir, "server"),
        target: "bun",
        external: ["*.woff2"],
        minify: { whitespace: true, syntax: true },
      }),
      Bun.build({
        ...OPTIONS,
        entrypoints: [...client("client"), ...client("client/islands")],
        outdir: path.join(outdir, "browser"),
        target: "browser",
        splitting: true,
        minify: true,
        metafile: true,
      }),
    ]);

    const files = new Map<string, Blob>();
    const scripts: Record<string, string[]> = {};
    let script = "";
    for (const output of browser.outputs) {
      const name = path.basename(output.path);
      // the styles are in the server's bundle
      if (!name.endsWith(".js")) continue;
      const text = await output.text();
      if (name.startsWith("page-")) {
        script = text.trim();
        continue;
      }
      files.set(name, output);
      if (output.kind !== "entry-point") continue;
      const imported = [...text.matchAll(/["'][./\w]*\/(shared-\w+\.js)["']/g)];
      scripts[name.replace(/-\w+\.js$/, "")] = [
        name,
        ...imported.map((match) => match[1]),
      ].map((file) => STATIC + file);
    }

    const renderer = server.outputs.find(({ kind }) => kind === "entry-point");
    const styles = server.outputs.find(({ path }) => path.endsWith(".css"));
    if (renderer === undefined || styles === undefined || script === "")
      throw new Error("The bundle lacks a part");

    let css = (await styles.text()).trim();
    let font = "";
    for (const file of readdirSync(FONTS)) {
      if (!file.endsWith(".woff2")) continue;
      const data = Bun.file(path.join(FONTS, file));
      const hash = Bun.hash(await data.arrayBuffer()).toString(36);
      const name = `${path.basename(file, ".woff2")}-${hash}.woff2`;
      files.set(name, data);
      css = css.replace(`../components/fonts/${file}`, STATIC + name);
      if (file === "archivo.woff2") font = STATIC + name;
    }
    // read into memory, since the folder goes
    for (const [name, file] of files)
      files.set(name, new Blob([await file.arrayBuffer()]));
    return {
      renderer: (await import(renderer.path)) as typeof Renderer,
      shell: { css, script, font },
      scripts,
      files,
    };
  } finally {
    await rm(outdir, { recursive: true });
  }
}
