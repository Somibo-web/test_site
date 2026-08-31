import type { PlanetResult, ValidationRow } from "@/types/astrology";
import { angularDifference } from "@/lib/astrology/coordinates";
import { verdictForDifference } from "./angularDifference";

export type GreenstoneInput = Record<string, number | null>; // planet name -> sidereal longitude in degrees

export function buildValidationRows(
  planets: PlanetResult[],
  greenstoneValues: GreenstoneInput
): ValidationRow[] {
  return planets.map((p) => {
    const greenstoneValue = greenstoneValues[p.name] ?? null;
    const ourValue = p.siderealLongitude;
    const differenceDeg = greenstoneValue == null ? null : angularDifference(ourValue, greenstoneValue);
    return {
      planet: p.name,
      greenstoneValue,
      ourValue,
      differenceDeg,
      verdict: verdictForDifference(differenceDeg),
    };
  });
}
