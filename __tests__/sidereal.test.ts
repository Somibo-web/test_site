import { describe, it, expect } from "vitest";
import { normalizeDegrees, lahiriAyanamsa, tropicalToSidereal, julianDayFromUtcIso } from "@/lib/astrology/sidereal";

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
