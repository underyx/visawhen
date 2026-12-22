import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  bands,
  countAxis,
  dateAxis,
  linearScale,
  linePath,
  type LinePoint,
} from "./chartMath";

// The expected ticks and outlines are what d3-scale and d3-shape gave.

describe("linearScale", () => {
  it("places numbers and dates evenly", () => {
    assert.equal(linearScale([0, 200], [300, 0])(50), 225);
    const x = linearScale(
      [new Date("2026-01-01"), new Date("2026-01-11")],
      [0, 100],
    );
    assert.equal(x(new Date("2026-01-04")), 30);
  });

  it("puts a single value in the middle", () => {
    assert.equal(linearScale([5, 5], [0, 100])(5), 50);
  });
});

describe("bands", () => {
  it("leaves 2px between bars that have the room", () => {
    const { step, barWidth, middles } = bands(10, 118);
    // the bars fill the width, with a gap after each but the last
    assert.ok(Math.abs(middles[0] - barWidth / 2) < 1e-9);
    assert.ok(Math.abs(middles[9] + barWidth / 2 - 118) < 1e-9);
    assert.ok(Math.abs(step - barWidth - 2) < 0.05);
  });

  it("takes a quarter off thin bars, and caps wide ones", () => {
    const thin = bands(100, 300);
    assert.ok(Math.abs(thin.barWidth / thin.step - 0.75) < 1e-9);
    const { barWidth, middles } = bands(1, 300);
    assert.equal(barWidth, 24);
    assert.equal(middles[0], 150);
  });
});

describe("countAxis", () => {
  it("ends at a round number with round labels", () => {
    const { y, ticks } = countAxis(93, 300, 5);
    assert.deepEqual(ticks, [0, 20, 40, 60, 80, 100]);
    assert.equal(y(0), 300);
    assert.equal(y(100), 0);
    // the end can be between two labels
    const uneven = countAxis(1_432_000, 300, 4);
    assert.deepEqual(uneven.ticks, [0, 500_000, 1_000_000, 1_500_000]);
    assert.equal(uneven.y(1_600_000), 0);
  });

  it("rounds again when the rounded end needs a larger step", () => {
    // 14.1 goes up to 15 in steps of 1, but 15 takes steps of 2
    assert.equal(countAxis(14.1, 300, 5).y(16), 0);
  });

  it("has no stray decimals in small labels", () => {
    assert.deepEqual(countAxis(1, 300, 5).ticks, [0, 0.2, 0.4, 0.6, 0.8, 1]);
  });
});

describe("dateAxis", () => {
  function days(first: string, last: string): string[] {
    return dateAxis(new Date(first), new Date(last), 300, 5).ticks.map((date) =>
      date.toISOString().slice(0, 10),
    );
  }

  it("labels years, months, weeks or days, as the span asks", () => {
    assert.deepEqual(days("2004-05-15", "2014-09-01"), [
      "2004-01-01",
      "2006-01-01",
      "2008-01-01",
      "2010-01-01",
      "2012-01-01",
      "2014-01-01",
    ]);
    assert.deepEqual(days("2024-02-10", "2025-02-20"), [
      "2024-04-01",
      "2024-07-01",
      "2024-10-01",
      "2025-01-01",
    ]);
    // Sundays
    assert.deepEqual(days("2026-01-01", "2026-02-01"), [
      "2026-01-04",
      "2026-01-11",
      "2026-01-18",
      "2026-01-25",
      "2026-02-01",
    ]);
  });

  it("labels each day once when they are few", () => {
    assert.deepEqual(days("2026-01-01", "2026-01-03"), [
      "2026-01-01",
      "2026-01-02",
      "2026-01-03",
    ]);
  });

  it("puts a single date in the middle", () => {
    const date = new Date("2026-01-15");
    const { y, ticks } = dateAxis(date, date, 300, 5);
    assert.deepEqual(ticks, [date]);
    assert.equal(y(date), 150);
  });
});

describe("linePath", () => {
  const points: LinePoint[] = [
    [0, 0],
    [10, 30],
    [20, 30],
    [40, 10],
  ];

  it("draws straight lines, steps and smooth curves", () => {
    assert.equal(linePath(points, "straight"), "M0,0L10,30L20,30L40,10");
    assert.equal(
      linePath(points, "steps"),
      "M0,0L10,0L10,30L20,30L20,30L40,30L40,10",
    );
    assert.equal(
      linePath(points, "smooth"),
      "M0,0C3.333,15,6.667,30,10,30C13.333,30,16.667,30,20,30C26.667,30,33.333,20,40,10",
    );
  });

  it("breaks at a null, and makes a dot of a point on its own", () => {
    assert.equal(
      linePath([null, [0, 0], null, null, [5, 5], [9, 9]], "smooth"),
      "M0,0ZM5,5L9,9",
    );
    assert.equal(linePath([null], "straight"), "");
  });
});
