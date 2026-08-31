import { NAKSHATRA_SPAN_DEG } from "./nakshatra";

/**
 * Panchang — the five limbs (pancha anga) of the Vedic day, plus the
 * inauspicious/auspicious day divisions that every panchang prints
 * alongside them.
 *
 * This module is the PURE half: names, and the arithmetic that turns two
 * longitudes into a tithi/yoga/karana index. It imports nothing from
 * `sweph`, so it is safe in a client bundle. The half that needs an
 * ephemeris — sunrise/sunset/moonrise/moonset and the exact clock time each
 * anga ends — lives in lib/astrology/panchangTimes.ts.
 *
 * The five limbs, and what each one actually is:
 *   1. VARA    — the weekday, but reckoned sunrise-to-sunrise, so a birth
 *                at 03:00 belongs to the PREVIOUS weekday's vara.
 *   2. TITHI   — a 12° step of the Moon's elongation from the Sun. 30 per
 *                lunar month: 1-15 Shukla (waxing) ending in Purnima,
 *                16-30 Krishna (waning) ending in Amavasya. Because it is a
 *                DIFFERENCE of longitudes, the ayanamsa cancels out exactly
 *                — tithi is identical in tropical and sidereal terms.
 *   3. NAKSHATRA — the Moon's 13°20' sidereal nakshatra (lib/astrology/
 *                nakshatra.ts, the same function the chart uses).
 *   4. YOGA    — a 13°20' step of the SUM of the sidereal Sun and Moon
 *                longitudes. 27 of them.
 *   5. KARANA  — half a tithi (6° of elongation). 60 per lunar month: four
 *                fixed karanas occupy fixed slots and seven movable karanas
 *                repeat eight times through the rest — see KARANA_MOVABLE.
 */

export const TITHI_NAMES = [
  "Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami",
  "Shashthi", "Saptami", "Ashtami", "Navami", "Dashami",
  "Ekadashi", "Dwadashi", "Trayodashi", "Chaturdashi", "Purnima",
] as const;

export const YOGA_NAMES = [
  "Vishkambha", "Priti", "Ayushman", "Saubhagya", "Shobhana", "Atiganda",
  "Sukarma", "Dhriti", "Shula", "Ganda", "Vriddhi", "Dhruva",
  "Vyaghata", "Harshana", "Vajra", "Siddhi", "Vyatipata", "Variyan",
  "Parigha", "Shiva", "Siddha", "Sadhya", "Shubha", "Shukla",
  "Brahma", "Indra", "Vaidhriti",
] as const;

/** The seven repeating (chara) karanas. */
export const KARANA_MOVABLE = [
  "Bava", "Balava", "Kaulava", "Taitila", "Gara", "Vanija", "Vishti",
] as const;

/** The four fixed (sthira) karanas, in the order they occupy their slots. */
export const KARANA_FIXED = ["Kimstughna", "Shakuni", "Chatushpada", "Naga"] as const;

export const VARA_NAMES = [
  { name: "Sunday", sanskrit: "Ravivara", lord: "Sun" },
  { name: "Monday", sanskrit: "Somavara", lord: "Moon" },
  { name: "Tuesday", sanskrit: "Mangalavara", lord: "Mars" },
  { name: "Wednesday", sanskrit: "Budhavara", lord: "Mercury" },
  { name: "Thursday", sanskrit: "Guruvara", lord: "Jupiter" },
  { name: "Friday", sanskrit: "Shukravara", lord: "Venus" },
  { name: "Saturday", sanskrit: "Shanivara", lord: "Saturn" },
] as const;

export const TITHI_SPAN_DEG = 12;
export const KARANA_SPAN_DEG = 6;
export const YOGA_SPAN_DEG = NAKSHATRA_SPAN_DEG; // 13°20', same span, different quantity

function norm360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export interface TithiPosition {
  index: number; // 1-30 across the lunar month
  name: string; // e.g. "Shukla Saptami"
  tithiName: string; // e.g. "Saptami"
  paksha: "Shukla" | "Krishna";
  numberInPaksha: number; // 1-15
  elongation: number; // Moon - Sun, degrees 0-360
  degreeInTithi: number; // 0-12
  percentComplete: number; // 0-100
}

/**
 * Tithi from the two longitudes. Sidereal or tropical may be passed as long
 * as BOTH are the same kind — the ayanamsa cancels in the difference.
 */
export function tithiFromLongitudes(sunLongitude: number, moonLongitude: number): TithiPosition {
  const elongation = norm360(moonLongitude - sunLongitude);
  const zeroBased = Math.min(29, Math.floor(elongation / TITHI_SPAN_DEG));
  const degreeInTithi = elongation - zeroBased * TITHI_SPAN_DEG;
  const paksha = zeroBased < 15 ? "Shukla" : "Krishna";
  const numberInPaksha = (zeroBased % 15) + 1;
  const base = TITHI_NAMES[zeroBased % 15];
  const tithiName = zeroBased === 14 ? "Purnima" : zeroBased === 29 ? "Amavasya" : base;

  return {
    index: zeroBased + 1,
    name: zeroBased === 14 || zeroBased === 29 ? tithiName : `${paksha} ${tithiName}`,
    tithiName,
    paksha,
    numberInPaksha,
    elongation,
    degreeInTithi,
    percentComplete: (degreeInTithi / TITHI_SPAN_DEG) * 100,
  };
}

export interface YogaPosition {
  index: number; // 1-27
  name: string;
  sum: number; // (Sun + Moon) sidereal longitude, degrees 0-360
  degreeInYoga: number;
  percentComplete: number;
}

/** Yoga needs SIDEREAL longitudes — unlike tithi, the ayanamsa does not cancel in a sum. */
export function yogaFromSiderealLongitudes(sunSidereal: number, moonSidereal: number): YogaPosition {
  const sum = norm360(sunSidereal + moonSidereal);
  const zeroBased = Math.min(26, Math.floor(sum / YOGA_SPAN_DEG));
  const degreeInYoga = sum - zeroBased * YOGA_SPAN_DEG;
  return {
    index: zeroBased + 1,
    name: YOGA_NAMES[zeroBased],
    sum,
    degreeInYoga,
    percentComplete: (degreeInYoga / YOGA_SPAN_DEG) * 100,
  };
}

export interface KaranaPosition {
  index: number; // 1-60 across the lunar month
  name: string;
  type: "movable" | "fixed";
  degreeInKarana: number; // 0-6
  percentComplete: number;
}

/**
 * Karana — half a tithi. Slot 0 (first half of Shukla Pratipada) is the
 * fixed Kimstughna; slots 57, 58, 59 are the fixed Shakuni, Chatushpada and
 * Naga; the 56 slots between them are the seven movable karanas repeating
 * eight times.
 */
export function karanaFromLongitudes(sunLongitude: number, moonLongitude: number): KaranaPosition {
  const elongation = norm360(moonLongitude - sunLongitude);
  const slot = Math.min(59, Math.floor(elongation / KARANA_SPAN_DEG));
  const degreeInKarana = elongation - slot * KARANA_SPAN_DEG;

  let name: string;
  let type: "movable" | "fixed";
  if (slot === 0) {
    name = KARANA_FIXED[0]; // Kimstughna
    type = "fixed";
  } else if (slot >= 57) {
    name = KARANA_FIXED[slot - 56]; // Shakuni, Chatushpada, Naga
    type = "fixed";
  } else {
    name = KARANA_MOVABLE[(slot - 1) % 7];
    type = "movable";
  }

  return {
    index: slot + 1,
    name,
    type,
    degreeInKarana,
    percentComplete: (degreeInKarana / KARANA_SPAN_DEG) * 100,
  };
}

/**
 * The eighth-of-the-day slot (1-8, counted from sunrise) that each of the
 * three inauspicious periods occupies, indexed by weekday 0 = Sunday.
 * These are the standard tables; the periods themselves are just those
 * slots of the sunrise-to-sunset span.
 */
export const RAHU_KAAL_SLOT = [8, 2, 7, 5, 6, 4, 3];
export const YAMAGANDA_SLOT = [5, 4, 3, 2, 1, 7, 6];
export const GULIKA_SLOT = [7, 6, 5, 4, 3, 2, 1];

export interface DayWindow {
  name: string;
  startUtc: string;
  endUtc: string;
  note: string;
}

function windowFromFraction(
  name: string,
  sunriseMs: number,
  dayLengthMs: number,
  fromFraction: number,
  toFraction: number,
  note: string
): DayWindow {
  return {
    name,
    startUtc: new Date(sunriseMs + dayLengthMs * fromFraction).toISOString(),
    endUtc: new Date(sunriseMs + dayLengthMs * toFraction).toISOString(),
    note,
  };
}

/**
 * Rahu Kaal, Yamaganda, Gulika Kaal (eighths of the daytime, by weekday)
 * and Abhijit Muhurta (the 8th of 15 equal muhurtas, i.e. the span centred
 * on local noon). `weekday` is 0 = Sunday, matching VARA_NAMES.
 */
export function inauspiciousWindows(sunriseUtc: string, sunsetUtc: string, weekday: number): DayWindow[] {
  const sunriseMs = new Date(sunriseUtc).getTime();
  const dayLengthMs = new Date(sunsetUtc).getTime() - sunriseMs;
  const eighth = (slot: number) => [(slot - 1) / 8, slot / 8] as const;

  const [rahuFrom, rahuTo] = eighth(RAHU_KAAL_SLOT[weekday]);
  const [yamaFrom, yamaTo] = eighth(YAMAGANDA_SLOT[weekday]);
  const [gulikaFrom, gulikaTo] = eighth(GULIKA_SLOT[weekday]);

  return [
    windowFromFraction("Rahu Kaal", sunriseMs, dayLengthMs, rahuFrom, rahuTo,
      `Eighth ${RAHU_KAAL_SLOT[weekday]} of 8 of the daytime, for ${VARA_NAMES[weekday].name}.`),
    windowFromFraction("Yamaganda", sunriseMs, dayLengthMs, yamaFrom, yamaTo,
      `Eighth ${YAMAGANDA_SLOT[weekday]} of 8 of the daytime, for ${VARA_NAMES[weekday].name}.`),
    windowFromFraction("Gulika Kaal", sunriseMs, dayLengthMs, gulikaFrom, gulikaTo,
      `Eighth ${GULIKA_SLOT[weekday]} of 8 of the daytime, for ${VARA_NAMES[weekday].name}.`),
    windowFromFraction("Abhijit Muhurta", sunriseMs, dayLengthMs, 7 / 15, 8 / 15,
      "The 8th of 15 equal muhurtas of the daytime — the one centred on local apparent noon. Auspicious, unlike the three above."),
  ];
}

/** Ritu (season) and Ayana from the Sun's sidereal sign index (0 = Aries). */
export const RITU_BY_SOLAR_SIGN = [
  "Vasanta (Spring)", "Vasanta (Spring)", "Grishma (Summer)", "Grishma (Summer)",
  "Varsha (Monsoon)", "Varsha (Monsoon)", "Sharad (Autumn)", "Sharad (Autumn)",
  "Hemanta (Pre-winter)", "Hemanta (Pre-winter)", "Shishira (Winter)", "Shishira (Winter)",
];

/**
 * Ayana from the SIDEREAL Sun: Makara (Capricorn) through Mithuna (Gemini)
 * is Uttarayana, Karka (Cancer) through Dhanu (Sagittarius) is Dakshinayana.
 * This is the sidereal (drik/nirayana) reckoning — the one consistent with
 * every other longitude in this app. A tropical reckoning puts the same
 * boundary at the solstices instead, roughly 24 days earlier.
 */
export function ayanaFromSolarSignIndex(signIndex: number): string {
  return signIndex >= 9 || signIndex <= 2 ? "Uttarayana" : "Dakshinayana";
}
