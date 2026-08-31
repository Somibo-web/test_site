import type { EphemerisProvider, ObserverLocation, RawPosition } from "./provider";
import type { CalculationMode, PlanetTarget } from "@/types/astrology";

/**
 * DEMO DATA — NOT JPL.
 *
 * This provider exists ONLY so the UI can be developed/previewed when no
 * network path to JPL Horizons is available (e.g. this sandboxed build
 * environment — see README "Network limitations"). It is never the default
 * provider (see app/api/kundli/calculate/route.ts) and every value it
 * returns is labeled with source "DEMO DATA — NOT JPL" so it can never be
 * mistaken for a real calculation downstream (the object table, the chart,
 * and the raw-JSON view all surface `source` verbatim).
 *
 * Values below are deterministic pseudo-positions derived from the
 * requested UTC time (NOT copied from any real ephemeris or reference
 * chart) purely so the UI has something numerically plausible and
 * internally consistent to render while developing layout/components.
 */
export class MockEphemerisProvider implements EphemerisProvider {
  readonly name = "DEMO DATA — NOT JPL";

  async getPosition(
    target: PlanetTarget,
    utcDateTime: string,
    mode: CalculationMode,
    observer: ObserverLocation
  ): Promise<RawPosition> {
    void mode;
    void observer;
    const seed = this.seedFromString(target.designation + utcDateTime);
    const tropicalLongitude = seed % 360;
    return {
      target,
      source: "DEMO DATA — NOT JPL",
      tropicalLongitude,
      tropicalLatitude: ((seed / 7) % 10) - 5,
      distanceAu: null,
      speedDegPerDay: ((seed % 200) - 100) / 100,
      utcDateTime,
      notes: [
        "DEMO DATA — NOT JPL. This is a deterministic placeholder value for UI development only, not a real ephemeris calculation. Switch the provider to JplHorizonsProvider for real results.",
      ],
    };
  }

  async getPositions(
    targets: PlanetTarget[],
    utcDateTime: string,
    mode: CalculationMode,
    observer: ObserverLocation
  ): Promise<RawPosition[]> {
    const results: RawPosition[] = [];
    for (const target of targets) {
      results.push(await this.getPosition(target, utcDateTime, mode, observer));
    }
    return results;
  }

  private seedFromString(s: string): number {
    let h = 0;
    for (let i = 0; i < s.length; i++) {
      h = (h * 31 + s.charCodeAt(i)) % 1000000;
    }
    return h;
  }
}
