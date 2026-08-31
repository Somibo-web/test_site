import { RASHIS } from "./rashi";
import type { KundliChart, KundliChartHouse, AscendantResult, PlanetResult } from "@/types/astrology";

/**
 * Whole Sign houses ONLY: the Ascendant's Rashi = House 1, and each
 * subsequent Rashi in zodiacal order is the next house. The North Indian
 * chart has FIXED house positions on screen; it is the RASHI that rotates
 * into each fixed house position according to the Ascendant. This module is
 * the single canonical source of house numbers — components must never
 * recompute a house independently (see components/kundli/KundliChart.tsx).
 */

export function ascendantSignIndex(ascendantSiderealLongitude: number): number {
  return Math.floor((((ascendantSiderealLongitude % 360) + 360) % 360) / 30);
}

export function houseOfLongitude(siderealLongitude: number, ascendantSiderealLongitude: number): number {
  const ascIndex = ascendantSignIndex(ascendantSiderealLongitude);
  const objIndex = Math.floor((((siderealLongitude % 360) + 360) % 360) / 30);
  return ((objIndex - ascIndex + 12) % 12) + 1;
}

export function buildChart(ascendant: AscendantResult, planets: PlanetResult[]): KundliChart {
  const ascIndex = ascendantSignIndex(ascendant.siderealLongitude);

  const houses: KundliChartHouse[] = Array.from({ length: 12 }, (_, i) => {
    const houseNumber = i + 1;
    const rashiIndex = (ascIndex + i) % 12;
    return {
      house: houseNumber,
      rashi: RASHIS[rashiIndex].name,
      rashiSanskrit: RASHIS[rashiIndex].sanskrit,
      objects: [],
    };
  });

  for (const p of planets) {
    if (p.house == null) continue;
    const h = houses.find((h) => h.house === p.house);
    if (h) h.objects.push(p.label ?? p.name);
  }

  return { ascendant, houses };
}
