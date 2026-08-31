import { describe, it, expect } from "vitest";
import { nakshatraFromSiderealLongitude } from "@/lib/astrology/nakshatra";

describe("nakshatraFromSiderealLongitude", () => {
  it("maps 0 to Ashwini pada 1", () => {
    const r = nakshatraFromSiderealLongitude(0);
    expect(r.nakshatra).toBe("Ashwini");
    expect(r.pada).toBe(1);
  });
  it("maps 13.33 (start of 2nd nakshatra) to Bharani", () => {
    const r = nakshatraFromSiderealLongitude(13.34);
    expect(r.nakshatra).toBe("Bharani");
  });
  it("maps 359.99 to Revati pada 4", () => {
    const r = nakshatraFromSiderealLongitude(359.99);
    expect(r.nakshatra).toBe("Revati");
    expect(r.pada).toBe(4);
  });
  it("computes pada correctly within a nakshatra", () => {
    // Ashwini spans 0-13.3333; pada 2 starts at 3.3333
    const r = nakshatraFromSiderealLongitude(4);
    expect(r.nakshatra).toBe("Ashwini");
    expect(r.pada).toBe(2);
  });
});
