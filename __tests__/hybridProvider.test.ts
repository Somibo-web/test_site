import { describe, it, expect } from "vitest";
import { HybridEphemerisProvider } from "@/lib/ephemeris/hybridProvider";
import { DeEphemerisProvider } from "@/lib/ephemeris/deProvider";
import { STANDARD_PLANETS, MINOR_BODIES, CHIRON } from "@/lib/jpl/targets";
import type { PlanetTarget } from "@/types/astrology";

const UTC = "1986-01-01T02:00:00.000Z";
const OBSERVER = { latitude: 19.076, longitude: 72.8777, elevation: 14 };

/**
 * Routing only — these tests never hit the network. Anything routed to JPL
 * is asserted by capability, not by calling it.
 */
describe("DE440 coverage", () => {
  const de = new DeEphemerisProvider();

  it("covers the Sun, Moon and the eight planets", () => {
    for (const target of STANDARD_PLANETS) {
      expect(de.supportsTarget(target), target.name).toBe(true);
    }
  });

  it("does not claim to cover Chiron or the X/Y/Z small bodies", () => {
    expect(de.supportsTarget(CHIRON)).toBe(false);
    for (const target of MINOR_BODIES) {
      expect(de.supportsTarget(target), target.name).toBe(false);
    }
  });
});

describe("HybridEphemerisProvider", () => {
  const hybrid = new HybridEphemerisProvider();

  it("computes every standard planet locally, from JPL DE440", async () => {
    for (const target of STANDARD_PLANETS) {
      const raw = await hybrid.getPosition(target, UTC, "geocentric", OBSERVER);
      expect(raw.source, target.name).toContain("NASA/JPL DE440");
      expect(raw.tropicalLongitude).toBeGreaterThanOrEqual(0);
      expect(raw.tropicalLongitude).toBeLessThan(360);
      expect(raw.requestUrl, `${target.name} should need no network request`).toBeUndefined();
    }
  });

  it("returns the same numbers as DE440 alone for the bodies it routes there", async () => {
    const de = new DeEphemerisProvider();
    const sun = STANDARD_PLANETS.find((p) => p.name === "Sun")!;
    const viaHybrid = await hybrid.getPosition(sun, UTC, "geocentric", OBSERVER);
    const viaDe = await de.getPosition(sun, UTC, "geocentric", OBSERVER);
    expect(viaHybrid.tropicalLongitude).toBe(viaDe.tropicalLongitude);
    expect(viaHybrid.tropicalLatitude).toBe(viaDe.tropicalLatitude);
    expect(viaHybrid.speedDegPerDay).toBe(viaDe.speedDegPerDay);
  });

  it("passes topocentric mode through to the underlying provider", async () => {
    const moon = STANDARD_PLANETS.find((p) => p.name === "Moon")!;
    const geo = await hybrid.getPosition(moon, UTC, "geocentric", OBSERVER);
    const topo = await hybrid.getPosition(moon, UTC, "topocentric", OBSERVER);
    // Lunar parallax is ~1 degree, so the two must differ — proof the mode
    // is not being dropped on the way through the router.
    expect(Math.abs(topo.tropicalLongitude - geo.tropicalLongitude)).toBeGreaterThan(0.1);
  });

  it("keeps each object's own source string rather than blending them", async () => {
    const raw = await hybrid.getPosition(STANDARD_PLANETS[0], UTC, "geocentric", OBSERVER);
    expect(raw.source).toMatch(/DE440/);
    expect(raw.source).not.toMatch(/Horizons/);
  });

  it("preserves the caller's target order in getPositions", async () => {
    const targets: PlanetTarget[] = ["Saturn", "Sun", "Moon", "Mars"].map(
      (n) => STANDARD_PLANETS.find((p) => p.name === n)!
    );
    const results = await hybrid.getPositions(targets, UTC, "geocentric", OBSERVER);
    expect(results.map((r) => r.target.name)).toEqual(["Saturn", "Sun", "Moon", "Mars"]);
  });
});
