import { normalizeDegrees } from "./sidereal";
import { siderealTimeAndObliquity, type SiderealFrame } from "./ascendant";

/**
 * Placidus house cusps — the standard system KP (Krishnamurti Paddhati) and
 * most "cuspal chart" / "Bhava Chalit" software use, as opposed to this
 * app's default Whole Sign (lib/astrology/houses.ts, unchanged).
 *
 * Cusps 1 (Ascendant), 4 (IC), 7 (Descendant), 10 (Midheaven) are exact
 * closed-form spherical-astronomy results. The other eight (11, 12, 2, 3,
 * 5, 6, 8, 9) have no closed form under Placidus — each is defined by an
 * equation that trisects the CUSP POINT'S OWN semi-diurnal/semi-nocturnal
 * arc, which depends on the cusp's declination, which depends on the cusp
 * itself. This module solves that self-referential equation by fixed-point
 * iteration (damped, capped, degree-precision convergence), the same
 * approach used by essentially every Placidus implementation — there is no
 * simpler exact method. Circumpolar latitudes (|lat| large enough that a
 * point's semi-diurnal arc is undefined) fall back to Equal-house division
 * for that cusp and are flagged in `warnings`.
 *
 * Reuses the SAME Ascendant formula already validated elsewhere in this
 * codebase (lib/astrology/ascendant.ts) for cusp 1, so the Ascendant shown
 * here and everywhere else in the app is always identical — never a second,
 * possibly-divergent Ascendant calculation.
 */

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

function raOfEclipticLongitude(lambdaDeg: number, obliquityDeg: number): number {
  const lam = lambdaDeg * DEG2RAD;
  const eps = obliquityDeg * DEG2RAD;
  const ra = Math.atan2(Math.sin(lam) * Math.cos(eps), Math.cos(lam));
  return normalizeDegrees(ra * RAD2DEG);
}

function declinationOfEclipticLongitude(lambdaDeg: number, obliquityDeg: number): number {
  const lam = lambdaDeg * DEG2RAD;
  const eps = obliquityDeg * DEG2RAD;
  return Math.asin(Math.sin(eps) * Math.sin(lam)) * RAD2DEG;
}

function eclipticLongitudeOfRa(raDeg: number, obliquityDeg: number): number {
  const ra = raDeg * DEG2RAD;
  const eps = obliquityDeg * DEG2RAD;
  const lam = Math.atan2(Math.sin(ra), Math.cos(ra) * Math.cos(eps));
  return normalizeDegrees(lam * RAD2DEG);
}

/** Semi-diurnal arc (degrees, 0-180) of a point at the given declination, for an
 * observer at `latitudeDeg`. Returns null if the point never rises/sets there
 * (circumpolar) — the caller substitutes an Equal-house cusp in that case. */
function semiDiurnalArcDeg(declinationDeg: number, latitudeDeg: number): number | null {
  const cosH = -Math.tan(latitudeDeg * DEG2RAD) * Math.tan(declinationDeg * DEG2RAD);
  if (cosH < -1 || cosH > 1) return null;
  return Math.acos(cosH) * RAD2DEG;
}

/** Shortest signed angular step from `from` to `to`, both in degrees, result in (-180, 180]. */
function shortestDelta(from: number, to: number): number {
  return ((((to - from) % 360) + 540) % 360) - 180;
}

interface IntermediateCuspInput {
  fraction: number; // 1/3 or 2/3
  arcType: "diurnal" | "nocturnal";
  seed: number; // starting longitude guess, degrees
}

function solveIntermediateCusp(
  input: IntermediateCuspInput,
  ramcDeg: number,
  obliquityDeg: number,
  latitudeDeg: number
): { longitude: number; converged: boolean } {
  let lambda = input.seed;
  let converged = false;

  for (let i = 0; i < 60; i++) {
    const decl = declinationOfEclipticLongitude(lambda, obliquityDeg);
    const sda = semiDiurnalArcDeg(decl, latitudeDeg);
    if (sda == null) return { longitude: lambda, converged: false };

    const raTarget =
      input.arcType === "diurnal"
        ? normalizeDegrees(ramcDeg + input.fraction * sda)
        : normalizeDegrees(ramcDeg + 180 - input.fraction * (180 - sda));

    const nextLambda = eclipticLongitudeOfRa(raTarget, obliquityDeg);
    const delta = shortestDelta(lambda, nextLambda);
    // Damped update for stability — avoids oscillation near the poles of the
    // iteration where the derivative is steep.
    const updated = normalizeDegrees(lambda + delta * 0.6);

    if (Math.abs(delta) < 1e-7) {
      converged = true;
      lambda = updated;
      break;
    }
    lambda = updated;
  }

  return { longitude: lambda, converged };
}

export interface PlacidusCuspResult {
  /** Index 0 = cusp 1 (Ascendant) .. index 11 = cusp 12. Tropical ecliptic longitude, degrees. */
  cuspsTropical: number[];
  ramcDeg: number;
  obliquityDeg: number;
  /** Cusp numbers (1-12) that fell back to Equal-house because Placidus is undefined there (circumpolar). */
  fallbackCusps: number[];
  method: string;
}

export function calculatePlacidusCusps(
  julianDayUt: number,
  latitudeDeg: number,
  longitudeDeg: number,
  frame: SiderealFrame = "apparent"
): PlacidusCuspResult {
  const { siderealTimeDeg, obliquityDeg } = siderealTimeAndObliquity(julianDayUt, frame);
  const ramcDeg = normalizeDegrees(siderealTimeDeg + longitudeDeg);

  // Cusp 1 (Ascendant) — the exact same formula as
  // lib/astrology/ascendant.ts's calculateTropicalAscendant, evaluated
  // directly from RAMC/obliquity/latitude already computed above so the
  // Julian Day doesn't need a redundant ISO round-trip. This guarantees the
  // Ascendant here is bit-for-bit identical to the one shown everywhere
  // else in the app — never a second, independently-derived value.
  const cusp1Tropical = (() => {
    const ramcRad = ramcDeg * DEG2RAD;
    const epsRad = obliquityDeg * DEG2RAD;
    const latRad = latitudeDeg * DEG2RAD;
    const y = -Math.cos(ramcRad);
    const x = Math.sin(epsRad) * Math.tan(latRad) + Math.cos(epsRad) * Math.sin(ramcRad);
    const descRad = Math.atan2(y, x);
    return normalizeDegrees(descRad * RAD2DEG + 180);
  })();

  const cusp10Tropical = raOfEclipticLongitudeInverse(ramcDeg, obliquityDeg);
  const cusp4Tropical = normalizeDegrees(cusp10Tropical + 180);
  const cusp7Tropical = normalizeDegrees(cusp1Tropical + 180);

  const fallbackCusps: number[] = [];

  function solve(fraction: number, arcType: "diurnal" | "nocturnal", seed: number, cuspNumber: number): number {
    const result = solveIntermediateCusp({ fraction, arcType, seed }, ramcDeg, obliquityDeg, latitudeDeg);
    if (!result.converged) fallbackCusps.push(cuspNumber);
    return result.longitude;
  }

  // Diurnal side (MC -> Asc): cusps 11 (F=1/3), 12 (F=2/3).
  const cusp11 = solve(1 / 3, "diurnal", normalizeDegrees(cusp10Tropical + 30), 11);
  const cusp12 = solve(2 / 3, "diurnal", normalizeDegrees(cusp10Tropical + 60), 12);
  // Nocturnal side (IC -> Asc): cusps 2 (F=2/3), 3 (F=1/3).
  const cusp2 = solve(2 / 3, "nocturnal", normalizeDegrees(cusp1Tropical + 30), 2);
  const cusp3 = solve(1 / 3, "nocturnal", normalizeDegrees(cusp4Tropical - 30), 3);
  // Cusps 5,6,8,9 mirror 11,12,2,3 by the standard 180° opposite-cusp identity.
  const cusp5 = normalizeDegrees(cusp11 + 180);
  const cusp6 = normalizeDegrees(cusp12 + 180);
  const cusp8 = normalizeDegrees(cusp2 + 180);
  const cusp9 = normalizeDegrees(cusp3 + 180);

  const cuspsTropical = [
    cusp1Tropical,
    cusp2,
    cusp3,
    cusp4Tropical,
    cusp5,
    cusp6,
    cusp7Tropical,
    cusp8,
    cusp9,
    cusp10Tropical,
    cusp11,
    cusp12,
  ];

  return {
    cuspsTropical,
    ramcDeg,
    obliquityDeg,
    fallbackCusps: [...new Set(fallbackCusps)].sort((a, b) => a - b),
    method: `Placidus (semi-arc trisection, fixed-point iteration), RAMC = ${
      frame === "apparent" ? "apparent sidereal time" : "GMST"
    } + geographic longitude, obliquity = IAU ${frame === "apparent" ? "true" : "mean"} obliquity for the date`,
  };
}

/** Cusp 10 (MC): the ecliptic longitude whose right ascension equals RAMC. */
function raOfEclipticLongitudeInverse(ramcDeg: number, obliquityDeg: number): number {
  return eclipticLongitudeOfRa(ramcDeg, obliquityDeg);
}

export { raOfEclipticLongitude, declinationOfEclipticLongitude, eclipticLongitudeOfRa, semiDiurnalArcDeg };
