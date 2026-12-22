import { type IssuancesRow, type VisaType } from "../api/consulates";
import { formatCount, formatMonth } from "./consulates";
import { ISSUANCE_STATISTICS_URLS } from "./links";

import { Paper } from "@mantine/core";
import { useState } from "react";
import {
  ChartHeader,
  columnPath,
  Plot,
  RangeButtons,
  thin,
  TooltipLine,
  useChartWidth,
  XAxis,
  YAxis,
} from "./Chart";
import { bands, countAxis } from "./chartMath";

/** State's listing of the monthly reports the counts come from */
const SOURCES: Record<VisaType, { kind: string; url: string }> = {
  IV: { kind: "immigrant", url: ISSUANCE_STATISTICS_URLS.IV },
  NIV: { kind: "nonimmigrant", url: ISSUANCE_STATISTICS_URLS.NIV },
};

/** Mantine's blue.7: 4.2:1 against the white of the chart, where bars need
 * 3:1 */
const BAR_COLOR = "#1c7ed6";
const SERIES_NAME = "Visas issued per month";

/** How many months the chart shows at first: three years, three of each
 * season */
const FIRST_MONTHS = 36;

const HEIGHT = 340;
const MARGIN = { top: 8, right: 8, bottom: 28, left: 44 };

interface Props {
  /** The first month of the counts, "2017-03-01T00:00:00.000Z" */
  from: string;
  /** The visas issued in each month from then on. No month is left out: the
   * page carries these for the browser's script, so they are kept short. */
  counts: number[];
  visaType: VisaType;
  /** What the visas are, for the chart's text alternative: "Montreal
   * CR1/IR1" */
  subject: string;
}

/** What the chart shows, in words, for screen readers: its span and the last
 * 12 months' counts. */
function describe(issuances: IssuancesRow[], subject: string): string {
  const first = issuances[0];
  const last = issuances[issuances.length - 1];
  const recent = issuances
    .slice(-12)
    .map((row) => `${formatMonth(row.month)}: ${formatCount(row.issuances)}`)
    .join("; ");
  return `Bar chart of ${subject} visas issued each month, ${formatMonth(
    first.month,
  )} to ${formatMonth(last.month)}. The last 12 months: ${recent}.`;
}

/** The months of the counts, spelled out */
function monthlyRows(from: string, counts: number[]): IssuancesRow[] {
  const first = new Date(from);
  return counts.map((issuances, index) => ({
    month: new Date(
      Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + index),
    ).toISOString(),
    issuances,
  }));
}

export default function ConsulateChart({
  from,
  counts,
  visaType,
  subject,
}: Props) {
  const source = SOURCES[visaType];
  const issuances = monthlyRows(from, counts);
  const [boxRef, width] = useChartWidth();
  const [range, setRange] = useState(0);
  const rows = range === 0 ? issuances.slice(-FIRST_MONTHS) : issuances;
  const plotWidth = width - MARGIN.left - MARGIN.right;
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const { step, barWidth, middles: xs } = bands(rows.length, plotWidth);
  const { y, ticks: yTicks } = countAxis(
    Math.max(1, ...rows.map((row) => row.issuances)),
    plotHeight,
    5,
  );
  const januaries = rows.flatMap((row, index) =>
    row.month.slice(5, 7) === "01"
      ? [{ x: xs[index], label: row.month.slice(0, 4) }]
      : [],
  );
  return (
    <Paper withBorder p="md" mx={0} component="figure">
      <ChartHeader
        title={SERIES_NAME}
        range={
          issuances.length > FIRST_MONTHS && (
            <RangeButtons
              labels={["Last 3 years", "All years"]}
              value={range}
              onChange={setRange}
            />
          )
        }
      />
      <Plot
        boxRef={boxRef}
        width={width}
        height={HEIGHT}
        margin={MARGIN}
        description={describe(issuances, subject)}
        xs={xs}
        band={step}
        tooltip={(index) => (
          <>
            <strong>{formatMonth(rows[index].month)}</strong>
            <TooltipLine
              series={{ name: SERIES_NAME, color: BAR_COLOR, mark: "bar" }}
            >
              {formatCount(rows[index].issuances)} visas issued
            </TooltipLine>
          </>
        )}
      >
        {() => (
          <>
            <YAxis
              // Whole visas only: a class with at most a visa or two a month
              // would otherwise get ticks at 0.5, 1.5 and so on.
              ticks={yTicks.filter(Number.isInteger)}
              y={y}
              width={plotWidth}
              format={formatCount}
              left={MARGIN.left}
            />
            {rows.map((row, index) => {
              const top = y(row.issuances);
              return (
                <path
                  key={row.month}
                  d={columnPath(
                    xs[index] - barWidth / 2,
                    top,
                    barWidth,
                    plotHeight - top,
                    barWidth >= 8 ? 4 : 0,
                  )}
                  fill={BAR_COLOR}
                />
              );
            })}
            <XAxis ticks={thin(januaries)} y={plotHeight} width={plotWidth} />
          </>
        )}
      </Plot>
      <figcaption>
        Source: the U.S. Department of State&rsquo;s{" "}
        <a href={source.url}>monthly {source.kind} visa issuance statistics</a>.
      </figcaption>
    </Paper>
  );
}
