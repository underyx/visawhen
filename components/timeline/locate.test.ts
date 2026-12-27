import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getIvScheduleHistory } from "../../api/consulates";
import { POST_COUNTRIES } from "../../api/searchTerms";
import { getData } from "../../api/uscis";
import { areaAt, type AreaMap } from "./areas";
import { LOCATED_POSTS, postsFor } from "./consulates";
import {
  loadCountries,
  loadOffices,
  locate,
  locateOffice,
  locateAppointment,
  locatePost,
} from "./locate";

const offices = await loadOffices();
const countries = await loadCountries();
const posts = await getIvScheduleHistory("relative");

const at = (latitude: number, longitude: number) => ({ latitude, longitude });

describe("areaAt", () => {
  // two squares of 1 by 1 degree that share a side; the left one has a hole
  const map: AreaMap = {
    scale: [0.1, 0.1],
    origin: [0, 0],
    lines: [
      [10, 0, 0, 10],
      [10, 10, -10, 0, 0, -10, 10, 0],
      [10, 10, 10, 0, 0, -10, -10, 0],
      [4, 4, 2, 0, 0, 2, -2, 0, 0, -2],
    ],
    areas: { left: [0, 1, 3], right: [0, 2] },
  };

  it("finds the area a position is in", () => {
    assert.equal(areaAt(map, at(0.2, 0.2), 0), "left");
    assert.equal(areaAt(map, at(0.5, 1.5), 0), "right");
  });

  it("takes the nearest area within reach otherwise", () => {
    assert.equal(areaAt(map, at(0.5, 0.5), 0), null);
    assert.equal(areaAt(map, at(0.5, 0.5), 20), "left");
    assert.equal(areaAt(map, at(0.5, 2.1), 20), "right");
    assert.equal(areaAt(map, at(0.5, 2.1), 10), null);
  });
});

describe("the map of the field offices", () => {
  it("names every office by its slug in the data", async () => {
    const form = (await getData()).forms.find(({ form }) => form === "N-400");
    assert.ok(form);
    const slugs = form.offices.map(({ slug }) => slug);
    // USCIS has given no numbers for Casper and Syracuse yet
    assert.deepEqual(
      Object.keys(offices.areas).filter((key) => !slugs.includes(key)),
      ["CAS", "SYR"],
    );
  });

  for (const [place, latitude, longitude, office] of [
    ["Hoboken", 40.744, -74.032, "newark-nj"],
    ["Lower Manhattan", 40.7075, -74.01, "new-york-ny"],
    ["Brooklyn Heights", 40.696, -73.995, "brooklyn-ny"],
    ["Central Park", 40.782, -73.966, "new-york-ny"],
    ["Bethesda, MD", 38.984, -77.095, "baltimore-md"],
    ["Arlington, VA", 38.88, -77.1, "washington-dc"],
    ["Vancouver, WA", 45.63, -122.66, "portland-or"],
    ["Gary, IN", 41.59, -87.34, "chicago-il"],
    ["Wilmington, DE", 39.74, -75.55, "philadelphia-pa"],
    ["Hagåtña, Guam", 13.47, 144.75, "agana-gu"],
    ["Honolulu", 21.31, -157.86, "honolulu-hi"],
    ["San Juan", 18.4, -66.06, "san-juan-pr"],
  ] as const)
    it(`finds the office of ${place}`, () =>
      assert.equal(areaAt(offices, at(latitude, longitude), 25), office));
});

describe("locateOffice", () => {
  const listed = [{ slug: "newark-nj" }];

  it("picks the office", () => {
    const { value, note } = locateOffice(offices, at(40.744, -74.032), listed);
    assert.equal(value, "newark-nj");
    assert.match(note, /home address/);
  });

  it("picks none where the list lacks the office", () => {
    const { value, note } = locateOffice(offices, at(42.85, -106.3), listed);
    assert.equal(value, "");
    assert.match(note, /not given numbers/);
  });

  it("keeps the list as it is outside the US", () => {
    const { value, note } = locateOffice(offices, at(48.2, 16.37), listed);
    assert.equal(value, null);
    assert.match(note, /not in the US/);
  });
});

describe("the table of consulates", () => {
  it("names posts as the data does", () =>
    assert.deepEqual(
      LOCATED_POSTS.filter((slug) => !(slug in POST_COUNTRIES)),
      [],
    ));

  it("has only countries of the map", () => {
    const known = Object.keys(countries.areas).filter(
      (country) => postsFor(country).length > 0,
    );
    // every entry is found through some country of the map
    assert.deepEqual(new Set(known.flatMap(postsFor)), new Set(LOCATED_POSTS));
  });
});

describe("locatePost", () => {
  for (const [place, latitude, longitude, post] of [
    ["Vienna", 48.2, 16.37, "vienna"],
    ["Oslo", 59.91, 10.75, "stockholm"],
    ["Zagreb", 45.81, 15.98, "frankfurt"],
    ["Tijuana", 32.51, -117.02, "ciudad-juarez"],
    ["Toronto", 43.65, -79.38, "montreal"],
    ["Hanoi", 21.03, 105.85, "ho-chi-minh-city"],
    ["Sydney's harbor", -33.857, 151.215, "sydney"],
    ["Hong Kong", 22.28, 114.158, "hong-kong"],
    ["Tokyo", 35.68, 139.76, "tokyo"],
    ["Okinawa", 26.21, 127.68, "naha"],
    ["Lusaka", -15.41, 28.28, "johannesburg"],
  ] as const)
    it(`finds the consulate for ${place}`, () =>
      assert.equal(
        locatePost(countries, at(latitude, longitude), posts).value,
        post,
      ));

  const note = (latitude: number, longitude: number) => {
    const located = locatePost(countries, at(latitude, longitude), posts);
    assert.equal(located.value, null);
    return located.note;
  };

  it("lets the visitor choose between two or more", () =>
    assert.match(note(35.69, 51.39), /in Iran, it can be .+ or .+ or /));

  it("says when it does not know", () =>
    assert.match(note(35.17, 33.36), /do not know .* in Cyprus/));

  it("picks none for a visitor in the US", () => {
    assert.match(note(40.7, -74), /You are in the US/);
    assert.match(note(18.4, -66.06), /You are in the US/);
  });

  it("picks none at sea", () =>
    assert.match(note(35, -40), /could not find your location/));

  it("names countries as a sentence would", () => {
    const said = (latitude: number, longitude: number) =>
      locatePost(countries, at(latitude, longitude), posts).note;
    assert.match(said(14.58, 121), /in the Philippines\.$/);
    assert.match(said(51.5, -0.12), /in the UK\.$/);
    assert.match(said(48.2, 16.37), /in Austria\.$/);
  });
});

describe("locateAppointment", () => {
  const posts = [
    { slug: "berlin", name: "Berlin", code: "DE", wait: 1 },
    { slug: "munich", name: "Munich", code: "DE", wait: 0 },
    { slug: "ankara", name: "Ankara", code: "TR", wait: 2 },
    { slug: "adana", name: "Adana", code: "TR", wait: null },
    { slug: "lusaka", name: "Lusaka", code: "ZM", wait: null },
  ];
  const located = (latitude: number, longitude: number) =>
    locateAppointment(countries, at(latitude, longitude), posts);

  it("picks the one consulate of the country with a wait", () => {
    assert.equal(located(39.93, 32.86).value, "ankara");
    assert.equal(located(-15.41, 28.28).value, "lusaka");
  });

  it("lets the visitor choose between two", () =>
    assert.match(located(52.52, 13.4).note, /it can be Berlin or Munich\./));
});

describe("locate", () => {
  /** What locate says when the browser answers with this */
  async function answer(
    respond: (resolve: PositionCallback, reject: PositionErrorCallback) => void,
  ) {
    const before = Object.getOwnPropertyDescriptor(navigator, "geolocation");
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: { getCurrentPosition: respond },
    });
    try {
      return await locate(loadOffices, () => ({ value: "a", note: "Found." }));
    } finally {
      if (before === undefined)
        delete (navigator as { geolocation?: unknown }).geolocation;
      else Object.defineProperty(navigator, "geolocation", before);
    }
  }
  const position = (accuracy: number) =>
    ({
      coords: { latitude: 0, longitude: 0, accuracy },
    }) as GeolocationPosition;

  it("warns about a rough position only", async () => {
    const exact = await answer((resolve) => resolve(position(50)));
    assert.deepEqual(exact, { value: "a", note: "Found." });
    const rough = await answer((resolve) => resolve(position(50_000)));
    assert.match(rough.note, /not exact/);
  });

  it("says when the visitor refused, or the browser found nothing", async () => {
    const error = (code: number) => ({ code }) as GeolocationPositionError;
    const refused = await answer((_, reject) => reject(error(1)));
    assert.equal(refused.value, null);
    assert.match(refused.note, /did not share/);
    const lost = await answer((_, reject) => reject(error(2)));
    assert.match(lost.note, /could not find/);
  });
});
