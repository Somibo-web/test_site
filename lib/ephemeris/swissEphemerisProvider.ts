import sweph from "sweph";
import type { EphemerisProvider, ObserverLocation, RawPosition } from "./provider";
import type { CalculationMode, PlanetTarget } from "@/types/astrology";
import { julianDayFromUtcIso } from "@/lib/astrology/sidereal";

/**
 * Swiss Ephemeris provider — a second, independently-sourced planetary
 * position provider alongside JplHorizonsProvider (never a replacement:
 * JPL stays this app's default, per README §2/§15 — this exists so the two
 * can be compared for the same chart, which is directly useful for a
 * validation tool).
 *
 * Uses the `sweph` npm package, version 2.10.3 — the SAME Swiss Ephemeris C
 * library, at the SAME version, as `pyswisseph` 2.10.03 (pyswisseph is a
 * Python binding over that C library; sweph is a Node-native binding over
 * the identical source). There is no calculation-logic difference between
 * them, only the host-language binding — chosen over spawning a Python
 * subprocess because it needs no second language runtime and deploys
 * anywhere Node does.
 *
 * Runs in SEFLG_MOSEPH mode: Moshier's analytical planetary theory,
 * built into the library, requiring NO external ephemeris data files
 * (sepl_18.se1 etc., normally downloaded separately from Astrodienst).
 * This was a deliberate choice for a zero-config deploy, verified before
 * being made the default here: for this app's Mumbai 1986-01-01 test case,
 * Moshier longitudes matched this app's already-verified live JPL Horizons
 * values (see README §17) to within 0.0001° (sub-arcsecond) for Mars,
 * Neptune, and Pluto — well inside Moshier's documented ~1 arcsecond
 * accuracy for the 8 planets over recent centuries. If higher precision or
 * a wider valid date range is ever needed, swap SEFLG_MOSEPH for
 * SEFLG_SWIEPH and bundle the .se1 files (see Swiss Ephemeris docs) — no
 * other code in this class would need to change.
 *
 * Coverage is intentionally narrower than JPL: Moshier mode covers the Sun,
 * Moon, and the 8 planets only. It has NO asteroid/small-body ephemeris
 * (Chiron, and this app's X/Y/Z test objects, need Swiss Ephemeris's
 * separate .se1 asteroid files, which this zero-config setup doesn't
 * bundle) — requesting one of those throws a clear, honest error rather
 * than fabricating or silently omitting a position. Rahu/Ketu are never
 * requested from any provider — they're formula-derived at the pipeline
 * level (lib/astrology/nodes.ts), identically regardless of which
 * planetary-position provider is selected.
 */

const SWISS_BODY_BY_NAME: Record<string, number> = {
  Sun: sweph.constants.SE_SUN,
  Moon: sweph.constants.SE_MOON,
  Mercury: sweph.constants.SE_MERCURY,
  Venus: sweph.constants.SE_VENUS,
  Mars: sweph.constants.SE_MARS,
  Jupiter: sweph.constants.SE_JUPITER,
  Saturn: sweph.constants.SE_SATURN,
  Uranus: sweph.constants.SE_URANUS,
  Neptune: sweph.constants.SE_NEPTUNE,
  Pluto: sweph.constants.SE_PLUTO,
};

export class SwissEphemerisProvider implements EphemerisProvider {
  readonly name = "Swiss Ephemeris";

  /** The object names this provider can actually compute in Moshier mode. */
  static readonly SUPPORTED_NAMES: readonly string[] = Object.keys(SWISS_BODY_BY_NAME);

  /**
   * Whether this provider covers `target`. Exposed so a composite provider
   * (lib/ephemeris/hybridProvider.ts) can route by capability instead of
   * calling getPosition() and catching the thrown "unsupported_object" —
   * routing on an exception would make a genuine Swiss failure
   * indistinguishable from "not covered here".
   */
  supportsTarget(target: PlanetTarget): boolean {
    return SWISS_BODY_BY_NAME[target.name] !== undefined;
  }

  async getPosition(
    target: PlanetTarget,
    utcDateTime: string,
    mode: CalculationMode,
    observer: ObserverLocation
  ): Promise<RawPosition> {
    const bodyId = SWISS_BODY_BY_NAME[target.name];
    if (bodyId === undefined) {
      throw new Error(
        `unsupported_object: Swiss Ephemeris (this app's zero-config Moshier setup) has no asteroid/small-body ephemeris data for "${target.name}" — it only covers the Sun, Moon, and the 8 major planets. Switch the provider to JPL Horizons for this object.`
      );
    }

    const julianDayUt = julianDayFromUtcIso(utcDateTime);

    let flags = sweph.constants.SEFLG_MOSEPH | sweph.constants.SEFLG_SPEED;
    if (mode === "topocentric") {
      sweph.set_topo(observer.longitude, observer.latitude, observer.elevation ?? 0);
      flags |= sweph.constants.SEFLG_TOPOCTR;
    }

    const result = sweph.calc_ut(julianDayUt, bodyId, flags);
    if (result.flag < 0) {
      throw new Error(
        `Swiss Ephemeris did not return a valid position for "${target.name}". (${result.error || "unknown error"})`
      );
    }

    const [longitude, latitude, distanceAu, speedLon] = result.data;
    const notes: string[] = [
      "SEFLG_MOSEPH (Moshier analytical theory, no external ephemeris data files) — see lib/ephemeris/swissEphemerisProvider.ts for the precision note and JPL cross-check this default is based on.",
    ];
    if (result.error) notes.push(`Swiss Ephemeris message: ${result.error}`);

    return {
      target,
      source: "Swiss Ephemeris (Moshier, apparent ecliptic-of-date)",
      tropicalLongitude: longitude,
      tropicalLatitude: latitude,
      distanceAu,
      speedDegPerDay: speedLon,
      utcDateTime,
      notes,
    };
  }

  async getPositions(
    targets: PlanetTarget[],
    utcDateTime: string,
    mode: CalculationMode,
    observer: ObserverLocation
  ): Promise<RawPosition[]> {
    // Local computation, not a rate-limited external API — safe to run
    // concurrently, unlike JplHorizonsProvider's mandated sequential fetches.
    return Promise.all(targets.map((t) => this.getPosition(t, utcDateTime, mode, observer)));
  }
}
