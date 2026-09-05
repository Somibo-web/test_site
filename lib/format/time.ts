/**
 * Time-of-day input formatting — 24-hour, `HH:mm:ss`, everywhere.
 *
 * The same reasoning as lib/format/date.ts: a native `<input type="time">`
 * renders in the BROWSER's locale, so a US-English browser shows a 12-hour
 * AM/PM control. For a birth time that is both inconsistent with every other
 * time this app prints (sunrise, anga end times, dasha periods are all
 * 24-hour) and an easy way to enter 04:06 as 4:06 PM by accident. A text
 * field parsed here is 24-hour for everyone.
 *
 * Unlike dates, the display form and the stored form are identical
 * (`HH:mm:ss`), so there is no two-way conversion — only parsing and
 * normalization.
 */

export const DISPLAY_TIME_HINT = "hh:mm:ss";

/** `:` or `.` between the parts; seconds optional; single digits allowed. */
const TIME_INPUT = /^(\d{1,2})[:.](\d{1,2})(?:[:.](\d{1,2}))?$/;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * "4:06" / "04:06:00" / "4.6.5" -> "04:06:00" / "04:06:05", or null if it is
 * not a real time of day.
 *
 * Seconds default to 00 rather than being rejected, because most people type
 * a birth time to the minute; the pipeline keeps whatever precision is given
 * (the exact second reaches the ephemeris — see lib/jpl/horizons.ts).
 */
export function parseTimeInput(text: string): string | null {
  const m = TIME_INPUT.exec(text.trim());
  if (!m) return null;

  const hours = Number(m[1]);
  const minutes = Number(m[2]);
  const seconds = m[3] === undefined ? 0 : Number(m[3]);

  // 24:00:00 is rejected deliberately: it is a valid end-of-day marker in
  // some notations but not a valid birth instant, and accepting it would
  // silently roll over to the next day downstream.
  if (hours > 23 || minutes > 59 || seconds > 59) return null;

  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

/** Normalize a stored value for display; returns it unchanged if unparseable. */
export function formatTimeValue(value: string): string {
  return parseTimeInput(value) ?? value;
}
