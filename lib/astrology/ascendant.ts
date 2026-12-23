import { julianDayFromUtcIso, normalizeDegrees } from "./sidereal";
import { gast, meanObliquity, nutation } from "@/lib/astronomy/frames";
import { jdTtFromUt } from "@/lib/astronomy/time";

/**
 * Ascendant (Lagna) via standard spherical-astronomy formulas (Meeus,
 * "Astronomical Algorithms"). This is a real, live computation from the
 * Julian Day and observer latitude/longitude — never a hardcoded value.
 *
 * Steps: Julian Day -> Greenwich sidereal time -> Local Sidereal Time (= RAMC,
 * the Right Ascension of the Midheaven) -> obliquity of the ecliptic for the
 * date -> Ascendant longitude via the standard formula (see SiderealFrame for
 * which sidereal time and obliquity):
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

/** WGS84 first eccentricity squared. */
const EARTH_E2 = 0.00669437999014;

/**
 * The latitude of a place as seen from the Earth's centre. BizPandit's KP
 * convention gives this, not the map (geodetic) latitude, to the Ascendant and
 * cusp formulas.
 */
export function geocentricLatitudeDeg(geodeticLatitudeDeg: number): number {
  return Math.atan((1 - EARTH_E2) * Math.tan(geodeticLatitudeDeg * DEG2RAD)) * RAD2DEG;
}

/**
 * "apparent" (the default) is apparent sidereal time with the true obliquity, so
 * longitudes count from the true equinox of date, as the planets and the
 * ayanamsa do. "mean" leaves nutation out: the old Swiss-based app did, and it
 * is kept to compare with that baseline.
 */
export type SiderealFrame = "apparent" | "mean";

/** Greenwich sidereal time and obliquity of the ecliptic, degrees. */
export function siderealTimeAndObliquity(julianDayUt: number, frame: SiderealFrame) {
  if (frame === "mean") {
    return {
      siderealTimeDeg: greenwichMeanSiderealTimeDeg(julianDayUt),
      obliquityDeg: meanObliquityDeg(julianDayUt),
    };
  }
  const jdTt = jdTtFromUt(julianDayUt);
  return {
    siderealTimeDeg: gast(julianDayUt, jdTt) * RAD2DEG,
    obliquityDeg: (meanObliquity(jdTt) + nutation(jdTt).deps) * RAD2DEG,
  };
}

export interface AscendantCalculation {
  julianDayUt: number;
  siderealTimeDeg: number; // At Greenwich
  ramcDeg: number; // Local sidereal time in degrees
  obliquityDeg: number;
  tropicalLongitude: number;
}

export function calculateTropicalAscendant(
  utcIsoDateTime: string,
  latitude: number,
  longitude: number,
  frame: SiderealFrame = "apparent"
): AscendantCalculation {
  const julianDayUt = julianDayFromUtcIso(utcIsoDateTime);
  const { siderealTimeDeg, obliquityDeg } = siderealTimeAndObliquity(julianDayUt, frame);
  const ramcDeg = normalizeDegrees(siderealTimeDeg + longitude); // east longitude positive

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

  return { julianDayUt, siderealTimeDeg, ramcDeg, obliquityDeg, tropicalLongitude };
}
