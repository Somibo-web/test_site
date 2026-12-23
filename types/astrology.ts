/**
 * Core domain types for the Kundli calculation pipeline.
 * Nothing in this file holds data — these are shapes only.
 */

// Re-exported as part of the result shape. These are `import type` on
// purpose: lib/astrology/panchangTimes.ts reads the ephemeris file (Node
// only), and a type-only import is erased at compile time, so a client
// component importing KundliCalculationResult never drags it into the
// browser bundle.
import type { AshtakavargaResult } from "@/lib/astrology/ashtakavarga";
import type { VimshottariDashaResult } from "@/lib/astrology/dasha";
import type { PanchangResult } from "@/lib/astrology/panchangTimes";

export type { AshtakavargaResult, VimshottariDashaResult, PanchangResult };

export type CalculationMode = "geocentric" | "topocentric";

export interface BirthDetails {
  birthDate: string; // "YYYY-MM-DD"
  birthTime: string; // "HH:mm:ss"
  timezone: string; // IANA tz, e.g. "Asia/Kolkata"
  latitude: number;
  longitude: number;
  elevation?: number; // meters, used for topocentric mode
  calculationMode: CalculationMode;
  place?: string;
}

export type ObjectType = "planet" | "node" | "small-body";

export interface PlanetTarget {
  name: string; // display name, e.g. "Sun", "2007 RH283"
  label?: string; // reference label, e.g. "X"
  designation: string; // the identifier sent to the ephemeris provider
  type: ObjectType;
}

/** Every stage of the pipeline kept, per KUNDALI spec: never hide intermediate values. */
export interface PlanetResult {
  name: string;
  label?: string;
  type: ObjectType;
  source: string; // "NASA/JPL DE440 ..." | "JPL Horizons ..." | "DEMO DATA — NOT JPL"

  // Raw ephemeris output
  rawLongitude: number; // ecliptic-of-date / tropical longitude, degrees
  rawLatitude: number | null;
  distanceAu: number | null;

  // Sidereal conversion
  ayanamsa: number; // Lahiri ayanamsa used, degrees
  siderealLongitude: number; // degrees, 0-360

  // Rashi
  rashi: string;
  rashiSanskrit: string;
  degreeInSign: number; // 0-30
  degree: number;
  minute: number;
  second: number;

  // Nakshatra
  nakshatra: string;
  pada: number;
  degreeInNakshatra: number;

  // KP (Krishnamurti Paddhati) — Star/Sub/Sub-Sub lord, derived purely from
  // siderealLongitude (see lib/astrology/kp.ts). Applies to every object.
  kpStarLord: string;
  kpSubLord: string;
  kpSubSubLord: string;

  // House (whole sign) — this app's default house system, see lib/astrology/houses.ts
  house: number | null;

  // House (Placidus-cusp-based). Both derived from the SAME Placidus cusps
  // (lib/astrology/cusps.ts) but assign a planet to a house differently —
  // see lib/astrology/bhava.ts for the documented distinction. Null only if
  // cusps could not be computed at all (e.g. circumpolar latitude with no
  // fallback), never a fabricated value.
  cuspalHouse: number | null;
  bhavaChalitHouse: number | null;

  // Navamsa (D9) — purely geometric from siderealLongitude, see lib/astrology/navamsa.ts
  navamsaRashi: string;
  navamsaRashiSanskrit: string;
  navamsaDegreeInPart: number; // 0-3.333..., position within the navamsa part

  // Motion
  motion: "Direct" | "Retrograde" | "Unknown";
  speedDegPerDay: number | null;

  // Debug
  jplRequestUrl?: string;
  jplRawResponse?: string;
  calculatedAt: string; // UTC ISO timestamp this position corresponds to
  notes?: string[];
}

export interface AscendantResult {
  siderealLongitude: number;
  rashi: string;
  rashiSanskrit: string;
  degree: number;
  minute: number;
  second: number;
  nakshatra: string;
  pada: number;
  kpStarLord: string;
  kpSubLord: string;
  kpSubSubLord: string;
  source: string;

  // Navamsa (D9) position of the Ascendant itself — needed as house 1's
  // sign when building the Navamsa chart (lib/astrology/navamsa.ts).
  navamsaRashi: string;
  navamsaRashiSanskrit: string;
  navamsaDegreeInPart: number;
}

export interface KundliChartHouse {
  house: number; // 1-12, fixed position
  rashi: string;
  rashiSanskrit: string;
  objects: string[]; // object names occupying this house
}

export interface KundliChart {
  ascendant: AscendantResult;
  houses: KundliChartHouse[];
}

/** One Placidus house cusp — see lib/astrology/cusps.ts. */
export interface CuspInfo {
  house: number; // 1-12
  siderealLongitude: number;
  rashi: string;
  rashiSanskrit: string;
  degree: number;
  minute: number;
  second: number;
}

/**
 * Transit (Gochar) result — same PlanetResult shape as the natal
 * calculation, but computed for a transit date/time and house-placed
 * against an already-computed natal Ascendant/cusps (see
 * lib/kundli/transitPipeline.ts). No `ascendant` field of its own — the
 * Ascendant used is the natal one, unchanged, echoed in each chart.
 */
export interface TransitResult {
  utcDateTime: string;
  julianDayUt: number | null;
  ayanamsa: { value: number; method: string };
  planets: PlanetResult[];
  chart: KundliChart;
  cuspalChart: KundliChart;
  bhavaChalitChart: KundliChart;
  navamsaChart: KundliChart;
  jplRequests: Array<{ target: string; url: string; ephemType: string }>;
  warnings: string[];
}

export interface KundliCalculationResult {
  birthDetails: BirthDetails;
  utcDateTime: string;
  julianDayUt: number | null;
  ayanamsa: {
    value: number;
    method: string;
  };
  ascendant: AscendantResult;
  planets: PlanetResult[];
  chart: KundliChart;

  // Placidus cusps and the two cusp-based chart views. `null` only if
  // Placidus itself could not be computed at all for every intermediate
  // cusp (never fabricated) — see lib/astrology/cusps.ts `fallbackCusps`
  // for which individual cusps, if any, fell back to Equal-house.
  cusps: CuspInfo[];
  cuspMethod: string;
  cuspFallbackHouses: number[]; // cusp numbers (1-12) that used an Equal-house fallback
  cuspalChart: KundliChart;
  bhavaChalitChart: KundliChart;

  // Navamsa (D9) — a full whole-sign-style chart keyed on each object's
  // navamsa sign instead of its natal sign. See lib/astrology/navamsa.ts.
  navamsaChart: KundliChart;

  // Ashtakavarga — the full Prastara matrix, the seven Bhinnashtakavargas
  // and Sarvashtakavarga. Null when any of the seven classical planets was
  // not part of this calculation (see lib/astrology/ashtakavarga.ts) —
  // never a partial matrix.
  ashtakavarga: AshtakavargaResult | null;

  // Vimshottari Dasha from the birth Moon — Mahadashas each carrying their
  // Antardashas, plus the chain running at the time of calculation. Null
  // only if the Moon itself could not be computed.
  dasha: VimshottariDashaResult | null;

  // Panchang for the birth moment and place — the five angas with their
  // start/end times, sunrise/sunset/moonrise/moonset, and the sunrise-based
  // day divisions. Null if it could not be computed at all.
  panchang: PanchangResult | null;

  jplRequests: Array<{ target: string; url: string; ephemType: string }>;
  warnings: string[];
}
