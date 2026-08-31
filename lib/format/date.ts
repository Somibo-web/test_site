/**
 * Date DISPLAY formatting — day-first (dd-MM-yyyy) everywhere a date is
 * shown to a person.
 *
 * The split this module enforces:
 *
 *   STORED / SENT / COMPUTED   always ISO "yyyy-MM-dd"
 *   SHOWN / TYPED              always "dd-MM-yyyy"
 *
 * Nothing downstream of the UI changes: form state, the request body, every
 * pipeline input and the `birthDetails.birthDate` echoed back in the
 * response all stay ISO, which is the only unambiguous form and the one
 * `localToUtcIso()` and Zod's `^\d{4}-\d{2}-\d{2}$` contract expect. The
 * day-first form exists strictly at the edges — the two date fields the
 * user types into, and the places a date is printed.
 *
 * This is also why the app no longer uses `<input type="date">`: a native
 * date input renders in the BROWSER's locale (mm/dd/yyyy on a US-English
 * browser) and that display format cannot be overridden from the page. A
 * text field parsed by `displayDateToIso` is the only way to guarantee the
 * user sees and types day-first regardless of their browser locale.
 */

/** date-fns pattern for a displayed date. Pair with " HH:mm:ss" for a timestamp. */
export const DISPLAY_DATE_PATTERN = "dd-MM-yyyy";

/** What the user is told to type, and the input placeholder. */
export const DISPLAY_DATE_HINT = "dd-mm-yyyy";

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * "1986-01-01" -> "01-01-1986". Anything that is not an ISO date is
 * returned unchanged rather than mangled into a wrong-looking date.
 */
export function isoToDisplayDate(iso: string): string {
  const m = ISO_DATE.exec(iso.trim());
  if (!m) return iso;
  const [, year, month, day] = m;
  return `${day}-${month}-${year}`;
}

/**
 * "01-01-1986" -> "1986-01-01", or null if it is not a real calendar date.
 *
 * Accepts `-`, `/` or `.` as the separator and one- or two-digit day/month,
 * because those are what people actually type. Rejects impossible dates
 * (31-02-2024, 00-01-2024) by round-tripping through Date rather than only
 * range-checking the parts — 31 February would pass a range check and then
 * silently become 2 March downstream.
 */
export function displayDateToIso(text: string): string | null {
  const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(text.trim());
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);

  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }

  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
