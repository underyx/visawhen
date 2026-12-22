// Fetching from www.uscis.gov, for forms.ts and monthly.ts.
import { errorMessage, get } from "../lib/http";

export const USCIS = "https://www.uscis.gov";

// A browser's user agent: Akamai lets it through more often than a bot's
const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 " +
    "(KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
  "Accept-Language": "en-US,en;q=0.9",
};

/** The body on HTTP 200 from www.uscis.gov, null otherwise, as when Akamai
 * blocks us. */
export async function fetchUscis(url: string): Promise<Uint8Array | null> {
  let response: Response;
  let body: Uint8Array;
  try {
    response = await get(url, { headers: HEADERS });
    body = new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    console.log(`${url}: request failed: ${errorMessage(error)}`);
    return null;
  }
  if (response.status !== 200) {
    console.log(`${url}: HTTP ${response.status}`);
    return null;
  }
  return body;
}
