/** A wait for a visa appointment, in months as the data has it
 * (data/consulates/wait_times.ts), in words. State counts a month as 30 days
 * and rounds to half months; 0 is less than half a month. */
export function formatWait(months: number | null): string {
  if (months === null) return "No data";
  if (months === 0) return "under 15 days";
  return `${months} ${months === 1 ? "month" : "months"}`;
}
