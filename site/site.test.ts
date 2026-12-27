import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { type Bundle, bundle } from "./bundle";

let built: Bundle;

/** A page's HTML, given what it renders */
function render(element: () => unknown): Promise<string> {
  return built.renderer.renderPage(
    { path: "/test", render: async () => element() as never },
    built.shell,
  );
}

before(async () => {
  built = await bundle();
  built.renderer.setSite({ today: "2026-12-22", scripts: built.scripts });
});

describe("a browser script", () => {
  it("lists the scripts it shares code with, to load at the same time", () => {
    const [script, ...shared] = built.scripts.NvcChart;
    assert.match(script, /^\/static\/NvcChart-\w+\.js$/);
    assert.ok(shared.length > 0);
    for (const url of shared)
      assert.ok(built.files.has(url.replace("/static/", "")), url);
  });
});

describe("the timelines' script", () => {
  it("leaves the maps of the locate buttons for when one is tapped", async () => {
    const [script, ...shared] = built.scripts.planner;
    const text = await built.files.get(script.replace("/static/", ""))!.text();
    const later = [
      ...text.matchAll(/import\(["'][./\w]*\/([\w-]+\.js)["']\)/g),
    ];
    assert.equal(later.length, 2);
    for (const [, name] of later) {
      assert.ok(built.files.has(name), name);
      assert.ok(!shared.includes(`/static/${name}`), name);
    }
  });
});

describe("a page", () => {
  it("escapes what its head says", async () => {
    const { h, Head } = built.renderer.testing;
    const html = await render(() =>
      h(Head, {
        title: 'A & B <"C">',
        path: "/test",
        jsonLd: [
          {
            "@context": "https://schema.org",
            "@type": "Thing",
            name: "</script>",
          },
        ],
      }),
    );
    assert.ok(html.includes("<title>A &amp; B &lt;&quot;C&quot;&gt;</title>"));
    assert.ok(html.includes('"name":"\\u003c/script>"'));
    assert.ok(
      html.includes('<link rel="canonical" href="https://visawhen.com/test">'),
    );
    assert.ok(!html.includes("noindex"));
  });

  it("fails without a head", async () => {
    await assert.rejects(
      render(() => null),
      /no <Head>/,
    );
  });

  it("holds each note next to its chip, closed", async () => {
    const { h, Head, NoteChip } = built.renderer.testing;
    const html = await render(() => [
      h(Head, { title: "Notes" }),
      h(NoteChip, { label: "One" }, "First"),
      h(NoteChip, { label: "Two" }, "Second"),
    ]);
    const chips = [...html.matchAll(/data-note="([^"]+)"/g)].map(
      (match) => match[1],
    );
    assert.equal(new Set(chips).size, 2);
    for (const id of chips)
      assert.match(html, new RegExp(`<div id="${id}"[^>]* hidden`));
  });
});

describe("the theme", () => {
  /** The data-theme that a page's first script sets */
  function themeOf(html: string, stored: string | null, dark: boolean) {
    const [, script] = /<script>(.*?)<\/script>/.exec(html) ?? [];
    const dataset: { theme?: string } = {};
    // the script's own globals, as a browser would have them
    new Function("document", "localStorage", "matchMedia", script)(
      { documentElement: { dataset } },
      {
        getItem() {
          if (stored === "blocked") throw new Error("The storage is off");
          return stored;
        },
      },
      () => ({ matches: dark }),
    );
    return dataset.theme;
  }

  it("is the visitor's pick, or else the device's, before the styles", async () => {
    const { h, Head } = built.renderer.testing;
    const html = await render(() => h(Head, { title: "Theme" }));
    assert.ok(html.indexOf("<script>") < html.indexOf("<style>"));
    assert.equal(themeOf(html, null, false), "light");
    assert.equal(themeOf(html, null, true), "dark");
    assert.equal(themeOf(html, "light", true), "light");
    assert.equal(themeOf(html, "dark", false), "dark");
    assert.equal(themeOf(html, "blocked", true), "dark");
  });

  it("has a colour in the dark for each one that the light theme has", () => {
    const { css } = built.shell;
    const tokens = (block: string | undefined) =>
      [...(block ?? "").matchAll(/(--vw-[\w-]+):\s*#/g)].map(
        ([, name]) => name,
      );
    const light = tokens(/:root\s*\{([^}]*)\}/.exec(css)?.[1]);
    const dark = tokens(
      /:root\[data-theme="?dark"?\]\s*\{([^}]*)\}/.exec(css)?.[1],
    );
    assert.ok(light.length > 20);
    assert.deepEqual(dark.toSorted(), light.toSorted());
  });
});

describe("the bundle", () => {
  it("has the styles, the fonts they name and the page's script", () => {
    const { css, script, font } = built.shell;
    assert.ok(!css.includes("../"), "every address in the styles is final");
    for (const [, name] of css.matchAll(/\/static\/([\w.-]+)/g))
      assert.ok(built.files.has(name), `${name} is served`);
    assert.ok(css.includes(font));
    assert.ok(!script.includes("</script"));
  });

  it("serves every script a page can ask for", () => {
    for (const url of Object.values(built.scripts).flat())
      assert.ok(built.files.has(url.replace("/static/", "")), url);
  });
});
