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

const OPTIONS: Omit<Bun.BuildConfig, "entrypoints"> = {
  jsx: { runtime: "automatic", importSource: "preact", development: false },
  define: { "process.env.NODE_ENV": '"production"' },
  publicPath: STATIC,
  naming: {
    entry: "[name]-[hash].[ext]",
    chunk: "shared-[hash].[ext]",
    asset: "[name]-[hash].[ext]",
  },
};

/** Files of client/ that are part of other scripts, and none themselves */
const IMPORTED = new Set(["hydrate.tsx", "navigate.ts", "theme.ts"]);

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
        .filter((file) => /\.tsx?$/.test(file) && !IMPORTED.has(file))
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
      // those it needs from the start, not one it loads with import(…) later
      const imported = [
        ...text.matchAll(
          /(?:from|import)\s*["'][./\w]*\/(shared-\w+\.js)["']/g,
        ),
      ];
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
      if (file === "atkinson.woff2") font = STATIC + name;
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
