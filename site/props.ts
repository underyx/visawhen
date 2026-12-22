// An island's props on their way to the browser, as JSON in the page. Most of
// it is a chart's points, a list of objects with the same keys, which are
// written as rows under one list of the keys.

interface Packed {
  $keys: string[];
  rows: unknown[][];
}

/** The keys all of the objects in a list have, in the same order, or null
 * when it is no such list */
function sharedKeys(list: unknown[]): string[] | null {
  let shared: string | undefined;
  for (const item of list) {
    if (typeof item !== "object" || item === null || Array.isArray(item))
      return null;
    const keys = JSON.stringify(Object.keys(item));
    shared ??= keys;
    if (keys !== shared) return null;
  }
  return shared === undefined ? null : (JSON.parse(shared) as string[]);
}

export function packProps(props: unknown): string {
  return JSON.stringify(props, (_, value: unknown) => {
    // the charts show one decimal at most
    if (typeof value === "number") return Math.round(value * 1e6) / 1e6;
    if (!Array.isArray(value) || value.length < 4) return value;
    const $keys = sharedKeys(value);
    if ($keys === null) return value;
    return {
      $keys,
      rows: (value as Record<string, unknown>[]).map((item) =>
        // null, as in any JSON list; no component tells the two apart
        $keys.map((key) => item[key] ?? null),
      ),
    } satisfies Packed;
  });
}

export function unpackProps<P>(json: string): P {
  return JSON.parse(json, (_, value: unknown) => {
    if (typeof value !== "object" || value === null || !("$keys" in value))
      return value;
    const { $keys, rows } = value as Packed;
    return rows.map((row) =>
      Object.fromEntries($keys.map((key, index) => [key, row[index]])),
    );
  }) as P;
}
