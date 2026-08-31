import { RASHIS, type RashiInfo } from "./rashi";
import type { KundliChart, KundliChartHouse, AscendantResult, PlanetResult } from "@/types/astrology";

/**
 * Navamsa (D9) divisional chart — the standard "one more chart" alongside
 * Rashi (D1) in Vedic software. Purely geometric from a sidereal longitude,
 * nothing else, exactly like Rashi/Nakshatra/KP.
 *
 * Each 30° sign is split into 9 navamsa parts of 3°20' each. The navamsa
 * SIGN sequence starting point depends on the birth sign's element
 * (movable/fixed/dual) in classical texts, but that three-way rule
 * collapses to one closed-form expression:
 *
 *   navamsaSignIndex = (rashiIndex * 9 + navamsaPartIndex) mod 12
 *
 * This is the standard, widely-used D9 formula (equivalent to: movable
 * signs' navamsas start at themselves, fixed signs' start at the 9th sign
 * from themselves, dual signs' start at the 5th sign from themselves — all
 * three fall out of the one modular formula above).
 */

export interface NavamsaPosition {
  rashi: RashiInfo;
  rashiIndex: number; // 0-11, navamsa sign
  navamsaPartIndex: number; // 0-8, which 3°20' part of the birth sign
  degreeInNavamsaPart: number; // 0-3.333..., position within that part
}

const NAVAMSA_SPAN = 30 / 9; // 3.333...°

export function navamsaFromSiderealLongitude(siderealLongitude: number): NavamsaPosition {
  const lon = ((siderealLongitude % 360) + 360) % 360;
  const rashiIndex = Math.floor(lon / 30);
  const degreeInSign = lon - rashiIndex * 30;
  const navamsaPartIndex = Math.min(8, Math.floor(degreeInSign / NAVAMSA_SPAN));
  const degreeInNavamsaPart = degreeInSign - navamsaPartIndex * NAVAMSA_SPAN;
  const navamsaRashiIndex = (rashiIndex * 9 + navamsaPartIndex) % 12;

  return {
    rashi: RASHIS[navamsaRashiIndex],
    rashiIndex: navamsaRashiIndex,
    navamsaPartIndex,
    degreeInNavamsaPart,
  };
}

/**
 * Navamsa (D9) chart: Whole-Sign-style, exactly like the default Rashi
 * chart (lib/astrology/houses.ts buildChart) but keyed on each object's
 * NAVAMSA sign instead of its natal sign — the Ascendant's own navamsa sign
 * is house 1, and each following sign in zodiacal order is the next house.
 */
export function buildNavamsaChart(
  ascendant: AscendantResult,
  ascendantNavamsa: NavamsaPosition,
  planets: Array<PlanetResult & { navamsaRashi: string }>
): KundliChart {
  const houses: KundliChartHouse[] = Array.from({ length: 12 }, (_, i) => {
    const rashiIndex = (ascendantNavamsa.rashiIndex + i) % 12;
    return {
      house: i + 1,
      rashi: RASHIS[rashiIndex].name,
      rashiSanskrit: RASHIS[rashiIndex].sanskrit,
      objects: [] as string[],
    };
  });

  for (const p of planets) {
    const h = houses.find((x) => x.rashi === p.navamsaRashi);
    if (h) h.objects.push(p.label ?? p.name);
  }

  return { ascendant, houses };
}
