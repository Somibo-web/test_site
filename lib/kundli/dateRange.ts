/**
 * Whole calendar years the DE440s file (1849-12-26 to 2150-01-22) can serve,
 * leaving room for the Panchang and motion searches around the date.
 */
const FIRST_DATE = "1850-01-01";
const LAST_DATE = "2149-12-31";

/** Why this YYYY-MM-DD date cannot be calculated, or null if it can. */
export function dateProblem(date: string): string | null {
  const supported = `Dates from ${FIRST_DATE} to ${LAST_DATE} are supported.`;
  const parsed = new Date(`${date}T00:00:00Z`);
  // Date rolls 2026-02-31 over into March, so compare it with what was asked.
  if (Number.isNaN(parsed.getTime()) || !parsed.toISOString().startsWith(date)) {
    return `${date} is not a real calendar date. ${supported}`;
  }
  if (date < FIRST_DATE || date > LAST_DATE) return `${date} is outside the ephemeris range. ${supported}`;
  return null;
}
