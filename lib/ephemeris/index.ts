import type { EphemerisProvider } from "./provider";
import { JplHorizonsProvider } from "./jplProvider";
import { MockEphemerisProvider } from "./mockProvider";
import { SwissEphemerisProvider } from "./swissEphemerisProvider";
import { CachingEphemerisProvider } from "./cachingProvider";

/**
 * Provider factory. JplHorizonsProvider is ALWAYS the default. "swiss"
 * selects SwissEphemerisProvider — a second REAL provider, not a fallback
 * or a demo (see swissEphemerisProvider.ts for its Moshier-mode precision
 * note) — for comparing JPL vs Swiss Ephemeris on the same chart. The mock
 * provider only activates when explicitly requested — either by passing
 * providerOverride="mock" (used by a small, clearly-labeled UI toggle) or
 * the env var EPHEMERIS_PROVIDER=mock (for local UI development in
 * environments with no path to JPL). Nothing here is ever silently
 * substituted on a failure — a failure is surfaced as an error, per spec
 * section 41 ("never silently substitute fake values").
 */
export function getEphemerisProvider(providerOverride?: string): EphemerisProvider {
  const selection = providerOverride ?? process.env.EPHEMERIS_PROVIDER ?? "jpl";
  const base =
    selection === "mock"
      ? new MockEphemerisProvider()
      : selection === "swiss"
      ? new SwissEphemerisProvider()
      : new JplHorizonsProvider();
  return new CachingEphemerisProvider(base);
}

export { JplHorizonsProvider, MockEphemerisProvider, SwissEphemerisProvider };
export type { EphemerisProvider };
