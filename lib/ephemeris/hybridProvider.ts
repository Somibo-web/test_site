import type { EphemerisProvider, ObserverLocation, RawPosition } from "./provider";
import type { CalculationMode, PlanetTarget } from "@/types/astrology";
import { SwissEphemerisProvider } from "./swissEphemerisProvider";
import { JplHorizonsProvider } from "./jplProvider";

/**
 * The app's default provider: Swiss Ephemeris for everything it covers, JPL
 * Horizons for the objects it does not.
 *
 * Routing is by CAPABILITY, not by preference:
 *
 *   Sun, Moon, Mercury … Pluto   -> Swiss Ephemeris (local, instant, no rate limit)
 *   Chiron, 2007 RH283 (X),      -> JPL Horizons (the only source here with a
 *   1999 JV127 (Y), 2008 FC76 (Z)   real ephemeris for these)
 *   Rahu / Ketu                  -> neither; formula-derived in the pipeline
 *
 * This removes the user-facing "which provider?" choice: the correct answer
 * was always "Swiss where it works, JPL where it must", and asking the user
 * to pick meant one branch of the choice always produced warnings instead of
 * positions.
 *
 * ── WHY MIXING THE TWO IS SAFE HERE ────────────────────────────────────────
 *
 * Combining two ephemerides is only valid if both are asked for the SAME
 * quantity in the SAME frame from the SAME origin. Get any of the three
 * wrong and the error is a silent constant offset — up to several degrees —
 * that looks like a plausible position. All three are matched, and each one
 * is enforced in exactly one place:
 *
 *  1. QUANTITY AND PLANE — apparent ecliptic longitude/latitude.
 *     Swiss: `sweph.calc_ut()` with no frame flags returns apparent
 *     positions in ecliptic coordinates by default (light-time, aberration
 *     and gravitational deflection applied).
 *     JPL:   `EPHEM_TYPE=OBSERVER` with `QUANTITIES=31` — ObsEcLon/ObsEcLat,
 *     which is the same apparent, ecliptic quantity, not R.A./Dec.
 *     (see lib/jpl/horizons.ts `buildObserverUrl`)
 *
 *  2. EQUINOX — true equinox and ecliptic OF DATE, on both sides.
 *     Swiss returns ecliptic-of-date unless SEFLG_J2000 is passed; it is
 *     not. Horizons' quantity 31 is referred to the true ecliptic and
 *     equinox of date. Neither source is asked for J2000, so no precession
 *     term has to be reconciled between them.
 *
 *     Both are therefore TROPICAL. The sidereal conversion happens later and
 *     ONCE, in lib/kundli/pipeline.ts, which subtracts the ayanamsa computed
 *     for that chart's Julian Day from every object identically — regardless
 *     of which provider produced it. A sidereal mismatch between the two
 *     sources is impossible by construction, because neither source is ever
 *     handed an ayanamsa.
 *
 *  3. ORIGIN — the same observer.
 *     Geocentric:  Swiss uses its default geocentre; JPL uses CENTER=500@399
 *                  (Earth geocentre).
 *     Topocentric: Swiss uses `set_topo()` + SEFLG_TOPOCTR; JPL uses
 *                  CENTER=coord@399 with SITE_COORD for the same
 *                  longitude/latitude/elevation.
 *     The `mode` and `observer` arguments below are passed through unchanged
 *     to whichever provider handles the target, so the two cannot drift.
 *
 * ── THE ALTERNATIVE NOT TAKEN ──────────────────────────────────────────────
 *
 * Swiss Ephemeris can compute a small body from user-supplied orbital
 * elements in `seorbel.txt`. That would put every object behind one library,
 * but it means shipping and maintaining hand-entered orbital elements whose
 * epoch goes stale, and integrating them locally instead of reading JPL's
 * own numerically-integrated solution for the same body. For a tool whose
 * purpose is validating positions, asking the authoritative source is worth
 * more than collapsing to a single library — so the mix stays, made safe by
 * the three rules above rather than by avoidance.
 *
 * Every RawPosition keeps its own `source` string, so which provider
 * answered for which object stays visible in the UI and the PDF; nothing is
 * silently blended.
 */
export class HybridEphemerisProvider implements EphemerisProvider {
  readonly name = "Swiss Ephemeris (+ JPL Horizons for small bodies)";

  private readonly swiss = new SwissEphemerisProvider();
  private readonly jpl = new JplHorizonsProvider();

  private providerFor(target: PlanetTarget): EphemerisProvider {
    return this.swiss.supportsTarget(target) ? this.swiss : this.jpl;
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
    const swissTargets = targets.filter((t) => this.swiss.supportsTarget(t));
    const jplTargets = targets.filter((t) => !this.swiss.supportsTarget(t));

    // Swiss is a local computation and safe to run concurrently; JPL must
    // stay sequential under its fair-use policy, which its own
    // getPositions() already enforces. Results are re-ordered to match the
    // caller's target order so the caller never has to care about the split.
    const [swissResults, jplResults] = await Promise.all([
      swissTargets.length > 0
        ? this.swiss.getPositions(swissTargets, utcDateTime, mode, observer)
        : Promise.resolve([]),
      jplTargets.length > 0
        ? this.jpl.getPositions(jplTargets, utcDateTime, mode, observer)
        : Promise.resolve([]),
    ]);

    const byName = new Map<string, RawPosition>();
    for (const r of [...swissResults, ...jplResults]) byName.set(r.target.name, r);
    return targets.map((t) => byName.get(t.name)).filter((r): r is RawPosition => r != null);
  }
}
