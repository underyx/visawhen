import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatWait } from "./waitTimes";

describe("formatWait", () => {
  it("says State's half months in words", () => {
    assert.deepEqual([null, 0, 0.5, 1, 7.5].map(formatWait), [
      "No data",
      "under 15 days",
      "0.5 months",
      "1 month",
      "7.5 months",
    ]);
  });
});
