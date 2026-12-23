import { describe, it, expect } from "vitest";
import baseline from "./fixtures/swiss-baseline.json";
import {
  normalizeDegrees,
  lahiriAyanamsa,
  uncorrectedKrishnamurtiAyanamsa,
  tropicalToSidereal,
  julianDayFromUtcIso,
} from "@/lib/astrology/sidereal";

const ARCSEC = 1 / 3600;

describe("normalizeDegrees", () => {
  it("wraps values above 360", () => {
    expect(normalizeDegrees(370)).toBeCloseTo(10, 5);
  });
  it("wraps negative values", () => {
    expect(normalizeDegrees(-10)).toBeCloseTo(350, 5);
  });
  it("leaves in-range values unchanged", () => {
    expect(normalizeDegrees(180)).toBeCloseTo(180, 5);
  });
});

describe("lahiriAyanamsa", () => {
  it("is close to the known ~23.6 deg value for the 1986 test case", () => {
    const jd = julianDayFromUtcIso("1985-12-31T22:36:00Z");
    const ayan = lahiriAyanamsa(jd);
    expect(ayan).toBeGreaterThan(23.5);
    expect(ayan).toBeLessThan(23.8);
  });

  it("increases over time (precession)", () => {
    const jdEarlier = julianDayFromUtcIso("1980-01-01T00:00:00Z");
    const jdLater = julianDayFromUtcIso("2020-01-01T00:00:00Z");
    expect(lahiriAyanamsa(jdLater)).toBeGreaterThan(lahiriAyanamsa(jdEarlier));
  });
});

describe("tropicalToSidereal", () => {
  it("subtracts the ayanamsa and normalizes", () => {
    const jd = julianDayFromUtcIso("2000-01-01T00:00:00Z");
    const result = tropicalToSidereal(10, jd);
    expect(result.siderealLongitude).toBeCloseTo(normalizeDegrees(10 - result.ayanamsa), 5);
  });
});

describe("uncorrectedKrishnamurtiAyanamsa", () => {
  const cases: Array<[number, number]> = [
    [2415020.5, 22.36852076],
    [2433282.5, 23.06095519],
    [2446431.5, 23.56210952],
    [2451545.0, 23.75637017],
    [2461397.0, 24.13978548],
    [2488069.5, 25.15832976],
  ];

  it.each(cases)("is within 1 arcsecond at JD %f", (jd, expected) => {
    expect(Math.abs(uncorrectedKrishnamurtiAyanamsa(jd) - expected)).toBeLessThan(ARCSEC);
  });

  it("is within 1 arcsecond of every ayanamsa row in the Swiss baseline", () => {
    const misses = baseline.ayanamsa
      .map((row) => ({ jdUt: row.jdUt, expected: row.value, actual: uncorrectedKrishnamurtiAyanamsa(row.jdUt) }))
      .filter((r) => !(Math.abs(r.actual - r.expected) < ARCSEC));
    expect(misses).toEqual([]);
  });
});
