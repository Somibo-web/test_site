import sweph from "sweph";

/**
 * Ayanamsa calculation and tropical -> sidereal conversion. Two selectable
 * methods (see AyanamsaMethod): "lahiri" (this app's original default, an
 * approximation — see the note on lahiriAyanamsa below) and "krishnamurti"
 * (the KP/Krishnamurti ayanamsa KP astrology and the Cuspal/Bhava Chalit
 * charts in this app are built around).
 *
 * krishnamurtiAyanamsa calls the real Swiss Ephemeris library (`sweph`,
 * already a dependency — see lib/ephemeris/swissEphemerisProvider.ts)
 * directly, via its SE_SIDM_KRISHNAMURTI sidereal mode, rather than
 * hand-deriving a reference-epoch-plus-precession-rate approximation like
 * lahiriAyanamsa does — Swiss Ephemeris's precession model (Vondrak 2011 /
 * IAU2006 theory, not a linear rate) is not something worth re-approximating
 * a second time when the real implementation is one dependency away.
 *
 * IMPORTANT (concurrency): `sweph.set_sid_mode` sets a GLOBAL state in the
 * native library, not a per-call parameter — calling it is only safe when
 * followed IMMEDIATELY by the read that depends on it, with no `await` (no
 * point where another request's synchronous code could run and change the
 * mode) in between. krishnamurtiAyanamsa follows that rule; never split it
 * into a separate "set mode" + "read" pair elsewhere in the codebase.
 */

export type AyanamsaMethod = "lahiri" | "krishnamurti";

const LAHIRI_METHOD_LABEL =
  "Lahiri (Chitra Paksha), reference epoch J2000.0 = 23.85675 deg + IAU2006 precession rate (5028.796195 arcsec/century) — an approximation, see lib/astrology/sidereal.ts.";
const KRISHNAMURTI_METHOD_LABEL =
  "Krishnamurti / KP ayanamsa, via Swiss Ephemeris (SE_SIDM_KRISHNAMURTI) — the ayanamsa KP astrology and this app's Cuspal/Bhava Chalit charts are conventionally paired with.";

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
 * explicitly so any discrepancy during Greenstone validation is traceable.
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

/** Krishnamurti/KP ayanamsa (degrees) for a given Julian Day (UT), via the real Swiss Ephemeris library. */
export function krishnamurtiAyanamsa(julianDayUt: number): number {
  sweph.set_sid_mode(sweph.constants.SE_SIDM_KRISHNAMURTI, 0, 0);
  const result = sweph.get_ayanamsa_ex_ut(julianDayUt, sweph.constants.SEFLG_MOSEPH);
  return normalizeDegrees(result.data);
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
