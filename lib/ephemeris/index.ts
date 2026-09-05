import type { EphemerisProvider } from "./provider";
import { JplHorizonsProvider } from "./jplProvider";
import { MockEphemerisProvider } from "./mockProvider";
import { SwissEphemerisProvider } from "./swissEphemerisProvider";
import { HybridEphemerisProvider } from "./hybridProvider";
import { CachingEphemerisProvider } from "./cachingProvider";

/**
 * Provider factory. The DEFAULT is HybridEphemerisProvider: Swiss Ephemeris
 * for the Sun, Moon and eight planets, JPL Horizons for Chiron and the
 * small bodies Swiss's zero-config Moshier mode cannot compute. See
 * hybridProvider.ts for why the two are safe to combine (matched quantity,
 * equinox-of-date and observer origin) — that reasoning is the reason this
 * is a default rather than a user-facing choice.
 *
 * The single-source selections remain available for debugging and
 * comparison, and are no longer surfaced in the UI:
 *   "swiss" — Swiss Ephemeris alone; Chiron and X/Y/Z produce an honest
 *             per-object warning instead of a position.
 *   "jpl"   — JPL Horizons alone; every object over the network.
 *   "mock"  — clearly-labelled demo data, ONLY when explicitly requested
 *             (providerOverride or EPHEMERIS_PROVIDER=mock). Nothing is ever
 *             silently substituted on a failure; a failure is surfaced as an
 *             error, per spec section 41.
 */
export function getEphemerisProvider(providerOverride?: string): EphemerisProvider {
  const selection = providerOverride ?? process.env.EPHEMERIS_PROVIDER ?? "hybrid";
  const base =
    selection === "mock"
      ? new MockEphemerisProvider()
      : selection === "swiss"
      ? new SwissEphemerisProvider()
      : selection === "jpl"
      ? new JplHorizonsProvider()
      : new HybridEphemerisProvider();
  return new CachingEphemerisProvider(base);
}

export { JplHorizonsProvider, MockEphemerisProvider, SwissEphemerisProvider, HybridEphemerisProvider };
export type { EphemerisProvider };
