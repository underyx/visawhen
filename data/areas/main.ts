// The areas the locate buttons of the timelines look a position up in:
// offices.json, the area each USCIS field office serves, and countries.json,
// the countries. The browser loads them when a visitor taps the button, so
// that the position never leaves the device (components/timeline/locate.ts).
//
//     bun data/areas/main.ts
//
// Run it by hand when USCIS publishes a new table of its field offices' ZIP
// codes, which it does a few times a year. It reads
//
// - USCIS's table of the field office of every ZIP code, the one behind the
//   search on its field office pages;
// - the Census Bureau's map of the ZIP codes' areas (ZCTAs), which are merged
//   into one area per office. ZIP codes without an area, such as those of
//   post office boxes, are in one that has the same office;
// - the countries of Natural Earth (public domain).
//
// Mapshaper merges and simplifies the maps: borders are within about a
// kilometer for the offices, whose borders run through cities, and within a
// few kilometers for the countries. Of the ZIP codes' middles, 99.7% are in
// the area of the right office.
//
// An office's key is its slug in forms.json, or its code when USCIS has given
// no numbers for it yet.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { $ } from "bun";
import type { UscisData } from "../../api/uscis";
import type { AreaMap } from "../../components/timeline/areas";
import { fetchUscis, USCIS } from "../uscis/fetch";

const LOCATOR =
  "/about-us/find-a-uscis-office/field-offices/new-jersey-newark-field-office";
const ZIP_AREAS =
  "https://www2.census.gov/geo/tiger/GENZ2020/shp/cb_2020_us_zcta520_500k.zip";
const COUNTRIES =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_0_countries.geojson";
const MAPSHAPER = "mapshaper@0.6.102";

interface Topology {
  transform: { scale: [number, number]; translate: [number, number] };
  arcs: [number, number][][];
  objects: Record<
    string,
    {
      geometries: {
        arcs?: unknown[];
        properties: { key: string };
      }[];
    }
  >;
}

async function read(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

async function readUscis(url: string): Promise<string> {
  const body = await fetchUscis(url);
  if (body === null) throw new Error(`Could not read ${url}`);
  return new TextDecoder().decode(body);
}

/** A map as the browser reads it: each line once, as steps on a grid, and
 * the lines around each area. A line that two areas share is in both. */
function toAreaMap({ transform, arcs, objects }: Topology): AreaMap {
  const areas: AreaMap["areas"] = {};
  for (const { geometries } of Object.values(objects))
    for (const { arcs: rings = [], properties } of geometries)
      // ~index is the line backwards, which is the same to us
      areas[properties.key] = (rings.flat(Infinity) as number[])
        .map((index) => (index < 0 ? ~index : index))
        .sort((a, b) => a - b);
  return {
    scale: transform.scale,
    origin: transform.translate,
    lines: arcs.map((arc) => arc.flat()),
    areas: Object.fromEntries(
      Object.entries(areas).sort(([a], [b]) => a.localeCompare(b)),
    ),
  };
}

const folder = await mkdtemp(path.join(tmpdir(), "areas-"));
try {
  const file = (name: string) => path.join(folder, name);
  const locator = await readUscis(USCIS + LOCATOR);
  const table = /"(\/[^"]+field_office_by_zip[^"]*\.csv)"/.exec(locator)?.[1];
  if (table === undefined)
    throw new Error("The field office pages name no table of ZIP codes");
  console.log(`Field offices: ${table}`);
  const [header, ...rows] = (await readUscis(USCIS + table))
    .replace(/^\uFEFF/, "")
    .trim()
    .split(/\r?\n/);
  // the columns read come before the first one that can hold a comma
  if (!/^ZipCode,([^,]*,){5}FieldOfficeDesignation,/.test(header))
    throw new Error(`The table's columns changed: ${header}`);
  const { forms } = (await Bun.file(
    path.join(import.meta.dir, "../uscis/forms.json"),
  ).json()) as UscisData;
  const slugs = new Map(
    forms
      .find(({ form }) => form === "N-400")
      ?.offices.map(({ code, slug }) => [code, slug]),
  );
  await Bun.write(
    file("zips.csv"),
    ["zip,key"]
      .concat(
        rows.map((row) => {
          const cells = row.split(",");
          return `${cells[0]},${slugs.get(cells[6]) ?? cells[6]}`;
        }),
      )
      .join("\n"),
  );
  await Promise.all([
    read(ZIP_AREAS).then((body) => Bun.write(file("zcta.zip"), body)),
    read(COUNTRIES).then((body) => Bun.write(file("ne.geojson"), body)),
  ]);

  await $`bunx --package ${MAPSHAPER} mapshaper-xl 6gb ${file("zcta.zip")} \
    -join ${file("zips.csv")} keys=ZCTA5CE20,zip string-fields=zip \
    -filter ${"!!key"} -dissolve key -clean gap-fill-area=20km2 \
    -simplify interval=1000 keep-shapes \
    -filter-islands min-area=1km2 -filter-slivers \
    -o ${file("offices.json")} format=topojson quantization=100000`;
  // Natural Earth gives some places it draws apart no code of their own
  await $`bunx --package ${MAPSHAPER} mapshaper-xl 4gb ${file("ne.geojson")} \
    -each ${'key = ({CYN: "CY", SOL: "SO", KAS: "IN"})[ADM0_A3] || ISO_A2_EH'} \
    -filter ${'key != "-99" && key != "AQ"'} -dissolve key \
    -simplify interval=4000 keep-shapes \
    -o ${file("countries.json")} format=topojson quantization=40000`;

  for (const name of ["offices", "countries"]) {
    const map = toAreaMap(await Bun.file(file(`${name}.json`)).json());
    const json = `${JSON.stringify(map)}\n`;
    await Bun.write(path.join(import.meta.dir, `${name}.json`), json);
    console.log(
      `${name}.json: ${Object.keys(map.areas).length} areas, ${Math.round(json.length / 1024)} KB, ${Math.round(Bun.gzipSync(json).length / 1024)} KB zipped`,
    );
  }
} finally {
  await rm(folder, { recursive: true });
}
