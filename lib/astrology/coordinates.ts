import { fromZonedTime } from "date-fns-tz";

/**
 * Local birth-time -> UTC conversion. Uses date-fns-tz's IANA timezone
 * database lookup (fromZonedTime) rather than a manual offset table or a
 * hardcoded offset subtraction — DST and historical offset changes are
 * handled correctly for any supported date.
 */
export function localToUtcIso(date: string, time: string, timezone: string): string {
  const timeParts = time.split(":");
  const hh = timeParts[0]?.padStart(2, "0") ?? "00";
  const mm = timeParts[1]?.padStart(2, "0") ?? "00";
  const ss = timeParts[2]?.padStart(2, "0") ?? "00";
  const naiveLocal = `${date}T${hh}:${mm}:${ss}`;
  const utcDate = fromZonedTime(naiveLocal, timezone);
  return utcDate.toISOString();
}

export function motionFromSpeed(speedDegPerDay: number | null): "Direct" | "Retrograde" | "Unknown" {
  if (speedDegPerDay == null) return "Unknown";
  return speedDegPerDay < 0 ? "Retrograde" : "Direct";
}

/** Minimum angular difference between two longitudes, correctly handling the 0/360 boundary. */
export function angularDifference(a: number, b: number): number {
  const diff = Math.abs(((a - b + 540) % 360) - 180);
  return diff;
}
