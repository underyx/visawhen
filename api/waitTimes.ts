import { readFile } from "fs/promises";
import { join } from "path";
import type { PostWaits, WaitTimesData } from "../data/consulates/wait_times";
import { normalize } from "../components/search";
import { sortBy } from "../components/sortBy";
import { getAllPosts, getRecentIssuancesByPost } from "./consulates";
import { POST_COUNTRIES } from "./searchTerms";

export interface WaitTimesPost {
  /** Its slug in the consulate data, or one of its own */
  slug: string;
  name: string;
  /** Null for a post that State added and OTHER_POSTS does not have yet */
  country: string | null;
  waits: PostWaits;
}

export interface WaitTimes {
  /** The date of State's update */
  asOf: string;
  posts: WaitTimesPost[];
}

/** The posts in State's table that go by another name in the consulate data,
 * by their slug there, and those that are not in it, by name and country */
const OTHER_POSTS: Record<string, string | [name: string, country: string]> = {
  "Chennai (Madras)": "chennai",
  "Mumbai (Bombay)": "mumbai",
  Kuwait: "kuwait-city",
  Adana: ["Adana", "Turkey (Türkiye)"],
  Bangui: ["Bangui", "Central African Republic"],
  Barcelona: ["Barcelona", "Spain"],
  Canberra: ["Canberra", "Australia"],
  Damascus: ["Damascus", "Syria"],
  Edinburgh: ["Edinburgh", "United Kingdom (UK, Scotland)"],
  Fukuoka: ["Fukuoka", "Japan"],
  Kaohsiung: ["Kaohsiung", "Taiwan"],
  Lahore: ["Lahore", "Pakistan"],
  Marseille: ["Marseille", "France"],
  "Mexicali Tpf": ["Mexicali", "Mexico"],
  "Ponta Delgada": ["Ponta Delgada", "Portugal (Azores)"],
  Pretoria: ["Pretoria", "South Africa"],
  Sanaa: ["Sanaa", "Yemen"],
  Sapporo: ["Sapporo", "Japan"],
  "St Georges": ["St. George's", "Grenada"],
  Tripoli: ["Tripoli", "Libya"],
};

/** The slug of a post that is not in the consulate data */
const ownSlug = (name: string) => normalize(name).replace(/\W+/g, "-");

/** State's newest appointment wait times, the posts that issue the most visas
 * first */
export async function getWaitTimes(): Promise<WaitTimes> {
  const { snapshots } = JSON.parse(
    await readFile(
      join(process.cwd(), "data", "consulates", "wait_times.json"),
      "utf-8",
    ),
  ) as WaitTimesData;
  const asOf = Object.keys(snapshots).sort().at(-1)!;
  const sitePosts = await getAllPosts();
  const bySlug = new Map(sitePosts.map((post) => [post.postSlug, post]));
  const byName = new Map(sitePosts.map((post) => [normalize(post.post), post]));
  const issued = new Map(
    (await getRecentIssuancesByPost()).map((row) => [
      row.postSlug,
      row.issuances,
    ]),
  );

  const posts = Object.entries(snapshots[asOf]).map(([stateName, waits]) => {
    const other = Object.hasOwn(OTHER_POSTS, stateName)
      ? OTHER_POSTS[stateName]
      : undefined;
    if (Array.isArray(other))
      return {
        slug: ownSlug(other[0]),
        name: other[0],
        country: other[1],
        waits,
        issued: 0,
      };
    const post =
      other === undefined
        ? byName.get(normalize(stateName))
        : bySlug.get(other);
    // Not an error: a post State adds should not stop the site's builds
    if (post === undefined) {
      console.warn(
        `api/waitTimes.ts: OTHER_POSTS has no country for ${stateName}`,
      );
      return {
        slug: ownSlug(stateName),
        name: stateName,
        country: null,
        waits,
        issued: 0,
      };
    }
    return {
      slug: post.postSlug,
      name: post.post,
      country: POST_COUNTRIES[post.postSlug] ?? null,
      waits,
      issued: issued.get(post.postSlug) ?? 0,
    };
  });
  return {
    asOf,
    posts: sortBy(
      posts,
      (post) => -post.issued,
      ({ name }) => name,
    ).map(({ slug, name, country, waits }) => ({ slug, name, country, waits })),
  };
}
