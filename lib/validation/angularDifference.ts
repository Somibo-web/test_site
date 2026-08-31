export { angularDifference } from "@/lib/astrology/coordinates";

export type DifferenceVerdict = "exact" | "small" | "large" | "unavailable";

/** Thresholds are conservative: sidereal longitude agreement within ~6' is "exact"-tier for this validation tool. */
export function verdictForDifference(diffDeg: number | null): DifferenceVerdict {
  if (diffDeg == null) return "unavailable";
  if (diffDeg <= 0.1) return "exact"; // ~6 arcminutes
  if (diffDeg <= 2) return "small";
  return "large";
}
