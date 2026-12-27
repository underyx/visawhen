// Google's search results for pages on travel.state.gov, read through
// serper.dev. State's site answers scripts with HTTP 403, but Google may
// crawl it, and the short text Google shows under a result, its snippet,
// quotes the page around the words that were searched for.
//
// Needs SERPER_API_KEY. Every search costs one credit.
//
// Two kinds of snippet exist. One is the page's own text, cut with " ..."
// where Google leaves some out; it prints a table row as
// "F4, 22OCT12, 22OCT12, 15FEB07, 22APR01, 15MAY09." The other is put
// together by Google and can leave a cell out without a sign
// ("2nd 01APR25 01OCT21 01APR25 01APR25", which has four of the row's five
// dates). So whoever reads a table from snippets must accept only rows
// written the first way, with every cell there.
import { USER_AGENT, errorMessage } from "./http";

const SEARCH_URL = "https://google.serper.dev/search";
const ACCOUNT_URL = "https://google.serper.dev/account";
const TIMEOUT_MS = 30_000;
// Fewer credits than this is a warning: a few months of searches
const LOW_CREDITS = 1000;
// Searches at a time
const BATCH = 10;

export interface SearchResults {
  /** `date` is the page's date as Google shows it, "Dec 18, 2026", when it
   * shows one */
  organic?: { link?: string; snippet?: string; date?: string }[];
}

/** Ask Google; its results, or null when the search failed. */
export type Search = (query: string) => Promise<SearchResults | null>;

export const canSearch = () => Boolean(process.env.SERPER_API_KEY);

const headers = () => ({
  "User-Agent": USER_AGENT,
  "X-API-KEY": process.env.SERPER_API_KEY ?? "",
});

export const googleSearch: Search = async (query) => {
  try {
    const response = await fetch(SEARCH_URL, {
      method: "POST",
      headers: { ...headers(), "Content-Type": "application/json" },
      body: JSON.stringify({ q: query }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status !== 200) {
      console.log(`Search for ${query}: HTTP ${response.status}`);
      return null;
    }
    return (await response.json()) as SearchResults;
  } catch (error) {
    console.log(`Search for ${query} failed: ${errorMessage(error)}`);
    return null;
  }
};

/** The snippets of the results that are travel.state.gov pages whose path
 * passes the test, rather than other pages quoting them. */
export function stateSnippets(
  results: SearchResults,
  isPage: (path: string) => boolean,
): string[] {
  return (results.organic ?? [])
    .filter(({ link }) => {
      if (link === undefined || !URL.canParse(link)) return false;
      const { hostname, pathname } = new URL(link);
      return hostname === "travel.state.gov" && isPage(pathname);
    })
    .map(({ snippet }) => snippet ?? "");
}

/** Search the one page at path on travel.state.gov for the terms; its
 * snippets, none when Google has no such page or no match on it, or null
 * when the search failed. */
export async function searchPage(
  path: string,
  terms: string,
  search: Search = googleSearch,
): Promise<string[] | null> {
  const results = await search(`site:travel.state.gov${path} ${terms}`.trim());
  return results && stateSnippets(results, (found) => found === path);
}

/** Search the page again and again, a few searches at a time: next() says
 * what is still worth searching for, best first, and read() gets each
 * answer. Stops when next() names nothing that was not searched for yet, or
 * after `budget` searches; false when Google stopped answering. */
export async function searchPageUntil(
  path: string,
  next: () => string[],
  read: (snippets: string[]) => void,
  options: { budget: number; search?: Search },
): Promise<boolean> {
  const asked = new Set<string>();
  for (;;) {
    const terms = [...new Set(next())]
      .filter((term) => !asked.has(term))
      .slice(0, Math.min(BATCH, options.budget - asked.size));
    if (terms.length === 0) return true;
    const answers = await Promise.all(
      terms.map((term) => searchPage(path, term, options.search)),
    );
    if (answers.every((answer) => answer === null)) return false;
    terms.forEach((term) => asked.add(term));
    for (const answer of answers) if (answer !== null) read(answer);
  }
}

/** Say in the log how many search credits the key has left, which costs
 * none, with a warning when the key is refused or the credits run low: paid
 * credits expire, and without them the searches silently find nothing. */
export async function reportCredits(): Promise<void> {
  try {
    const response = await fetch(ACCOUNT_URL, {
      headers: headers(),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status !== 200) {
      console.log(
        `::warning::serper.dev did not accept SERPER_API_KEY (HTTP ${response.status}); the searches will find nothing`,
      );
      return;
    }
    const { balance } = (await response.json()) as { balance?: number };
    console.log(`Search credits left: ${balance}`);
    if (typeof balance === "number" && balance < LOW_CREDITS) {
      console.log(`::warning::Only ${balance} serper.dev credits are left`);
    }
  } catch (error) {
    console.log(`Could not read the search credits: ${errorMessage(error)}`);
  }
}
