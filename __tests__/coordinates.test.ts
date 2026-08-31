import { describe, it, expect } from "vitest";
import { localToUtcIso } from "@/lib/astrology/coordinates";

describe("localToUtcIso (timezone conversion)", () => {
  it("converts the spec's Mumbai test case correctly (IST = UTC+5:30)", () => {
    const utc = localToUtcIso("1986-01-01", "04:06:00", "Asia/Kolkata");
    expect(utc).toBe("1985-12-31T22:36:00.000Z");
  });

  it("handles a DST-observing timezone correctly for a summer date", () => {
    // New York, August -> EDT (UTC-4)
    const utc = localToUtcIso("1998-08-20", "14:35:00", "America/New_York");
    expect(utc).toBe("1998-08-20T18:35:00.000Z");
  });

  it("handles a DST-observing timezone correctly for a winter date", () => {
    // New York, January -> EST (UTC-5)
    const utc = localToUtcIso("1998-01-20", "14:35:00", "America/New_York");
    expect(utc).toBe("1998-01-20T19:35:00.000Z");
  });
});
