import { RASHIS } from "./rashi";

/**
 * Ashtakavarga — Bhinnashtakavarga (BAV), the Prastara ("spread out")
 * matrix, and Sarvashtakavarga (SAV).
 *
 * The system asks, for each of the seven classical planets (Sun … Saturn),
 * a single question twelve times: counting from each of EIGHT contributors
 * (the same seven planets plus the Lagna), which houses-from-that-contributor
 * does this planet find benefic? Each such house receives a bindu (dot / 1
 * point) in the sign that falls there. Nothing here is astronomical — it is
 * pure sign arithmetic on top of the already-computed sidereal longitudes:
 *
 *   contributorSignIndex = floor(siderealLongitude / 30)
 *   a benefic house h (1-12) marks sign (contributorSignIndex + h - 1) mod 12
 *
 * Three outputs, all from that one operation:
 *   - PRASTARA: the raw 8 x 12 matrix per planet — every bindu kept, which
 *     contributor gave it and to which sign, never collapsed to a total only.
 *   - BHINNASHTAKAVARGA: the column sums of one planet's prastara (0-8 per
 *     sign).
 *   - SARVASHTAKAVARGA: the sum of all seven Bhinnashtakavargas per sign,
 *     totalling 337 bindus for every chart ever cast — see SARVA_TOTAL.
 *
 * The benefic-house tables below are Parashara's (BPHS ch. 66), the tables
 * every Vedic program uses. They are data, not a derivation: each row is
 * transcribed as house numbers 1-12 counted FROM the contributor. The
 * per-planet totals are asserted in __tests__/ashtakavarga.test.ts against
 * the classical figures (48/49/39/54/56/52/39, summing to 337), which is a
 * genuine checksum on the transcription — a single mistyped house number
 * moves a total off its classical value.
 *
 * Rahu and Ketu take no part: classical Ashtakavarga is defined over the
 * seven planets plus the Lagna only, so the shadow planets are neither
 * contributors nor subjects here (some modern schools add a Rahu BAV; this
 * app does not invent one).
 */

export const AV_PLANETS = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"] as const;
export type AvPlanet = (typeof AV_PLANETS)[number];

/** The eight contributors: the seven planets, plus the Lagna (Ascendant). */
export const AV_CONTRIBUTORS = [...AV_PLANETS, "Lagna"] as const;
export type AvContributor = (typeof AV_CONTRIBUTORS)[number];

/**
 * BENEFIC_HOUSES[subject][contributor] = houses (1-12), counted from the
 * contributor's sign, in which `subject` gives a bindu. Parashara, BPHS 66.
 */
export const BENEFIC_HOUSES: Record<AvPlanet, Record<AvContributor, number[]>> = {
  Sun: {
    Sun: [1, 2, 4, 7, 8, 9, 10, 11],
    Moon: [3, 6, 10, 11],
    Mars: [1, 2, 4, 7, 8, 9, 10, 11],
    Mercury: [3, 5, 6, 9, 10, 11, 12],
    Jupiter: [5, 6, 9, 11],
    Venus: [6, 7, 12],
    Saturn: [1, 2, 4, 7, 8, 9, 10, 11],
    Lagna: [3, 4, 6, 10, 11, 12],
  },
  Moon: {
    Sun: [3, 6, 7, 8, 10, 11],
    Moon: [1, 3, 6, 7, 10, 11],
    Mars: [2, 3, 5, 6, 9, 10, 11],
    Mercury: [1, 3, 4, 5, 7, 8, 10, 11],
    Jupiter: [1, 4, 7, 8, 10, 11, 12],
    Venus: [3, 4, 5, 7, 9, 10, 11],
    Saturn: [3, 5, 6, 11],
    Lagna: [3, 6, 10, 11],
  },
  Mars: {
    Sun: [3, 5, 6, 10, 11],
    Moon: [3, 6, 11],
    Mars: [1, 2, 4, 7, 8, 10, 11],
    Mercury: [3, 5, 6, 11],
    Jupiter: [6, 10, 11, 12],
    Venus: [6, 8, 11, 12],
    Saturn: [1, 4, 7, 8, 9, 10, 11],
    Lagna: [1, 3, 6, 10, 11],
  },
  Mercury: {
    Sun: [5, 6, 9, 11, 12],
    Moon: [2, 4, 6, 8, 10, 11],
    Mars: [1, 2, 4, 7, 8, 9, 10, 11],
    Mercury: [1, 3, 5, 6, 9, 10, 11, 12],
    Jupiter: [6, 8, 11, 12],
    Venus: [1, 2, 3, 4, 5, 8, 9, 11],
    Saturn: [1, 2, 4, 7, 8, 9, 10, 11],
    Lagna: [1, 2, 4, 6, 8, 10, 11],
  },
  Jupiter: {
    Sun: [1, 2, 3, 4, 7, 8, 9, 10, 11],
    Moon: [2, 5, 7, 9, 11],
    Mars: [1, 2, 4, 7, 8, 10, 11],
    Mercury: [1, 2, 4, 5, 6, 9, 10, 11],
    Jupiter: [1, 2, 3, 4, 7, 8, 10, 11],
    Venus: [2, 5, 6, 9, 10, 11],
    Saturn: [3, 5, 6, 12],
    Lagna: [1, 2, 4, 5, 6, 7, 9, 10, 11],
  },
  Venus: {
    Sun: [8, 11, 12],
    Moon: [1, 2, 3, 4, 5, 8, 9, 11, 12],
    Mars: [3, 5, 6, 9, 11, 12],
    Mercury: [3, 5, 6, 9, 11],
    Jupiter: [5, 8, 9, 10, 11],
    Venus: [1, 2, 3, 4, 5, 8, 9, 10, 11],
    Saturn: [3, 4, 5, 8, 9, 10, 11],
    Lagna: [1, 2, 3, 4, 5, 8, 9, 11],
  },
  Saturn: {
    Sun: [1, 2, 4, 7, 8, 10, 11],
    Moon: [3, 6, 11],
    Mars: [3, 5, 6, 10, 11, 12],
    Mercury: [6, 8, 9, 10, 11, 12],
    Jupiter: [5, 6, 11, 12],
    Venus: [6, 11, 12],
    Saturn: [3, 5, 6, 11],
    Lagna: [1, 3, 4, 6, 10, 11],
  },
};

/** Classical per-planet bindu totals — the checksum for the tables above. */
export const BINDU_TOTALS: Record<AvPlanet, number> = {
  Sun: 48,
  Moon: 49,
  Mars: 39,
  Mercury: 54,
  Jupiter: 56,
  Venus: 52,
  Saturn: 39,
};

/** Sum of all seven Bhinnashtakavargas — the same for every chart. */
export const SARVA_TOTAL = 337;

/** One contributor's row of a planet's Prastara matrix. */
export interface PrastaraRow {
  contributor: AvContributor;
  contributorRashi: string;
  contributorSignIndex: number; // 0-11
  beneficHouses: number[]; // the rule applied, kept visible (1-12 from contributor)
  bindus: boolean[]; // length 12, indexed by SIGN index 0-11 (Aries..Pisces)
  count: number; // number of true entries — equals beneficHouses.length
}

/** One planet's Ashtakavarga: the full 8 x 12 matrix plus its column sums. */
export interface Bhinnashtakavarga {
  planet: AvPlanet;
  planetSignIndex: number; // 0-11, where the subject planet itself sits
  prastara: PrastaraRow[]; // 8 rows, in AV_CONTRIBUTORS order
  bindusBySign: number[]; // length 12, 0-8 each — the column sums
  total: number; // must equal BINDU_TOTALS[planet]
}

export interface SarvashtakavargaCell {
  signIndex: number; // 0-11
  rashi: string;
  rashiSanskrit: string;
  house: number; // 1-12, whole-sign house from the Ascendant
  bindus: number; // typically 19-39
}

export interface AshtakavargaResult {
  bhinnashtakavarga: Bhinnashtakavarga[];
  sarvashtakavarga: SarvashtakavargaCell[];
  sarvaTotal: number; // always 337 when all seven planets were available
  ascendantSignIndex: number;
  method: string;
  notes: string[];
}

function signIndexOf(siderealLongitude: number): number {
  return Math.floor((((siderealLongitude % 360) + 360) % 360) / 30);
}

/**
 * Build the complete Ashtakavarga from sidereal longitudes.
 *
 * `planetSiderealLongitudes` must contain all seven of AV_PLANETS; the
 * Ascendant is passed separately. If any planet is missing — the UI lets
 * the user deselect objects — this returns null rather than a partial
 * matrix with silently-absent contributors, which would look like a valid
 * chart carrying wrong bindu counts.
 */
export function calculateAshtakavarga(
  planetSiderealLongitudes: Record<string, number>,
  ascendantSiderealLongitude: number
): { result: AshtakavargaResult | null; missing: string[] } {
  const missing = AV_PLANETS.filter((p) => typeof planetSiderealLongitudes[p] !== "number");
  if (missing.length > 0) return { result: null, missing };

  const ascendantSignIndex = signIndexOf(ascendantSiderealLongitude);
  const contributorSign: Record<AvContributor, number> = {
    Sun: signIndexOf(planetSiderealLongitudes.Sun),
    Moon: signIndexOf(planetSiderealLongitudes.Moon),
    Mars: signIndexOf(planetSiderealLongitudes.Mars),
    Mercury: signIndexOf(planetSiderealLongitudes.Mercury),
    Jupiter: signIndexOf(planetSiderealLongitudes.Jupiter),
    Venus: signIndexOf(planetSiderealLongitudes.Venus),
    Saturn: signIndexOf(planetSiderealLongitudes.Saturn),
    Lagna: ascendantSignIndex,
  };

  const bhinnashtakavarga: Bhinnashtakavarga[] = AV_PLANETS.map((planet) => {
    const prastara: PrastaraRow[] = AV_CONTRIBUTORS.map((contributor) => {
      const from = contributorSign[contributor];
      const beneficHouses = BENEFIC_HOUSES[planet][contributor];
      const bindus = Array.from({ length: 12 }, () => false);
      for (const house of beneficHouses) {
        bindus[(from + house - 1) % 12] = true;
      }
      return {
        contributor,
        contributorRashi: RASHIS[from].name,
        contributorSignIndex: from,
        beneficHouses,
        bindus,
        count: beneficHouses.length,
      };
    });

    const bindusBySign = Array.from({ length: 12 }, (_, sign) =>
      prastara.reduce((sum, row) => sum + (row.bindus[sign] ? 1 : 0), 0)
    );

    return {
      planet,
      planetSignIndex: contributorSign[planet],
      prastara,
      bindusBySign,
      total: bindusBySign.reduce((a, b) => a + b, 0),
    };
  });

  const sarvashtakavarga: SarvashtakavargaCell[] = Array.from({ length: 12 }, (_, sign) => ({
    signIndex: sign,
    rashi: RASHIS[sign].name,
    rashiSanskrit: RASHIS[sign].sanskrit,
    house: ((sign - ascendantSignIndex + 12) % 12) + 1,
    bindus: bhinnashtakavarga.reduce((sum, b) => sum + b.bindusBySign[sign], 0),
  }));

  return {
    result: {
      bhinnashtakavarga,
      sarvashtakavarga,
      sarvaTotal: sarvashtakavarga.reduce((a, c) => a + c.bindus, 0),
      ascendantSignIndex,
      method:
        "Parashara (BPHS ch. 66) benefic-house tables — 8 contributors (7 planets + Lagna) x 12 signs per planet; Sarvashtakavarga = sum of the seven Bhinnashtakavargas. See lib/astrology/ashtakavarga.ts.",
      notes: [
        "Rahu/Ketu are not contributors and have no Bhinnashtakavarga — classical Ashtakavarga is defined over the seven planets plus the Lagna only.",
        "Bindus are placed by SIGN (whole-sign), the classical basis; the house column shows that sign's whole-sign house from the Ascendant.",
      ],
    },
    missing: [],
  };
}
