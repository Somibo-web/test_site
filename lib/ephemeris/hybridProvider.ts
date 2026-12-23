import type { EphemerisProvider, ObserverLocation, RawPosition } from "./provider";
import type { CalculationMode, PlanetTarget } from "@/types/astrology";
import { DeEphemerisProvider } from "./deProvider";
import { JplHorizonsProvider } from "./jplProvider";

/**
 * The app's default provider: JPL DE440 for the Sun, Moon and planets, JPL
 * Horizons for the objects DE440 does not cover.
 *
 * Routing is by CAPABILITY, not by preference:
 *
 *   Sun, Moon, Mercury … Pluto   -> DE440 (local file, no network)
 *   Chiron, 2007 RH283 (X),      -> JPL Horizons (the only source here with a
 *   1999 JV127 (Y), 2008 FC76 (Z)   real ephemeris for these)
 *   Rahu / Ketu                  -> neither; formula-derived in the pipeline
 *
 * ── WHY MIXING THE TWO IS SAFE HERE ────────────────────────────────────────
 *
 * Both are asked for the SAME quantity in the SAME frame from the SAME origin:
 *
 *  1. QUANTITY AND PLANE — apparent ecliptic longitude/latitude: light-time,
 *     gravitational deflection and aberration applied
 *     (lib/astronomy/apparent.ts; Horizons `QUANTITIES=31`).
 *  2. EQUINOX — true equinox and ecliptic OF DATE on both sides. Both are
 *     therefore TROPICAL; the sidereal conversion happens once, in
 *     lib/kundli/pipeline.ts, for every object identically.
 *  3. ORIGIN — the Earth's centre, or the same observer in topocentric mode.
 *     The `mode` and `observer` arguments are passed through unchanged.
 *
 * Every RawPosition keeps its own `source` string, so which provider answered
 * for which object stays visible in the UI and the PDF.
 */
export class HybridEphemerisProvider implements EphemerisProvider {
  readonly name = "NASA/JPL DE440 (+ JPL Horizons for small bodies)";

  private readonly de = new DeEphemerisProvider();
  private readonly jpl = new JplHorizonsProvider();

  private providerFor(target: PlanetTarget): EphemerisProvider {
    return this.de.supportsTarget(target) ? this.de : this.jpl;
  }

  async getPosition(
    target: PlanetTarget,
    utcDateTime: string,
    mode: CalculationMode,
    observer: ObserverLocation
  ): Promise<RawPosition> {
    return this.providerFor(target).getPosition(target, utcDateTime, mode, observer);
  }

  async getPositions(
    targets: PlanetTarget[],
    utcDateTime: string,
    mode: CalculationMode,
    observer: ObserverLocation
  ): Promise<RawPosition[]> {
    const deTargets = targets.filter((t) => this.de.supportsTarget(t));
    const jplTargets = targets.filter((t) => !this.de.supportsTarget(t));

    // DE440 is a local computation and safe to run concurrently; Horizons must
    // stay sequential under its fair-use policy, which its own
    // getPositions() already enforces. Results are re-ordered to match the
    // caller's target order so the caller never has to care about the split.
    const [deResults, jplResults] = await Promise.all([
      deTargets.length > 0
        ? this.de.getPositions(deTargets, utcDateTime, mode, observer)
        : Promise.resolve([]),
      jplTargets.length > 0
        ? this.jpl.getPositions(jplTargets, utcDateTime, mode, observer)
        : Promise.resolve([]),
    ]);

    const byName = new Map<string, RawPosition>();
    for (const r of [...deResults, ...jplResults]) byName.set(r.target.name, r);
    return targets.map((t) => byName.get(t.name)).filter((r): r is RawPosition => r != null);
  }
}
