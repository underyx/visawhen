import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatWait, formatWaitRange } from "./waitTimes";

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

describe("formatWaitRange", () => {
  it("gives one number when both ends are the same", () => {
    assert.equal(formatWaitRange(0, 1.5), "0–1.5 months");
    assert.equal(formatWaitRange(1, 1), "about 1 month");
    assert.equal(formatWaitRange(0, 0), "under 15 days");
  });
});
