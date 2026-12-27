import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { middleHalf } from "./waitTimes";

describe("middleHalf", () => {
  it("counts a post's wait once for each visa it issued", () => {
    const posts = [
      { wait: 35, visas: 50 },
      { wait: 0, visas: 10 },
      { wait: 8, visas: 40 },
      { wait: 1, visas: 0 },
    ];
    assert.deepEqual(middleHalf(posts), { low: 8, high: 35 });
  });

  it("gives none when no post issued a visa", () =>
    assert.equal(middleHalf([{ wait: 3, visas: 0 }]), null));
});
