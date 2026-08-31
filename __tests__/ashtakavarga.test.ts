import { describe, it, expect } from "vitest";
import {
  AV_PLANETS,
  AV_CONTRIBUTORS,
  BENEFIC_HOUSES,
  BINDU_TOTALS,
  SARVA_TOTAL,
  calculateAshtakavarga,
} from "@/lib/astrology/ashtakavarga";

/**
 * The classical bindu totals are a real checksum on the transcribed
 * Parashara tables: one mistyped or duplicated house number in any of the
 * 56 rows moves a total off its published value.
 */
describe("Ashtakavarga benefic-house tables", () => {
  it("has 8 contributor rows for each of the 7 planets", () => {
    for (const planet of AV_PLANETS) {
      expect(Object.keys(BENEFIC_HOUSES[planet]).sort()).toEqual([...AV_CONTRIBUTORS].sort());
    }
  });

  it("lists only houses 1-12, with no duplicates in a row", () => {
    for (const planet of AV_PLANETS) {
      for (const contributor of AV_CONTRIBUTORS) {
        const houses = BENEFIC_HOUSES[planet][contributor];
        expect(new Set(houses).size).toBe(houses.length);
        for (const h of houses) {
          expect(h).toBeGreaterThanOrEqual(1);
          expect(h).toBeLessThanOrEqual(12);
        }
      }
    }
  });

  it("matches the classical per-planet totals (48/49/39/54/56/52/39)", () => {
    for (const planet of AV_PLANETS) {
      const total = AV_CONTRIBUTORS.reduce((sum, c) => sum + BENEFIC_HOUSES[planet][c].length, 0);
      expect(total, `${planet} total`).toBe(BINDU_TOTALS[planet]);
    }
  });

  it("sums to 337 bindus across all seven planets", () => {
    const total = AV_PLANETS.reduce((sum, p) => sum + BINDU_TOTALS[p], 0);
    expect(total).toBe(SARVA_TOTAL);
  });
});

describe("calculateAshtakavarga", () => {
  const longitudes = {
    Sun: 256.4, // Sagittarius
    Moon: 47.2, // Taurus
    Mars: 291.9, // Capricorn
    Mercury: 265.0, // Sagittarius
    Jupiter: 302.1, // Aquarius
    Venus: 231.5, // Scorpio
    Saturn: 226.8, // Scorpio
  };
  const ascendant = 12.5; // Aries

  it("produces a 8 x 12 prastara per planet whose column sums equal the classical total", () => {
    const { result } = calculateAshtakavarga(longitudes, ascendant);
    expect(result).not.toBeNull();
    for (const bav of result!.bhinnashtakavarga) {
      expect(bav.prastara).toHaveLength(8);
      for (const row of bav.prastara) {
        expect(row.bindus).toHaveLength(12);
        expect(row.bindus.filter(Boolean)).toHaveLength(row.beneficHouses.length);
      }
      expect(bav.bindusBySign).toHaveLength(12);
      expect(bav.bindusBySign.every((b) => b >= 0 && b <= 8)).toBe(true);
      expect(bav.total, `${bav.planet} chart total`).toBe(BINDU_TOTALS[bav.planet]);
    }
  });

  it("yields a Sarvashtakavarga of exactly 337 bindus over the 12 signs", () => {
    const { result } = calculateAshtakavarga(longitudes, ascendant);
    expect(result!.sarvashtakavarga).toHaveLength(12);
    expect(result!.sarvaTotal).toBe(SARVA_TOTAL);
  });

  it("numbers each sign's whole-sign house from the Ascendant", () => {
    const { result } = calculateAshtakavarga(longitudes, ascendant);
    // Ascendant in Aries (sign 0) => Aries is house 1, Pisces house 12.
    expect(result!.sarvashtakavarga[0].house).toBe(1);
    expect(result!.sarvashtakavarga[11].house).toBe(12);
  });

  it("places a bindu in the sign the rule points at, counted from the contributor", () => {
    const { result } = calculateAshtakavarga(longitudes, ascendant);
    const sunBav = result!.bhinnashtakavarga.find((b) => b.planet === "Sun")!;
    const fromMoon = sunBav.prastara.find((r) => r.contributor === "Moon")!;
    // Moon is in Taurus (sign 1); the Sun's benefic houses from the Moon are
    // 3, 6, 10, 11 => signs 3, 6, 10, 11 (Cancer, Libra, Aquarius, Pisces).
    expect(fromMoon.contributorSignIndex).toBe(1);
    expect(fromMoon.bindus.map((b, i) => (b ? i : -1)).filter((i) => i >= 0)).toEqual([3, 6, 10, 11]);
  });

  it("returns null (not a partial matrix) when a planet is missing", () => {
    const { result, missing } = calculateAshtakavarga({ ...longitudes, Saturn: undefined as unknown as number }, ascendant);
    expect(result).toBeNull();
    expect(missing).toEqual(["Saturn"]);
  });
});
