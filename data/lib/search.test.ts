import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { searchPage, searchPageUntil, stateSnippets } from "./search";

const PATH = "/content/travel/en/us-visas/immigrate/nvc-timeframes.html";
const isPage = (path: string) => path.endsWith("/nvc-timeframes.html");

describe("stateSnippets", () => {
  it("keeps only what Google quotes from State's page", () => {
    const results = {
      organic: [
        { link: `https://example.com${PATH}`, snippet: "another site" },
        { link: "https://travel.state.gov/other.html", snippet: "other page" },
        { link: "not a link", snippet: "no link" },
        { link: `https://travel.state.gov${PATH}`, snippet: "old address" },
        {
          link: "https://travel.state.gov/en/us-visas/nvc-timeframes.html",
          snippet: "new address",
        },
        { snippet: "nothing" },
      ],
    };
    assert.deepEqual(stateSnippets(results, isPage), [
      "old address",
      "new address",
    ]);
    assert.deepEqual(stateSnippets({}, isPage), []);
  });
});

describe("searchPage", () => {
  it("asks for the one page, and says when the search failed", async () => {
    const asked: string[] = [];
    const answer = await searchPage(PATH, '"F4"', async (query) => {
      asked.push(query);
      return {
        organic: [{ link: `https://travel.state.gov${PATH}`, snippet: "F4" }],
      };
    });
    assert.deepEqual(asked, [`site:travel.state.gov${PATH} "F4"`]);
    assert.deepEqual(answer, ["F4"]);
    assert.equal(await searchPage(PATH, "", async () => null), null);
  });
});

describe("searchPageUntil", () => {
  it("asks each thing once and keeps to the budget", async () => {
    const asked: string[] = [];
    const search = async (query: string) => {
      asked.push(query.split(" ")[1]);
      return {};
    };
    const next = () => ["a", "b", "a", "c"];
    await searchPageUntil(PATH, next, () => {}, { budget: 10, search });
    assert.deepEqual(asked, ["a", "b", "c"]);
    asked.length = 0;
    await searchPageUntil(PATH, next, () => {}, { budget: 2, search });
    assert.deepEqual(asked, ["a", "b"]);
  });

  it("stops when Google does not answer", async () => {
    let count = 0;
    const answered = await searchPageUntil(
      PATH,
      () => [`${count}`],
      () => {},
      {
        budget: 10,
        search: async () => {
          count++;
          return null;
        },
      },
    );
    assert.equal(answered, false);
    assert.equal(count, 1);
  });
});
