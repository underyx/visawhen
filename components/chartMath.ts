// The arithmetic of the charts: where values go on an axis, which round
// numbers and dates get a label, and the outline of a line. For what the
// charts need, it gives the same results as d3-scale and d3-shape, which drew
// them before.

/** Places `domain` (numbers or dates, the lowest first) evenly over `range`,
 * in pixels. A domain of a single value goes in the middle. */
export function linearScale(
  [low, high]: [number, number] | [Date, Date],
  [from, to]: [number, number],
): (value: number | Date) => number {
  const start = Number(low);
  const span = Number(high) - start;
  return (value) => {
    const share = span === 0 ? 0.5 : (Number(value) - start) / span;
    return from * (1 - share) + to * share;
  };
}

/** The widest a bar gets, however few there are */
const MAX_BAR_WIDTH = 24;

/** Splits `width` pixels into one band per bar, side by side: `step` from one
 * bar's middle to the next one's, `barWidth` for the bar itself, and the
 * middle of each. Bars are 2px apart where they are wide enough to spare it. */
export function bands(
  count: number,
  width: number,
): { step: number; barWidth: number; middles: number[] } {
  const share = width / count;
  const gap = share > 6 ? 2 / share : 0.25;
  // there is no gap after the last bar
  const step = width / Math.max(1, count - gap);
  const band = step * (1 - gap);
  const start = (width - step * (count - gap)) / 2;
  return {
    step,
    barWidth: Math.min(MAX_BAR_WIDTH, band),
    middles: Array.from(
      { length: count },
      (_, index) => start + step * index + band / 2,
    ),
  };
}

/** A y-axis: where each value goes, 0 at the top of the plot, and the values
 * to label */
export interface Axis<T> {
  y: (value: T) => number;
  ticks: T[];
}

/** The step nearest to `value`, by ratio, that is 1, 2 or 5 times a power of
 * ten: `times / over`, whole numbers both. Labels are worked out from the
 * two, since 3 / 5 is 0.6 but 3 * 0.2 is 0.6000000000000001. */
function roundStep(value: number): { times: number; over: number } {
  const power = Math.floor(Math.log10(value));
  const rest = value / 10 ** power;
  // the bounds are halfway between two factors, by ratio
  const factor =
    rest >= Math.sqrt(50)
      ? 10
      : rest >= Math.sqrt(10)
        ? 5
        : rest >= Math.sqrt(2)
          ? 2
          : 1;
  return power < 0
    ? { times: 1, over: 10 ** -power / factor }
    : { times: factor * 10 ** power, over: 1 };
}

/** How many labels an axis is rounded for: it ends where one of about this
 * many would go, so that it ends little over its highest value */
const FINE_TICKS = 10;

/** A y-axis from 0, at the bottom of a plot `height` pixels high, to `max`
 * (above 0) or a round number a little over it, with about `count` labels */
export function countAxis(
  max: number,
  height: number,
  count: number,
): Axis<number> {
  let top = max;
  let fine = roundStep(top / FINE_TICKS);
  // a higher end can make for a larger step, which the end must fit as well
  for (let last = 0; fine.times / fine.over > last;) {
    last = fine.times / fine.over;
    top = (Math.ceil((top * fine.over) / fine.times) * fine.times) / fine.over;
    fine = roundStep(top / FINE_TICKS);
  }
  const { times, over } = roundStep(top / count);
  const ticks: number[] = [];
  for (let i = 0; (i * times) / over <= top; i++)
    ticks.push((i * times) / over);
  return { y: linearScale([0, top], [height, 0]), ticks };
}

const DAY = 24 * 60 * 60 * 1000;
const MONTH = 30 * DAY;
const YEAR = 365 * DAY;

/** The dates a date axis can label: every `count` days, weeks or months.
 * `length` is about how long that is, in milliseconds. */
interface DateStep {
  unit: "day" | "week" | "month";
  count: number;
  length: number;
}

/** The steps up to a year, closest first */
const DATE_STEPS: DateStep[] = [
  { unit: "day", count: 1, length: DAY },
  { unit: "day", count: 2, length: 2 * DAY },
  { unit: "week", count: 1, length: 7 * DAY },
  { unit: "month", count: 1, length: MONTH },
  { unit: "month", count: 3, length: 3 * MONTH },
  { unit: "month", count: 12, length: YEAR },
];

/** The step nearest to `length` milliseconds, by ratio */
function dateStep(length: number): DateStep {
  if (length >= YEAR) {
    const { times } = roundStep(length / YEAR);
    return { unit: "month", count: 12 * times, length: times * YEAR };
  }
  const longer = DATE_STEPS.findIndex((step) => step.length > length);
  if (longer === 0) return DATE_STEPS[0];
  const [below, above] = DATE_STEPS.slice(longer - 1, longer + 1);
  return length / below.length < above.length / length ? below : above;
}

/** The first Sunday of 1970, in days after January 1 */
const FIRST_SUNDAY = 3;

/** The dates of a step, numbered: `number` is the last one at or before a
 * time, and `date` the date with a number */
function numbering({ unit, count }: DateStep): {
  number: (time: number) => number;
  date: (number: number) => Date;
} {
  if (unit === "month")
    return {
      number: (time) => {
        const date = new Date(time);
        const month = date.getUTCFullYear() * 12 + date.getUTCMonth();
        return Math.floor(month / count);
      },
      date: (number) => new Date(Date.UTC(1970, number * count - 1970 * 12, 1)),
    };
  const [days, first] =
    unit === "week" ? [7 * count, FIRST_SUNDAY] : [count, 0];
  return {
    number: (time) => Math.floor((time / DAY - first) / days),
    date: (number) => new Date((number * days + first) * DAY),
  };
}

/** The dates of `step` from the last at or before `first` to the first at or
 * after `last` */
function datesAround(first: Date, last: Date, step: DateStep): Date[] {
  const { number, date } = numbering(step);
  let i = number(first.getTime());
  const dates = [date(i)];
  while (dates[dates.length - 1] < last) dates.push(date(++i));
  return dates;
}

/** A y-axis from `first`, at the bottom of a plot `height` pixels high, to
 * `last`, both moved out to a round date, with about `count` labels. The
 * dates are UTC days; when they are one and the same, it is the only label,
 * in the middle. */
export function dateAxis(
  first: Date,
  last: Date,
  height: number,
  count: number,
): Axis<Date> {
  const span = last.getTime() - first.getTime();
  const fine = datesAround(first, last, dateStep(span / FINE_TICKS));
  const [start, end] = [fine[0], fine[fine.length - 1]];
  const roundSpan = end.getTime() - start.getTime();
  return {
    y: linearScale([start, end], [height, 0]),
    ticks: datesAround(start, end, dateStep(roundSpan / count)).filter(
      (date) => date >= start && date <= end,
    ),
  };
}

/** A point of a line, in pixels */
export type LinePoint = [x: number, y: number];

/** How a line gets from one point to the next: straight; level, then up or
 * down at the next point; or in a smooth curve that never goes over the
 * higher or under the lower of the two */
export type LineShape = "straight" | "steps" | "smooth";

/** To a thousandth of a pixel: every line is in the page's HTML */
function rounded(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function command(letter: string, ...numbers: number[]): string {
  return letter + numbers.map(rounded).join(",");
}

/** The slope of a smooth curve at each of `points`: at a peak or a dip it is
 * level, and elsewhere no steeper than keeps the curve between its points
 * (M. Steffen, "A simple method for monotonic interpolation in one
 * dimension", 1990) */
function slopes(points: LinePoint[]): number[] {
  const widths: number[] = [];
  const rises: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const width = points[i][0] - points[i - 1][0];
    widths.push(width);
    rises.push((points[i][1] - points[i - 1][1]) / width);
  }
  const inner = rises.slice(1).map((after, i) => {
    const before = rises[i];
    if (before * after <= 0) return 0;
    const mean =
      (before * widths[i + 1] + after * widths[i]) /
      (widths[i] + widths[i + 1]);
    return (
      Math.sign(after) *
      2 *
      Math.min(Math.abs(before), Math.abs(after), 0.5 * Math.abs(mean))
    );
  });
  // the ends bend as the points next to them ask
  const end = (rise: number, next: number) => (3 * rise - next) / 2;
  return [
    end(rises[0], inner[0]),
    ...inner,
    end(rises[rises.length - 1], inner[inner.length - 1]),
  ];
}

/** A line through `points`, at least one */
function runPath(points: LinePoint[], shape: LineShape): string {
  const start = command("M", ...points[0]);
  // closed, so that its round ends make a dot
  if (points.length === 1) return `${start}Z`;
  // two points have no curve between them
  const curve = shape === "smooth" && points.length > 2 ? slopes(points) : null;
  return points.slice(1).reduce((path, [x, y], i) => {
    const [fromX, fromY] = points[i];
    if (curve !== null) {
      const third = (x - fromX) / 3;
      return (
        path +
        command(
          "C",
          fromX + third,
          fromY + third * curve[i],
          x - third,
          y - third * curve[i + 1],
          x,
          y,
        )
      );
    }
    return (
      path +
      (shape === "steps" ? command("L", x, fromY) : "") +
      command("L", x, y)
    );
  }, start);
}

/** The outline of a line through `points`, left to right, broken at each
 * null */
export function linePath(
  points: (LinePoint | null)[],
  shape: LineShape,
): string {
  const runs: LinePoint[][] = [[]];
  for (const point of points)
    if (point === null) runs.push([]);
    else runs[runs.length - 1].push(point);
  return runs
    .filter((run) => run.length > 0)
    .map((run) => runPath(run, shape))
    .join("");
}
