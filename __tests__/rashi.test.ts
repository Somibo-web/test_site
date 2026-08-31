import { describe, it, expect } from "vitest";
import { rashiFromSiderealLongitude } from "@/lib/astrology/rashi";

describe("rashiFromSiderealLongitude", () => {
  it("maps 0-30 to Aries", () => {
    expect(rashiFromSiderealLongitude(15).rashi.name).toBe("Aries");
  });
  it("maps 213.72 to Scorpio (spec test case ascendant)", () => {
    const r = rashiFromSiderealLongitude(213.7237);
    expect(r.rashi.name).toBe("Scorpio");
    expect(r.degree).toBe(3);
    expect(r.minute).toBe(43);
  });
  it("wraps longitudes above 360", () => {
    expect(rashiFromSiderealLongitude(370).rashi.name).toBe("Aries");
  });
  it("maps 359.9 to Pisces", () => {
    expect(rashiFromSiderealLongitude(359.9).rashi.name).toBe("Pisces");
  });
});
