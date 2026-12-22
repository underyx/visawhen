import React from "react";
import type { MonthlyNumbers } from "../components/monthlyNumbers";
import { formatCount } from "../components/uscis";
import { Anchor, Stack, Table, Text } from "./ui";

/** The last few months of a form's numbers, the newest first, under the
 * quarterly chart: filings, decisions and the pile at the end of each month,
 * the same three things the chart draws. `wholeForm` names the form when the
 * page shows one of its categories and the months are for all of them
 * together. */
export default function UscisMonths({
  id,
  monthly,
  wholeForm = null,
}: {
  /** For links to it from the top of the page */
  id: string;
  monthly: MonthlyNumbers;
  wholeForm?: string | null;
}) {
  const { points, source, notes } = monthly;
  return (
    <Stack gap="xs" id={id}>
      <Text>
        {wholeForm === null
          ? "Month by month:"
          : `Month by month, all ${wholeForm} categories together:`}
      </Text>
      {/* narrow enough for a 360px phone without wrapping a cell */}
      <Table
        minWidth={280}
        pinned={false}
        striped
        right="numbers"
        spacing={4}
        style={{ whiteSpace: "nowrap" }}
      >
        <thead>
          <tr>
            <th>Month</th>
            <th>Filed</th>
            <th>Decided</th>
            <th>Pending</th>
          </tr>
        </thead>
        <tbody>
          {[...points].reverse().map((point) => (
            <tr key={point.quarter}>
              <td>{point.label}</td>
              <td>{formatCount(point.received)}</td>
              <td>{formatCount(point.completions)}</td>
              <td>{formatCount(point.pending)}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      {notes.map(({ label, text }) => (
        <Text size="xs" c="dimmed" key={`${label} ${text}`}>
          USCIS&rsquo;s note for {label}: &ldquo;{text}&rdquo;
        </Text>
      ))}
      <Text size="xs" c="dimmed">
        Pending is counted on the last day of each month. USCIS counts months
        and quarters separately, so these can differ a little from the chart.
        Source: USCIS&rsquo;s{" "}
        <Anchor href={source} target="_blank" rel="noopener">
          Application Processing Data
        </Anchor>{" "}
        reports.
      </Text>
    </Stack>
  );
}
