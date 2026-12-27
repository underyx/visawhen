// Finds the area of a map (data/areas/) that a position is in.

/** A map of areas, as data/areas/main.ts writes it */
export interface AreaMap {
  /** The degrees of longitude and latitude a step on the grid is */
  scale: [number, number];
  /** The longitude and latitude the grid starts at */
  origin: [number, number];
  /** Each line as x and y in turn: where it starts on the grid, then the
   * steps from each point to the next */
  lines: number[][];
  /** The lines around each area, those around its holes too, by its key */
  areas: Record<string, number[]>;
}

export interface Position {
  latitude: number;
  longitude: number;
}

const KM_PER_DEGREE = 111.2;

/** The square of how far the point 0, 0 is from a line from a to b */
function distance2(ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const length2 = dx * dx + dy * dy;
  const along =
    length2 === 0
      ? 0
      : Math.min(1, Math.max(0, -(ax * dx + ay * dy) / length2));
  return (ax + along * dx) ** 2 + (ay + along * dy) ** 2;
}

/** The key of the area a position is in, or else of the nearest one within
 * `reach` kilometers: the maps leave out lakes, parks and the finer turns of
 * a coast. Null when there is none. */
export function areaAt(
  { scale, origin, lines, areas }: AreaMap,
  { latitude, longitude }: Position,
  reach: number,
): string | null {
  // kilometers east and north of the position
  const kmY = scale[1] * KM_PER_DEGREE;
  const kmX = scale[0] * KM_PER_DEGREE * Math.cos((latitude * Math.PI) / 180);
  const x0 = (longitude - origin[0]) / scale[0];
  const y0 = (latitude - origin[1]) / scale[1];
  // for each line, whether a ray from the position to the east crosses it an
  // odd number of times, and how near it comes
  const read = lines.map((line) => {
    let odd = false;
    let near = Infinity;
    let x = line[0] - x0;
    let y = line[1] - y0;
    for (let i = 2; i < line.length; i += 2) {
      const nextX = x + line[i];
      const nextY = y + line[i + 1];
      if (y > 0 !== nextY > 0 && x - (y * (nextX - x)) / (nextY - y) > 0)
        odd = !odd;
      near = Math.min(
        near,
        distance2(x * kmX, y * kmY, nextX * kmX, nextY * kmY),
      );
      x = nextX;
      y = nextY;
    }
    return { odd, near };
  });
  let nearest: string | null = null;
  let least = reach ** 2;
  for (const [key, around] of Object.entries(areas)) {
    // a ray from inside the area leaves it one more time than it enters it
    if (around.filter((index) => read[index].odd).length % 2 === 1) return key;
    for (const index of around)
      if (read[index].near < least) {
        least = read[index].near;
        nearest = key;
      }
  }
  return nearest;
}
