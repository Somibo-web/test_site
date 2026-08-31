import { rashiFromSiderealLongitude } from "./rashi";
import { normalizeDegrees } from "./sidereal";
import type { KundliChart, KundliChartHouse, AscendantResult, PlanetResult } from "@/types/astrology";

/**
 * House assignment for the two Placidus-cusp-based chart styles this app
 * offers alongside the default Whole Sign chart (lib/astrology/houses.ts):
 *
 * - Cuspal / KP chart: house N starts exactly AT cusp N and runs to cusp
 *   N+1. This is what KP astrology calls the "cuspal chart".
 * - Bhava Chalit chart: the same Placidus cusps are re-interpreted as the
 *   MIDDLE of each house ("Bhava Madhya") rather than its start — the house
 *   boundaries ("Bhava Sandhi") are the midpoints between consecutive
 *   cusps. A planet within a few degrees of a Whole Sign boundary can
 *   therefore land in a different house here than in the cuspal chart, even
 *   though both use the same underlying cusp longitudes — this is the
 *   documented, real difference between the two systems, not a bug.
 *
 * Both take `cuspsSidereal` (index 0 = cusp 1 .. index 11 = cusp 12,
 * already converted to sidereal by the caller) computed by
 * lib/astrology/cusps.ts.
 */

function arcLength(fromDeg: number, toDeg: number): number {
  return normalizeDegrees(toDeg - fromDeg);
}

function circularMidpoint(fromDeg: number, toDeg: number): number {
  return normalizeDegrees(fromDeg + arcLength(fromDeg, toDeg) / 2);
}

/**
 * House number (1-12) whose [boundaries[h-1], boundaries[h]) arc contains
 * `lon`. The 12 arcs always tile the full 360° circle exactly (each spans
 * arcLength(boundaries[i], boundaries[i+1]), and those spans sum to 360° by
 * construction), so exactly one of them always matches.
 */
function houseFromBoundaries(lon: number, boundaries: number[]): number {
  const l = normalizeDegrees(lon);
  for (let i = 0; i < 12; i++) {
    const start = boundaries[i];
    const span = arcLength(start, boundaries[(i + 1) % 12]);
    const offset = arcLength(start, l);
    if (offset < span + 1e-9) return i + 1;
  }
  return 1; // unreachable in practice — see the tiling argument above
}

export function cuspalHouseOfLongitude(lon: number, cuspsSidereal: number[]): number {
  return houseFromBoundaries(lon, cuspsSidereal);
}

export function bhavaChalitHouseOfLongitude(lon: number, cuspsSidereal: number[]): number {
  const boundaries = cuspsSidereal.map((_, i) =>
    circularMidpoint(cuspsSidereal[(i + 11) % 12], cuspsSidereal[i])
  );
  return houseFromBoundaries(lon, boundaries);
}

function buildCuspBasedChart(
  ascendant: AscendantResult,
  planets: PlanetResult[],
  houseField: "cuspalHouse" | "bhavaChalitHouse",
  cuspsSidereal: number[]
): KundliChart {
  const houses: KundliChartHouse[] = Array.from({ length: 12 }, (_, i) => {
    const houseNumber = i + 1;
    // The rashi shown in each house cell is whichever sign the cusp itself
    // (its start, for cuspal; its Bhava Madhya, for bhava chalit) falls in —
    // the display convention every North-Indian-style cuspal/bhava chart
    // uses, since a cusp-based house is not a clean 30° whole sign.
    const rashiPos = rashiFromSiderealLongitude(cuspsSidereal[i]);
    return {
      house: houseNumber,
      rashi: rashiPos.rashi.name,
      rashiSanskrit: rashiPos.rashi.sanskrit,
      objects: [] as string[],
    };
  });

  for (const p of planets) {
    const h = p[houseField];
    if (h == null) continue;
    const target = houses.find((x) => x.house === h);
    if (target) target.objects.push(p.label ?? p.name);
  }

  return { ascendant, houses };
}

export function buildCuspalChart(
  ascendant: AscendantResult,
  planets: PlanetResult[],
  cuspsSidereal: number[]
): KundliChart {
  return buildCuspBasedChart(ascendant, planets, "cuspalHouse", cuspsSidereal);
}

export function buildBhavaChalitChart(
  ascendant: AscendantResult,
  planets: PlanetResult[],
  cuspsSidereal: number[]
): KundliChart {
  return buildCuspBasedChart(ascendant, planets, "bhavaChalitHouse", cuspsSidereal);
}
