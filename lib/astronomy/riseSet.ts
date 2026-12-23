// Rise and set times of the Sun and Moon from JPL DE440s: the instant the upper
// limb, seen from the observer's place, meets the horizon after atmospheric
// refraction: 36.74′ at sea level, in proportion to the standard atmosphere's
// pressure higher up.
//
// The 36.74′ and the search window below were measured from the output of the
// app's earlier rise and set times. They are not taken from any Swiss Ephemeris
// code.

import { apparentPlace } from "./apparent";
import { gast, meanObliquity, nutation } from "./frames";
import { jdTtFromUt } from "./time";
import type { ObserverLocation } from "@/lib/ephemeris/provider";

export type RiseSetBody = "Sun" | "Moon";

const DEG = Math.PI / 180;
const AU_KM = 149597870.7;
const RADIUS_KM: Record<RiseSetBody, number> = { Sun: 696000, Moon: 1737.4 };
/** Depth of the horizon at sea level, measured from the old app's output. */
const HORIZON_REFRACTION = (36.74 / 60) * DEG;

const SECOND = 1 / 86400;
/** Scan interval, days. */
const STEP = 1 / 24;
/**
 * How far ahead to look for the next event, days, measured from the old app's
 * output: it reports no event later than this. Enough for the Moon, whose events
 * are about 25 h apart at middle latitudes.
 */
const SEARCH_DAYS = 1.085;

/** Air pressure at a height, as a fraction of sea level (ICAO standard atmosphere). */
const pressureRatio = (metres: number) => Math.max(0, 1 - 2.25577e-5 * metres) ** 5.25588;

/** Height of the upper limb above the refracted horizon, radians. */
function limbHeight(body: RiseSetBody, jdUt: number, geo: ObserverLocation): number {
  const jdTt = jdTtFromUt(jdUt);
  const position = apparentPlace(body, jdUt, geo, jdTt);
  const obliquity = meanObliquity(jdTt) + nutation(jdTt).deps;
  const longitude = position.longitude * DEG;
  const latitude = position.latitude * DEG;

  const sinDeclination =
    Math.sin(latitude) * Math.cos(obliquity) +
    Math.cos(latitude) * Math.sin(obliquity) * Math.sin(longitude);
  const rightAscension = Math.atan2(
    Math.sin(longitude) * Math.cos(obliquity) - Math.tan(latitude) * Math.sin(obliquity),
    Math.cos(longitude),
  );
  const hourAngle = gast(jdUt, jdTt) + geo.longitude * DEG - rightAscension;
  const site = geo.latitude * DEG;
  const altitude = Math.asin(
    Math.sin(site) * sinDeclination +
      Math.cos(site) * Math.sqrt(1 - sinDeclination ** 2) * Math.cos(hourAngle),
  );
  const semiDiameter = Math.asin(RADIUS_KM[body] / (position.distanceAu * AU_KM));
  return altitude + semiDiameter + HORIZON_REFRACTION * pressureRatio(geo.elevation ?? 0);
}

/** The instant in (low, high] where `rising` turns from negative to not, to 1 s. */
function bisect(rising: (jd: number) => number, low: number, high: number): number {
  while (high - low > SECOND) {
    const middle = (low + high) / 2;
    if (rising(middle) < 0) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

/** Where `f` is greatest in [low, high], by golden-section search to 1 s. */
function peak(f: (jd: number) => number, low: number, high: number): number {
  const ratio = (Math.sqrt(5) - 1) / 2;
  while (high - low > SECOND) {
    const a = high - ratio * (high - low);
    const b = low + ratio * (high - low);
    if (f(a) < f(b)) low = a;
    else high = b;
  }
  return (low + high) / 2;
}

/**
 * The next rise or set after `fromJdUt`, as a Julian Date (UT), or null when
 * there is none within SEARCH_DAYS (polar day or night).
 */
export function riseOrSet(
  fromJdUt: number,
  body: RiseSetBody,
  geo: ObserverLocation,
  which: "rise" | "set",
): number | null {
  // Flipped for a set, so both events are a change from negative to positive.
  const sign = which === "rise" ? 1 : -1;
  const rising = (jd: number) => sign * limbHeight(body, jd, geo);

  let previous = { jd: fromJdUt - STEP, value: rising(fromJdUt - STEP) };
  let current = { jd: fromJdUt, value: rising(fromJdUt) };
  const end = fromJdUt + SEARCH_DAYS;
  for (let i = 1; current.jd < end; i++) {
    const jd = Math.min(fromJdUt + i * STEP, end);
    const next = { jd, value: rising(jd) };
    if (current.value < 0 && next.value >= 0) return bisect(rising, current.jd, next.jd);

    // A body that only grazes the horizon can cross it twice between samples,
    // which shows as a turning point that does not change sign.
    const turnsBelow =
      current.value < 0 && current.value > previous.value && current.value >= next.value;
    const turnsAbove =
      current.value >= 0 && current.value < previous.value && current.value <= next.value;
    if (turnsBelow || turnsAbove) {
      const turn = peak(turnsBelow ? rising : (t) => -rising(t), previous.jd, next.jd);
      const crosses = turnsBelow ? rising(turn) >= 0 : rising(turn) < 0;
      if (crosses) {
        const found = turnsBelow
          ? bisect(rising, previous.jd, turn)
          : bisect(rising, turn, next.jd);
        if (found > fromJdUt) return found;
      }
    }
    previous = current;
    current = next;
  }
  return null;
}
