import { NAKSHATRAS, NAKSHATRA_SPAN_DEG, nakshatraFromSiderealLongitude } from "./nakshatra";

/**
 * Vimshottari Dasha — the 120-year planetary period cycle, derived from ONE
 * input: the Moon's sidereal longitude at birth. Nothing else in this file
 * touches an ephemeris; it is arithmetic on that single number, which is why
 * it lives here as a pure module (no ephemeris, no Node built-ins) and can be
 * imported by client components to expand deeper sub-period levels on
 * demand without another API round-trip.
 *
 * The derivation, in full:
 *   1. The Moon's nakshatra (0-26) selects the ruling planet of the birth
 *      dasha: DASHA_SEQUENCE[nakshatraIndex mod 9] — the nine lords repeat
 *      three times over the 27 nakshatras.
 *   2. The fraction of that nakshatra already traversed is the fraction of
 *      the lord's period already ELAPSED at birth. The remainder is the
 *      "balance of dasha" the native is born into — so the first mahadasha
 *      is a partial one, and every later period follows in sequence.
 *   3. Sub-periods divide proportionally: an antardasha of lord B inside a
 *      mahadasha of lord A lasts (yearsB / 120) x (period of A), starting
 *      from A itself and running through the same nine-lord cycle. The same
 *      rule recurses for pratyantardasha, sookshma and praana — this module
 *      implements it once, in `subPeriods`, and applies it at every level.
 *
 * YEAR LENGTH: a "Vimshottari year" is not a calendar year. This module uses
 * the Julian year of exactly 365.25 days (VIMSHOTTARI_YEAR_DAYS), the
 * convention used by mainstream Vedic software for Vimshottari. It is a
 * single named constant precisely because the choice is a convention, not a
 * fact — switching it to 365.2425 (Gregorian) or 360 (savana) changes every
 * date below in a documented, traceable way, and nothing else needs editing.
 */

export const VIMSHOTTARI_YEAR_DAYS = 365.25;

export const VIMSHOTTARI_TOTAL_YEARS = 120;

/** The nine lords in Vimshottari order, with their period lengths in years. */
export const DASHA_SEQUENCE: Array<{ lord: string; years: number }> = [
  { lord: "Ketu", years: 7 },
  { lord: "Venus", years: 20 },
  { lord: "Sun", years: 6 },
  { lord: "Moon", years: 10 },
  { lord: "Mars", years: 7 },
  { lord: "Rahu", years: 18 },
  { lord: "Jupiter", years: 16 },
  { lord: "Saturn", years: 19 },
  { lord: "Mercury", years: 17 },
];

export const DASHA_LEVEL_NAMES = [
  "Mahadasha",
  "Antardasha",
  "Pratyantardasha",
  "Sookshma Dasha",
  "Praana Dasha",
] as const;

export interface DashaPeriod {
  lord: string;
  level: number; // 1 = Mahadasha, 2 = Antardasha, 3 = Pratyantardasha, …
  levelName: string;
  startUtc: string; // ISO 8601 UTC
  endUtc: string; // ISO 8601 UTC
  durationDays: number;
  /** Present only for levels that were expanded server-side. */
  children?: DashaPeriod[];
}

export interface VimshottariDashaResult {
  system: string;
  moonSiderealLongitude: number;
  moonNakshatra: string;
  moonNakshatraIndex: number; // 0-26
  moonPada: number;
  birthDashaLord: string;
  /** Fraction of the birth nakshatra already traversed, 0-1. */
  elapsedFraction: number;
  balanceAtBirth: { years: number; months: number; days: number; totalDays: number };
  /**
   * The point the FIRST mahadasha would have begun had it run in full —
   * every date in `mahadashas` is measured from here, so the first period
   * starts before birth. Kept visible rather than hidden behind a
   * birth-time-anchored fudge.
   */
  cycleStartUtc: string;
  mahadashas: DashaPeriod[]; // 9 periods, each with its 9 antardashas
  /** The running Maha → Antar → Pratyantar → Sookshma chain at `asOfUtc`. */
  currentChain: DashaPeriod[];
  asOfUtc: string;
  yearLengthDays: number;
  notes: string[];
}

const MS_PER_DAY = 86400000;

function addDays(iso: string, days: number): string {
  return new Date(new Date(iso).getTime() + days * MS_PER_DAY).toISOString();
}

function daysBetween(startIso: string, endIso: string): number {
  return (new Date(endIso).getTime() - new Date(startIso).getTime()) / MS_PER_DAY;
}

function lordIndex(lord: string): number {
  return DASHA_SEQUENCE.findIndex((d) => d.lord === lord);
}

/**
 * The nine sub-periods of `parent`, proportionally divided. Starts with the
 * parent's own lord and proceeds through the Vimshottari cycle. Pure and
 * exported so the UI can expand any level on demand (levels 3-5) without
 * the API shipping a 729-node tree it may never display.
 */
export function subPeriods(parent: DashaPeriod): DashaPeriod[] {
  const start = lordIndex(parent.lord);
  if (start < 0) return [];
  const parentDays = daysBetween(parent.startUtc, parent.endUtc);
  const level = parent.level + 1;
  const levelName = DASHA_LEVEL_NAMES[Math.min(level, DASHA_LEVEL_NAMES.length) - 1];

  const out: DashaPeriod[] = [];
  let cursor = parent.startUtc;
  for (let i = 0; i < 9; i++) {
    const sub = DASHA_SEQUENCE[(start + i) % 9];
    const days = (sub.years / VIMSHOTTARI_TOTAL_YEARS) * parentDays;
    // The last sub-period ends exactly on the parent's end — accumulating
    // `days` nine times would leave a float-rounding sliver otherwise.
    const endUtc = i === 8 ? parent.endUtc : addDays(cursor, days);
    out.push({
      lord: sub.lord,
      level,
      levelName,
      startUtc: cursor,
      endUtc,
      durationDays: daysBetween(cursor, endUtc),
    });
    cursor = endUtc;
  }
  return out;
}

/**
 * Identifies a period by its chain of lords, e.g. "/Venus/Sun". Unlike the
 * start time, this survives a live chart recalculating from a new instant.
 */
export function periodKey(parentKey: string, period: DashaPeriod): string {
  return `${parentKey}/${period.lord}`;
}

/** The period in `periods` containing `atUtc`, or null if outside them all. */
export function periodAt(periods: DashaPeriod[], atUtc: string): DashaPeriod | null {
  const t = new Date(atUtc).getTime();
  return (
    periods.find((p) => new Date(p.startUtc).getTime() <= t && t < new Date(p.endUtc).getTime()) ?? null
  );
}

function ymdFromDays(totalDays: number): { years: number; months: number; days: number; totalDays: number } {
  const years = Math.floor(totalDays / VIMSHOTTARI_YEAR_DAYS);
  const afterYears = totalDays - years * VIMSHOTTARI_YEAR_DAYS;
  const monthDays = VIMSHOTTARI_YEAR_DAYS / 12;
  const months = Math.floor(afterYears / monthDays);
  const days = afterYears - months * monthDays;
  return { years, months, days: Math.round(days * 100) / 100, totalDays };
}

/**
 * Full Vimshottari Dasha for a birth Moon.
 *
 * @param moonSiderealLongitude Moon's sidereal longitude at birth, degrees.
 * @param birthUtcIso           Birth moment, ISO 8601 UTC.
 * @param asOfUtcIso            Moment to resolve `currentChain` at; defaults
 *                              to now.
 */
export function calculateVimshottariDasha(
  moonSiderealLongitude: number,
  birthUtcIso: string,
  asOfUtcIso?: string
): VimshottariDashaResult {
  const nak = nakshatraFromSiderealLongitude(moonSiderealLongitude);
  const birthLordEntry = DASHA_SEQUENCE[nak.nakshatraIndex % 9];
  const elapsedFraction = nak.degreeInNakshatra / NAKSHATRA_SPAN_DEG;

  const firstPeriodDays = birthLordEntry.years * VIMSHOTTARI_YEAR_DAYS;
  const elapsedDays = elapsedFraction * firstPeriodDays;
  const balanceDays = firstPeriodDays - elapsedDays;

  // Wind back to where the first mahadasha would have started, then lay the
  // nine periods out forward from there — the birth moment falls inside the
  // first one, at exactly `elapsedDays` in.
  const cycleStartUtc = addDays(birthUtcIso, -elapsedDays);

  const startIdx = nak.nakshatraIndex % 9;
  const mahadashas: DashaPeriod[] = [];
  let cursor = cycleStartUtc;
  for (let i = 0; i < 9; i++) {
    const entry = DASHA_SEQUENCE[(startIdx + i) % 9];
    const days = entry.years * VIMSHOTTARI_YEAR_DAYS;
    const endUtc = addDays(cursor, days);
    const maha: DashaPeriod = {
      lord: entry.lord,
      level: 1,
      levelName: DASHA_LEVEL_NAMES[0],
      startUtc: cursor,
      endUtc,
      durationDays: days,
    };
    maha.children = subPeriods(maha);
    mahadashas.push(maha);
    cursor = endUtc;
  }

  const asOfUtc = asOfUtcIso ?? new Date().toISOString();
  const currentChain: DashaPeriod[] = [];
  const currentMaha = periodAt(mahadashas, asOfUtc);
  if (currentMaha) {
    currentChain.push(currentMaha);
    const antar = periodAt(currentMaha.children ?? [], asOfUtc);
    if (antar) {
      currentChain.push(antar);
      const pratyantar = periodAt(subPeriods(antar), asOfUtc);
      if (pratyantar) {
        currentChain.push(pratyantar);
        const sookshma = periodAt(subPeriods(pratyantar), asOfUtc);
        if (sookshma) currentChain.push(sookshma);
      }
    }
  }

  return {
    system: `Vimshottari (${VIMSHOTTARI_TOTAL_YEARS}-year cycle), from the Moon's sidereal longitude; year = ${VIMSHOTTARI_YEAR_DAYS} days. See lib/astrology/dasha.ts.`,
    moonSiderealLongitude,
    moonNakshatra: NAKSHATRAS[nak.nakshatraIndex],
    moonNakshatraIndex: nak.nakshatraIndex,
    moonPada: nak.pada,
    birthDashaLord: birthLordEntry.lord,
    elapsedFraction,
    balanceAtBirth: ymdFromDays(balanceDays),
    cycleStartUtc,
    mahadashas,
    currentChain,
    asOfUtc,
    yearLengthDays: VIMSHOTTARI_YEAR_DAYS,
    notes: [
      `Birth nakshatra ${NAKSHATRAS[nak.nakshatraIndex]} (pada ${nak.pada}) → ${birthLordEntry.lord} mahadasha, ${(elapsedFraction * 100).toFixed(4)}% of it already elapsed at birth.`,
      "The first mahadasha's start is BEFORE birth by the elapsed portion — that is the definition of the balance of dasha, not an error.",
      `A Vimshottari year is taken as ${VIMSHOTTARI_YEAR_DAYS} days (Julian year); software using 365.2425 or 360 days will show dates drifting from these by a predictable amount.`,
      "Levels beyond Antardasha are computed on demand from the same proportional rule (see subPeriods) rather than shipped in this response.",
    ],
  };
}
