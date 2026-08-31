import { describe, it, expect } from "vitest";
import { parseObserverEcliptic } from "@/lib/jpl/horizons";
import { normalizeHorizonsObserverResult } from "@/lib/jpl/parser";

/**
 * Integration test using a REAL captured Horizons response (fixture,
 * clearly marked as such — not a fake planetary position used as if it
 * were live). This was a genuine response retrieved for 2007 RH283 at the
 * spec's test-case birth instant (1985-12-31 22:36 UTC), captured during
 * development because this sandboxed CI environment cannot reach
 * ssd.jpl.nasa.gov directly. In an environment with network access,
 * lib/jpl/horizons.ts's fetchHorizons() hits the real endpoint — this test
 * only exercises the parsing logic against a known-real response shape.
 */
const REAL_HORIZONS_FIXTURE = `API VERSION: 1.2
API SOURCE: NASA/JPL Horizons API

*******************************************************************************
Target body name: 523620 (2007 RH283) {source: JPL#11}
Center body name: Earth (399) {source: DE441}
Center-site name: GEOCENTRIC
*******************************************************************************
Start time : A.D. 1985-Dec-31 22:35:00.0000 UT
Stop time : A.D. 1985-Dec-31 22:37:00.0000 UT
Step-size : 1 minutes
*******************************************************************************
Date__(UT)__HR:MN ObsEcLon ObsEcLat
**********************************************
$$SOE
1985-Dec-31 22:35 193.1517312 -21.1514280
1985-Dec-31 22:36 193.1517213 -21.1514326
1985-Dec-31 22:37 193.1517114 -21.1514372
$$EOE
*******************************************************************************
`;

describe("parseObserverEcliptic (real fixture)", () => {
  it("extracts the first ephemeris row's longitude/latitude", () => {
    const parsed = parseObserverEcliptic(REAL_HORIZONS_FIXTURE);
    expect(parsed).not.toBeNull();
    expect(parsed?.obsEcLon).toBeCloseTo(193.1517312, 5);
    expect(parsed?.obsEcLat).toBeCloseTo(-21.151428, 5);
    expect(parsed?.utcTime).toBe("1985-Dec-31 22:35");
  });

  it("returns null for a response with no ephemeris block", () => {
    expect(parseObserverEcliptic("no data here")).toBeNull();
  });
});

describe("normalizeHorizonsObserverResult (real fixture)", () => {
  it("normalizes a real Horizons OBSERVER response into a clean shape", () => {
    const normalized = normalizeHorizonsObserverResult(
      { requestUrl: "https://example.com", rawText: REAL_HORIZONS_FIXTURE, fetchedAt: "now", ok: true },
      "2007 RH283"
    );
    expect(normalized.targetName).toContain("2007 RH283");
    expect(normalized.obsEcLon).toBeCloseTo(193.1517312, 5);
  });

  it("throws HorizonsParseError when the underlying fetch failed", () => {
    expect(() =>
      normalizeHorizonsObserverResult(
        { requestUrl: "https://example.com", rawText: "", fetchedAt: "now", ok: false, error: "network down" },
        "2007 RH283"
      )
    ).toThrow();
  });
});
