import type { AreaMap, Position } from "./areas";
import { areaAt } from "./areas";
import { postsFor, US_CODES } from "./consulates";
import type { AppointmentPost, OfficeOption, PostQueue } from "./data";

// What the locate buttons next to the field office and consulate lists do.
// The browser asks the visitor for their position, and the page looks it up
// in a map that it loads whole (data/areas/), so that the position itself is
// neither sent anywhere nor kept.

/** What a position says about a list: the option to pick, or null to leave
 * the list as it is, and what to tell the visitor */
export interface Located {
  value: string | null;
  note: string;
}

/** How far from an area a position may be, in kilometers: the maps leave out
 * empty land and the finer turns of a coast */
const OFFICE_REACH = 25;
const COUNTRY_REACH = 50;

/** A position less exact than this, in meters, may be in the next area */
const ROUGH = 10_000;

const ROUGH_NOTE = " Your location is not exact, so please check it.";

const names = new Intl.DisplayNames(["en"], {
  type: "region",
  style: "short",
});

/** Names that need "the" in a sentence */
const WITH_THE =
  /^(UK|Isle of Man|Bahamas|Netherlands|Philippines|Maldives|Gambia|.* Islands|.* Republic|United Arab Emirates)$/;

function countryName(code: string): string {
  const name = names.of(code) ?? code;
  return WITH_THE.test(name) ? `the ${name}` : name;
}

export function locateOffice(
  map: AreaMap,
  position: Position,
  offices: Pick<OfficeOption, "slug">[],
): Located {
  const office = areaAt(map, position, OFFICE_REACH);
  if (office === null)
    return {
      value: null,
      note: "You are not in the US now. Choose the office for your US address.",
    };
  if (!offices.some(({ slug }) => slug === office))
    return {
      value: "",
      note: "USCIS has not given numbers for the field office in your area yet.",
    };
  return {
    value: office,
    note: "This is the office for where you are now. USCIS uses your home address.",
  };
}

/** The consulate for an immigrant visa */
export function locatePost(
  map: AreaMap,
  position: Position,
  posts: Pick<PostQueue, "slug" | "name">[],
): Located {
  return locateIn(map, position, (country) => {
    // Okinawa has a consulate of its own
    const slugs =
      country === "JP" && position.latitude < 28 ? ["naha"] : postsFor(country);
    return posts.filter(({ slug }) => slugs.includes(slug));
  });
}

/** The consulate for a temporary visa: one in the visitor's country, where
 * State gives a wait for one of them */
export function locateAppointment(
  map: AreaMap,
  position: Position,
  posts: Pick<AppointmentPost, "slug" | "name" | "code" | "wait">[],
): Located {
  return locateIn(map, position, (country) => {
    const there = posts.filter(({ code }) => code === country);
    const open = there.filter(({ wait }) => wait !== null);
    return open.length > 0 ? open : there;
  });
}

function locateIn(
  map: AreaMap,
  position: Position,
  postsIn: (country: string) => { slug: string; name: string }[],
): Located {
  const country = areaAt(map, position, COUNTRY_REACH);
  if (country === null) return { value: null, note: NOT_FOUND };
  if (US_CODES.includes(country))
    return {
      value: null,
      note: "You are in the US now. Choose the consulate for the country where the interview will be.",
    };
  const name = countryName(country);
  const found = postsIn(country);
  if (found.length === 0)
    return {
      value: null,
      note: `We do not know which consulate is for people who live in ${name}. Please choose it from the list.`,
    };
  if (found.length > 1)
    return {
      value: null,
      note: `For people who live in ${name}, it can be ${found
        .map((post) => post.name)
        .join(" or ")}. Please choose yours from the list.`,
    };
  return {
    value: found[0].slug,
    note: `This is the consulate for people who live in ${name}.`,
  };
}

const NOT_FOUND =
  "We could not find your location. Please choose from the list.";
const NOT_ALLOWED =
  "Your browser did not share your location. Please choose from the list.";

function currentPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      timeout: 15_000,
      maximumAge: 600_000,
    }),
  );
}

/** Asks for the visitor's position and looks it up. It never fails: what
 * went wrong is in the note. */
export async function locate(
  loadMap: () => Promise<AreaMap>,
  find: (map: AreaMap, position: Position) => Located,
): Promise<Located> {
  try {
    const [{ coords }, map] = await Promise.all([currentPosition(), loadMap()]);
    const { value, note } = find(map, coords);
    return {
      value,
      note: value && coords.accuracy > ROUGH ? note + ROUGH_NOTE : note,
    };
  } catch (error) {
    // 1 is PERMISSION_DENIED
    const denied = (error as Partial<GeolocationPositionError>).code === 1;
    return { value: null, note: denied ? NOT_ALLOWED : NOT_FOUND };
  }
}

// Each map is a script of its own, loaded on the first tap
export async function loadOffices(): Promise<AreaMap> {
  const map = await import("../../data/areas/offices.json");
  return map.default as unknown as AreaMap;
}

export async function loadCountries(): Promise<AreaMap> {
  const map = await import("../../data/areas/countries.json");
  return map.default as unknown as AreaMap;
}
