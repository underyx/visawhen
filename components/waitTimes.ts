/** The kinds of temporary visas that State gives an appointment wait for */
export const VISA_KINDS = [
  {
    key: "visitor",
    name: "Visitor",
    codes: "B-1 and B-2 visas",
  },
  {
    key: "student",
    name: "Student",
    codes: "F, M and J visas, for students and exchange visitors",
  },
  {
    key: "work",
    name: "Work",
    codes: "H, L, O, P and Q visas",
  },
  {
    key: "crew",
    name: "Crew",
    codes: "C and D visas, for crew and for transit",
  },
] as const;

export type VisaKind = (typeof VISA_KINDS)[number]["key"];

/** A range of waits in months: "0–1.5 months", "8–22 months" */
export function formatWaitRange(low: number, high: number): string {
  if (low === high)
    return low === 0 ? formatWait(low) : `about ${formatWait(low)}`;
  return `${low}–${high} months`;
}

/** A wait for a visa appointment, in months as the data has it
 * (data/consulates/wait_times.ts), in words. State counts a month as 30 days
 * and rounds to half months; 0 is less than half a month. */
export function formatWait(months: number | null): string {
  if (months === null) return "No data";
  if (months === 0) return "under 15 days";
  return `${months} ${months === 1 ? "month" : "months"}`;
}
