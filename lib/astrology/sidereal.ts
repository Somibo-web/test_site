import { jdTtFromUt } from "@/lib/astronomy/time";
import { nutation } from "@/lib/astronomy/frames";

/**
 * Ayanamsa calculation and tropical -> sidereal conversion. Two selectable
 * methods (see AyanamsaMethod): "lahiri" (this app's original default, an
 * approximation — see the note on lahiriAyanamsa below) and "krishnamurti"
 * (the KP/Krishnamurti ayanamsa KP astrology and the Cuspal/Bhava Chalit
 * charts in this app are built around).
 *
 * krishnamurtiAyanamsa is a fixed value at J2000.0 plus IAU 2006 precession
 * plus nutation in longitude, all computed in this codebase (no external
 * ephemeris library). It is pure and has no global state.
 */

export type AyanamsaMethod = "lahiri" | "krishnamurti";

const LAHIRI_METHOD_LABEL =
  "Lahiri (Chitra Paksha), reference epoch J2000.0 = 23.85675 deg + IAU2006 precession rate (5028.796195 arcsec/century) — an approximation, see lib/astrology/sidereal.ts.";
const KRISHNAMURTI_METHOD_LABEL =
  "Krishnamurti / KP ayanamsa: 23.76024004 deg at J2000.0 + IAU2006 precession + nutation in longitude — the ayanamsa KP astrology and this app's Cuspal/Bhava Chalit charts are conventionally paired with.";

/**
 * N.C. Lahiri's ayanamsa is defined relative to a fixed epoch value plus
 * the precession rate of the equinoxes. This implementation uses the
 * standard reference-epoch formula also used by Swiss Ephemeris's Lahiri
 * mode (SIDM_LAHIRI): a reference ayanamsa value at J2000.0 (or another
 * fixed reference date) plus a linear precession term, refined with the
 * IAU 2006 precession rate. This is a numerical approximation of the
 * official Lahiri (Indian government Calendar Reform Committee) value —
 * it is NOT a hardcoded constant subtracted from every longitude; it is
 * evaluated fresh for the Julian Day of each calculation.
 *
 * For production-grade agreement with Swiss Ephemeris to the arcsecond,
 * swap this for a direct call to Swiss Ephemeris (see README "Adding
 * SwissEphemerisProvider") — this module documents its own method
 * explicitly so any discrepancy against a reference chart is traceable.
 */

const J2000_JD = 2451545.0;

// Lahiri ayanamsa at J2000.0 (2000-01-01 12:00 TT), degrees.
// Reference: N.C. Lahiri / Indian Astronomical Ephemeris definition, as
// reproduced in the Swiss Ephemeris documentation (astro.com/swisseph).
const LAHIRI_AYANAMSA_AT_J2000 = 23.85675;

// General precession in longitude, IAU 2006, arcsec/Julian century at J2000.
const PRECESSION_ARCSEC_PER_CENTURY = 5028.796195;
const PRECESSION_DEG_PER_DAY = PRECESSION_ARCSEC_PER_CENTURY / 3600 / 36525;

export function julianDayFromUtcIso(isoUtc: string): number {
  const d = new Date(isoUtc);
  return d.getTime() / 86400000 + 2440587.5;
}

/** Lahiri ayanamsa (degrees) for a given Julian Day (UT), computed fresh — not a fixed constant. */
export function lahiriAyanamsa(julianDayUt: number): number {
  const daysSinceJ2000 = julianDayUt - J2000_JD;
  const ayanamsa = LAHIRI_AYANAMSA_AT_J2000 + PRECESSION_DEG_PER_DAY * daysSinceJ2000;
  return normalizeDegrees(ayanamsa);
}

export function normalizeDegrees(deg: number): number {
  let d = deg % 360;
  if (d < 0) d += 360;
  return d;
}

/** Krishnamurti/KP ayanamsa (degrees) for a given Julian Day (UT). */
export function krishnamurtiAyanamsa(julianDayUt: number): number {
  const jdTt = jdTtFromUt(julianDayUt);
  const T = (jdTt - 2451545) / 36525;
  const precession = (5028.796195 * T + 1.1054348 * T * T) / 3600;
  return normalizeDegrees(23.76024004 + precession + (nutation(jdTt).dpsi * 180) / Math.PI);
}

export function ayanamsaForMethod(
  method: AyanamsaMethod,
  julianDayUt: number
): { value: number; label: string } {
  if (method === "krishnamurti") {
    return { value: krishnamurtiAyanamsa(julianDayUt), label: KRISHNAMURTI_METHOD_LABEL };
  }
  return { value: lahiriAyanamsa(julianDayUt), label: LAHIRI_METHOD_LABEL };
}

export interface SiderealConversionResult {
  tropicalLongitude: number;
  ayanamsa: number;
  ayanamsaMethod: string;
  siderealLongitude: number;
}

export function tropicalToSidereal(
  tropicalLongitude: number,
  julianDayUt: number,
  ayanamsaMethod: AyanamsaMethod = "lahiri"
): SiderealConversionResult {
  const { value: ayanamsa, label } = ayanamsaForMethod(ayanamsaMethod, julianDayUt);
  const siderealLongitude = normalizeDegrees(tropicalLongitude - ayanamsa);
  return {
    tropicalLongitude: normalizeDegrees(tropicalLongitude),
    ayanamsa,
    ayanamsaMethod: label,
    siderealLongitude,
  };
}
