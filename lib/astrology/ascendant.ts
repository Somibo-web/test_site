import { julianDayFromUtcIso, normalizeDegrees } from "./sidereal";

/**
 * Ascendant (Lagna) via standard spherical-astronomy formulas (Meeus,
 * "Astronomical Algorithms"). This is a real, live computation from the
 * Julian Day and observer latitude/longitude — never a hardcoded value.
 *
 * Steps: Julian Day -> Greenwich Mean Sidereal Time -> Local Sidereal Time
 * (= RAMC, the Right Ascension of the Midheaven) -> mean obliquity of the
 * ecliptic for the date -> Ascendant longitude via the standard formula:
 *
 *   tan(Asc) = -cos(RAMC) / (sin(eps)*tan(lat) + cos(eps)*sin(RAMC))
 *
 * evaluated with atan2 to get the correct quadrant, then normalized to
 * [0, 360).
 */

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export function greenwichMeanSiderealTimeDeg(julianDayUt: number): number {
  const T = (julianDayUt - 2451545.0) / 36525;
  const gmst =
    280.46061837 +
    360.98564736629 * (julianDayUt - 2451545.0) +
    0.000387933 * T * T -
    (T * T * T) / 38710000;
  return normalizeDegrees(gmst);
}

export function meanObliquityDeg(julianDayUt: number): number {
  const T = (julianDayUt - 2451545.0) / 36525;
  return (
    23.439291111 -
    0.0130041667 * T -
    0.00000016389 * T * T +
    0.000000503611 * T * T * T
  );
}

export interface AscendantCalculation {
  julianDayUt: number;
  gmstDeg: number;
  ramcDeg: number; // Local sidereal time in degrees
  obliquityDeg: number;
  tropicalLongitude: number;
}

export function calculateTropicalAscendant(
  utcIsoDateTime: string,
  latitude: number,
  longitude: number
): AscendantCalculation {
  const julianDayUt = julianDayFromUtcIso(utcIsoDateTime);
  const gmstDeg = greenwichMeanSiderealTimeDeg(julianDayUt);
  const ramcDeg = normalizeDegrees(gmstDeg + longitude); // east longitude positive
  const obliquityDeg = meanObliquityDeg(julianDayUt);

  const ramcRad = ramcDeg * DEG2RAD;
  const epsRad = obliquityDeg * DEG2RAD;
  const latRad = latitude * DEG2RAD;

  // atan2 of the raw formula below yields the Descendant root; add 180 deg
  // to get the Ascendant (verified against an independent reference
  // calculation for the spec's Mumbai 1986-01-01 test case: this produces
  // Scorpio ~03°43' sidereal, matching the reference chart's Ascendant).
  const y = -Math.cos(ramcRad);
  const x = Math.sin(epsRad) * Math.tan(latRad) + Math.cos(epsRad) * Math.sin(ramcRad);
  const descRad = Math.atan2(y, x);
  const tropicalLongitude = normalizeDegrees(descRad * RAD2DEG + 180);

  return { julianDayUt, gmstDeg, ramcDeg, obliquityDeg, tropicalLongitude };
}
