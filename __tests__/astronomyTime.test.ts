import { describe, expect, it } from "vitest";
import { deltaTSeconds, etSeconds, jdTtFromUt } from "@/lib/astronomy/time";

/** Julian day at 0h of a calendar date. */
const jd = (year: number, month = 1, day = 1) =>
  Date.UTC(year, month - 1, day) / 86_400_000 + 2440587.5;

describe("ΔT", () => {
  it("matches the known value at 1950, 2000 and 2025", () => {
    expect(Math.abs(deltaTSeconds(jd(1950)) - 29.1)).toBeLessThanOrEqual(1);
    expect(Math.abs(deltaTSeconds(jd(2000)) - 63.8)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(deltaTSeconds(jd(2025)) - 69.2)).toBeLessThanOrEqual(1.5);
  });

  it("is 32.184 s plus the published leap seconds from 1972", () => {
    expect(deltaTSeconds(jd(1972))).toBeCloseTo(42.184, 9);
    expect(deltaTSeconds(jd(1972, 7) - 0.001)).toBeCloseTo(42.184, 9);
    expect(deltaTSeconds(jd(1972, 7))).toBeCloseTo(43.184, 9);
    expect(deltaTSeconds(jd(1999))).toBeCloseTo(64.184, 9);
    expect(deltaTSeconds(jd(2017) - 0.001)).toBeCloseTo(68.184, 9);
  });

  it("is held at 32.184 + 37 s after the last leap second", () => {
    for (const year of [2017, 2025, 2100, 2160]) {
      expect(deltaTSeconds(jd(year))).toBeCloseTo(69.184, 9);
    }
  });

  it("does not jump at 2030", () => {
    expect(deltaTSeconds(jd(2030) + 1)).toBe(deltaTSeconds(jd(2030) - 1));
  });

  // Each expected value is the published polynomial worked at a round year.
  it.each([
    [1850, -0.332447 * 50 + 13.72 + 0.0068612 * 2500 + 0.0041116 * 125000 - 0.00037436 * 6250000
      + 0.0000121272 * 312500000 - 0.0000001699 * 15625000000 + 0.000000000875 * 781250000000],
    [1880, 7.62 + 11.474 - 100.7016 + 134.45344 - 71.577984 + 3200000 / 233174],
    [1910, -2.79 + 14.94119 - 5.98939 + 6.1966 - 1.97],
    [1930, 21.2 + 8.4493 - 7.61 + 2.0936],
    [1960, 29.07 + 4.07 - 100 / 233 + 1000 / 2547],
  ])("follows the Espenak-Meeus polynomial at %i", (year, expected) => {
    // Within 0.01 s: a whole year starts a few minutes off the decimal year.
    expect(Math.abs(deltaTSeconds(jd(year)) - expected)).toBeLessThan(0.01);
  });
});

describe("time scales", () => {
  it("adds ΔT to UT to give TT", () => {
    const ut = jd(2000);
    expect((jdTtFromUt(ut) - ut) * 86400).toBeCloseTo(64.184, 4);
  });

  it("counts seconds from J2000", () => {
    expect(etSeconds(2451545)).toBe(0);
    expect(etSeconds(2451546.5)).toBe(129600);
  });
});
