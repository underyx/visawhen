import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { packProps, unpackProps } from "./props";

describe("an island's props", () => {
  it("come out as they went in", () => {
    const props = {
      points: [1, 2, 3, 4, 5].map((n) => ({
        quarter: `Q${n}`,
        pending: n === 2 ? null : n / 4,
        times: { all: n },
      })),
      few: [{ a: 1 }, { a: 2 }],
      mixed: [{ a: 1 }, { b: 1 }, { a: 1 }, { a: 1 }],
      names: ["a", "b", "c", "d"],
      pairs: [
        ["2026-01-01", 3],
        ["2026-01-08", 4],
        ["2026-01-15", 5],
        ["2026-01-22", 6],
      ],
      none: null,
    };
    assert.deepEqual(unpackProps(packProps(props)), props);
  });

  it("name the keys of a list of points once", () => {
    const points = [1, 2, 3, 4].map((pending) => ({ pending }));
    assert.equal(packProps(points).split("pending").length, 2);
  });
});
