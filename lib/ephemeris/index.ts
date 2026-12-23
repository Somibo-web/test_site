import type { EphemerisProvider } from "./provider";
import { JplHorizonsProvider } from "./jplProvider";
import { MockEphemerisProvider } from "./mockProvider";
import { DeEphemerisProvider } from "./deProvider";
import { HybridEphemerisProvider } from "./hybridProvider";
import { CachingEphemerisProvider } from "./cachingProvider";

/**
 * Provider factory. The DEFAULT is HybridEphemerisProvider: JPL DE440 for the
 * Sun, Moon and planets, JPL Horizons for Chiron and the small bodies DE440
 * does not cover. See hybridProvider.ts for why the two are safe to combine
 * (matched quantity, equinox-of-date and observer origin) — that reasoning is
 * the reason this is a default rather than a user-facing choice.
 *
 * The single-source selections remain available for debugging and
 * comparison, and are no longer surfaced in the UI:
 *   "de"    — DE440 alone; Chiron and X/Y/Z produce an honest per-object
 *             warning instead of a position.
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
      : selection === "de"
      ? new DeEphemerisProvider()
      : selection === "jpl"
      ? new JplHorizonsProvider()
      : new HybridEphemerisProvider();
  return new CachingEphemerisProvider(base);
}

export { JplHorizonsProvider, MockEphemerisProvider, DeEphemerisProvider, HybridEphemerisProvider };
export type { EphemerisProvider };
