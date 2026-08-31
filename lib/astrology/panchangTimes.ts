import sweph from "sweph";
import { formatInTimeZone } from "date-fns-tz";
import { DISPLAY_DATE_PATTERN } from "@/lib/format/date";
import { julianDayFromUtcIso, ayanamsaForMethod, normalizeDegrees, type AyanamsaMethod } from "./sidereal";
import { localToUtcIso } from "./coordinates";
import { rashiFromSiderealLongitude } from "./rashi";
import { nakshatraFromSiderealLongitude, NAKSHATRA_SPAN_DEG } from "./nakshatra";
import {
  tithiFromLongitudes,
  yogaFromSiderealLongitudes,
  karanaFromLongitudes,
  inauspiciousWindows,
  ayanaFromSolarSignIndex,
  RITU_BY_SOLAR_SIGN,
  VARA_NAMES,
  TITHI_SPAN_DEG,
  KARANA_SPAN_DEG,
  YOGA_SPAN_DEG,
  type DayWindow,
  type TithiPosition,
  type YogaPosition,
  type KaranaPosition,
} from "./panchang";

/**
 * Panchang — the ephemeris half: sunrise/sunset/moonrise/moonset, and the
 * exact clock time at which each anga (tithi, nakshatra, yoga, karana)
 * began and ends.
 *
 * SOURCE OF THE LONGITUDES. Everything here is computed from Swiss
 * Ephemeris in SEFLG_MOSEPH mode (the same zero-config Moshier setup as
 * lib/ephemeris/swissEphemerisProvider.ts) — NOT from whichever provider
 * the user picked for the chart. That is a deliberate, visible choice
 * rather than an oversight: an anga end time is found by root-finding, i.e.
 * by evaluating the Sun and Moon at dozens of trial instants, and doing
 * that against JPL Horizons would mean dozens of rate-limited HTTP requests
 * per chart. The trade-off is made honest instead of hidden: the Sun and
 * Moon longitudes this module actually used are returned in
 * `sourceLongitudes`, and runKundliPipeline cross-checks them against the
 * chart's own Sun and Moon, raising a warning if they disagree by more than
 * a hundredth of a degree.
 *
 * SUNRISE CONVENTION. `SE_CALC_RISE` with default flags — apparent rise of
 * the upper limb including atmospheric refraction, which is what
 * modern drik panchangs print. Swiss Ephemeris also offers
 * SE_BIT_HINDU_RISING (disc centre, no refraction, no geocentric latitude
 * correction) used by some traditional almanacs; that would shift these
 * times by roughly two to three minutes. The convention actually used is
 * reported in `method`.
 */

const MOSEPH = sweph.constants.SEFLG_MOSEPH;

function tropicalLongitude(julianDayUt: number, body: number): number {
  const result = sweph.calc_ut(julianDayUt, body, MOSEPH | sweph.constants.SEFLG_SPEED);
  if (result.flag < 0) {
    throw new Error(`Swiss Ephemeris could not compute a position for Panchang: ${result.error || "unknown error"}`);
  }
  return normalizeDegrees(result.data[0]);
}

function riseOrSet(
  fromJulianDayUt: number,
  body: number,
  geo: [number, number, number],
  which: "rise" | "set"
): string | null {
  const rsmi = which === "rise" ? sweph.constants.SE_CALC_RISE : sweph.constants.SE_CALC_SET;
  const result = sweph.rise_trans(fromJulianDayUt, body, null, MOSEPH, rsmi, geo, 0, 0);
  if (result.flag < 0 || !Number.isFinite(result.data)) return null;
  return isoFromJulianDay(result.data);
}

export function isoFromJulianDay(julianDayUt: number): string {
  return new Date((julianDayUt - 2440587.5) * 86400000).toISOString();
}

/**
 * Instant at which a monotonically increasing angle crosses `boundaryDeg`.
 *
 * Every anga is a step of an angle that only ever increases: the Moon's
 * elongation from the Sun (tithi, karana) gains 10.9-14.6°/day, the Moon's
 * longitude (nakshatra) 11.8-15.4°/day, and their sum (yoga) likewise. That
 * monotonicity is what makes a simple scan-then-bisect correct here; it
 * would not be for a body that can turn retrograde.
 *
 * `direction` = +1 finds the NEXT crossing (the anga's end), -1 the previous
 * one (its start). Returns null if no crossing is found within `maxDays`,
 * which should never happen for a real anga but is not faked if it does.
 */
export function crossingTime(
  angleAt: (julianDayUt: number) => number,
  boundaryDeg: number,
  fromJulianDayUt: number,
  direction: 1 | -1,
  maxDays = 3
): number | null {
  const signed = (jd: number) => {
    let d = (angleAt(jd) - boundaryDeg) % 360;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    return d;
  };

  const step = 0.02; // ~29 minutes — far finer than the fastest anga (~19 h)
  let prevJd = fromJulianDayUt;
  let prevVal = signed(prevJd);

  for (let n = 1; n * step <= maxDays; n++) {
    const jd = fromJulianDayUt + direction * n * step;
    const val = signed(jd);
    const crossed = direction === 1 ? prevVal < 0 && val >= 0 : prevVal >= 0 && val < 0;
    if (crossed) {
      let lo = Math.min(prevJd, jd); // signed(lo) < 0
      let hi = Math.max(prevJd, jd); // signed(hi) >= 0
      for (let i = 0; i < 60; i++) {
        const mid = (lo + hi) / 2;
        if (signed(mid) < 0) lo = mid;
        else hi = mid;
      }
      return (lo + hi) / 2;
    }
    prevJd = jd;
    prevVal = val;
  }
  return null;
}

export interface AngaSpan<T> {
  value: T;
  startUtc: string | null;
  endUtc: string | null;
  startLocal: string | null;
  endLocal: string | null;
}

export interface PanchangResult {
  /** Local civil date this panchang is for, "YYYY-MM-DD" in `timezone`. */
  localDate: string;
  timezone: string;
  /** True when the moment falls before that day's sunrise, so the vara is the previous day's. */
  beforeSunrise: boolean;

  vara: { name: string; sanskrit: string; lord: string; weekday: number };
  tithi: AngaSpan<TithiPosition>;
  nakshatra: AngaSpan<{ name: string; index: number; pada: number; degreeInNakshatra: number }>;
  yoga: AngaSpan<YogaPosition>;
  karana: AngaSpan<KaranaPosition>;

  sunriseUtc: string | null;
  sunsetUtc: string | null;
  moonriseUtc: string | null;
  moonsetUtc: string | null;
  sunriseLocal: string | null;
  sunsetLocal: string | null;
  moonriseLocal: string | null;
  moonsetLocal: string | null;
  dayLengthHours: number | null;

  windows: Array<DayWindow & { startLocal: string; endLocal: string }>;

  moonRashi: string;
  moonRashiSanskrit: string;
  sunRashi: string;
  sunRashiSanskrit: string;
  /** Saura masa — the solar month, named by the sidereal sign the Sun occupies. */
  solarMonth: string;
  ritu: string;
  ayana: string;
  paksha: "Shukla" | "Krishna";

  sourceLongitudes: {
    sunTropical: number;
    moonTropical: number;
    sunSidereal: number;
    moonSidereal: number;
    ayanamsa: number;
    source: string;
  };
  method: string;
  notes: string[];
  warnings: string[];
}

export interface CalculatePanchangOptions {
  utcDateTime: string; // the moment the panchang is cast for (birth moment)
  timezone: string; // IANA
  latitude: number;
  longitude: number;
  elevation?: number;
  ayanamsaMethod?: AyanamsaMethod;
}

export function calculatePanchang(opts: CalculatePanchangOptions): PanchangResult {
  const { utcDateTime, timezone, latitude, longitude } = opts;
  const ayanamsaMethod: AyanamsaMethod = opts.ayanamsaMethod ?? "lahiri";
  const geo: [number, number, number] = [longitude, latitude, opts.elevation ?? 0];
  const warnings: string[] = [];

  const jd = julianDayFromUtcIso(utcDateTime);
  // Displayed timestamps are day-first (see lib/format/date.ts); `localDate`
  // below stays ISO because it is data, not display — it feeds the
  // local-midnight rise/set search and the API contract.
  const fmt = (iso: string | null, pattern = "HH:mm:ss") =>
    iso ? formatInTimeZone(new Date(iso), timezone, pattern) : null;
  const DATE_TIME = `${DISPLAY_DATE_PATTERN} HH:mm:ss`;

  // --- The five limbs, at the exact moment ---
  const ayanamsaAt = (atJd: number) => ayanamsaForMethod(ayanamsaMethod, atJd).value;
  const sunTropical = tropicalLongitude(jd, sweph.constants.SE_SUN);
  const moonTropical = tropicalLongitude(jd, sweph.constants.SE_MOON);
  const ayanamsa = ayanamsaAt(jd);
  const sunSidereal = normalizeDegrees(sunTropical - ayanamsa);
  const moonSidereal = normalizeDegrees(moonTropical - ayanamsa);

  const tithi = tithiFromLongitudes(sunSidereal, moonSidereal);
  const yoga = yogaFromSiderealLongitudes(sunSidereal, moonSidereal);
  const karana = karanaFromLongitudes(sunSidereal, moonSidereal);
  const nak = nakshatraFromSiderealLongitude(moonSidereal);

  // --- Anga boundaries, by root-finding on the same three angles ---
  const elongationAt = (atJd: number) =>
    normalizeDegrees(
      tropicalLongitude(atJd, sweph.constants.SE_MOON) - tropicalLongitude(atJd, sweph.constants.SE_SUN)
    );
  const moonSiderealAt = (atJd: number) =>
    normalizeDegrees(tropicalLongitude(atJd, sweph.constants.SE_MOON) - ayanamsaAt(atJd));
  const yogaSumAt = (atJd: number) => {
    const a = ayanamsaAt(atJd);
    return normalizeDegrees(
      tropicalLongitude(atJd, sweph.constants.SE_MOON) -
        a +
        (tropicalLongitude(atJd, sweph.constants.SE_SUN) - a)
    );
  };

  const span = <T,>(
    value: T,
    angleAt: (atJd: number) => number,
    startBoundary: number,
    endBoundary: number,
    label: string
  ): AngaSpan<T> => {
    const startJd = crossingTime(angleAt, startBoundary, jd, -1);
    const endJd = crossingTime(angleAt, endBoundary, jd, 1);
    if (startJd == null) warnings.push(`Panchang: could not resolve the start time of the current ${label}.`);
    if (endJd == null) warnings.push(`Panchang: could not resolve the end time of the current ${label}.`);
    const startUtc = startJd == null ? null : isoFromJulianDay(startJd);
    const endUtc = endJd == null ? null : isoFromJulianDay(endJd);
    return {
      value,
      startUtc,
      endUtc,
      startLocal: fmt(startUtc, DATE_TIME),
      endLocal: fmt(endUtc, DATE_TIME),
    };
  };

  const tithiStartDeg = (tithi.index - 1) * TITHI_SPAN_DEG;
  const karanaStartDeg = (karana.index - 1) * KARANA_SPAN_DEG;
  const nakStartDeg = nak.nakshatraIndex * NAKSHATRA_SPAN_DEG;
  const yogaStartDeg = (yoga.index - 1) * YOGA_SPAN_DEG;

  const tithiSpan = span(tithi, elongationAt, tithiStartDeg, tithiStartDeg + TITHI_SPAN_DEG, "tithi");
  const karanaSpan = span(karana, elongationAt, karanaStartDeg, karanaStartDeg + KARANA_SPAN_DEG, "karana");
  const nakshatraSpan = span(
    {
      name: nak.nakshatra,
      index: nak.nakshatraIndex + 1,
      pada: nak.pada,
      degreeInNakshatra: nak.degreeInNakshatra,
    },
    moonSiderealAt,
    nakStartDeg,
    nakStartDeg + NAKSHATRA_SPAN_DEG,
    "nakshatra"
  );
  const yogaSpan = span(yoga, yogaSumAt, yogaStartDeg, yogaStartDeg + YOGA_SPAN_DEG, "yoga");

  // --- Sunrise / sunset for the local civil day, and the vara ---
  const localDate = formatInTimeZone(new Date(utcDateTime), timezone, "yyyy-MM-dd");
  const localMidnightJd = julianDayFromUtcIso(localToUtcIso(localDate, "00:00:00", timezone));

  const sunriseUtc = riseOrSet(localMidnightJd, sweph.constants.SE_SUN, geo, "rise");
  const sunsetUtc = sunriseUtc
    ? riseOrSet(julianDayFromUtcIso(sunriseUtc), sweph.constants.SE_SUN, geo, "set")
    : riseOrSet(localMidnightJd, sweph.constants.SE_SUN, geo, "set");
  const moonriseUtc = riseOrSet(localMidnightJd, sweph.constants.SE_MOON, geo, "rise");
  const moonsetUtc = riseOrSet(localMidnightJd, sweph.constants.SE_MOON, geo, "set");

  if (!sunriseUtc || !sunsetUtc) {
    warnings.push(
      "Panchang: the Sun does not rise and set on this date at this latitude (polar day/night) — the sunrise-based day divisions cannot be computed."
    );
  }

  // ISO weekday 1=Mon..7=Sun -> 0=Sun..6=Sat, matching VARA_NAMES.
  const isoWeekday = Number(formatInTimeZone(new Date(utcDateTime), timezone, "i"));
  const civilWeekday = isoWeekday % 7;
  const beforeSunrise = sunriseUtc != null && new Date(utcDateTime).getTime() < new Date(sunriseUtc).getTime();
  const varaWeekday = beforeSunrise ? (civilWeekday + 6) % 7 : civilWeekday;

  const windows =
    sunriseUtc && sunsetUtc
      ? inauspiciousWindows(sunriseUtc, sunsetUtc, civilWeekday).map((w) => ({
          ...w,
          startLocal: fmt(w.startUtc)!,
          endLocal: fmt(w.endUtc)!,
        }))
      : [];

  const moonRashi = rashiFromSiderealLongitude(moonSidereal);
  const sunRashi = rashiFromSiderealLongitude(sunSidereal);

  const dayLengthHours =
    sunriseUtc && sunsetUtc
      ? (new Date(sunsetUtc).getTime() - new Date(sunriseUtc).getTime()) / 3600000
      : null;

  return {
    localDate,
    timezone,
    beforeSunrise,
    vara: {
      name: VARA_NAMES[varaWeekday].name,
      sanskrit: VARA_NAMES[varaWeekday].sanskrit,
      lord: VARA_NAMES[varaWeekday].lord,
      weekday: varaWeekday,
    },
    tithi: tithiSpan,
    nakshatra: nakshatraSpan,
    yoga: yogaSpan,
    karana: karanaSpan,
    sunriseUtc,
    sunsetUtc,
    moonriseUtc,
    moonsetUtc,
    sunriseLocal: fmt(sunriseUtc),
    sunsetLocal: fmt(sunsetUtc),
    moonriseLocal: fmt(moonriseUtc, DATE_TIME),
    moonsetLocal: fmt(moonsetUtc, DATE_TIME),
    dayLengthHours,
    windows,
    moonRashi: moonRashi.rashi.name,
    moonRashiSanskrit: moonRashi.rashi.sanskrit,
    sunRashi: sunRashi.rashi.name,
    sunRashiSanskrit: sunRashi.rashi.sanskrit,
    solarMonth: `${sunRashi.rashi.sanskrit} (Sun in ${sunRashi.rashi.name})`,
    ritu: RITU_BY_SOLAR_SIGN[sunRashi.rashiIndex],
    ayana: ayanaFromSolarSignIndex(sunRashi.rashiIndex),
    paksha: tithi.paksha,
    sourceLongitudes: {
      sunTropical,
      moonTropical,
      sunSidereal,
      moonSidereal,
      ayanamsa,
      source: "Swiss Ephemeris (Moshier, SEFLG_MOSEPH) — see the module header for why the chart's provider is not used here.",
    },
    method:
      "Five angas from the sidereal Sun/Moon; anga start and end times by bisection on the (monotonic) elongation, Moon longitude and Sun+Moon sum. Sunrise/sunset/moonrise/moonset from Swiss Ephemeris rise_trans, SE_CALC_RISE default flags (apparent, upper limb, with refraction). See lib/astrology/panchangTimes.ts.",
    notes: [
      "Tithi and karana are longitude DIFFERENCES, so the ayanamsa cancels — they are the same in tropical and sidereal terms. Nakshatra and yoga are sidereal.",
      beforeSunrise
        ? "This moment falls BEFORE the day's sunrise, so the vara shown is the previous weekday's — the Vedic day runs sunrise to sunrise."
        : "The vara is the weekday of the local civil date, the Vedic day having begun at the sunrise shown.",
      "Rahu Kaal / Yamaganda / Gulika are eighths of the sunrise-to-sunset span for the CIVIL weekday; Abhijit is the 8th of 15 muhurtas.",
    ],
    warnings,
  };
}
