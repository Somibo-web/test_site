import type { EphemerisProvider, ObserverLocation, RawPosition } from "./provider";
import { apparentEcliptic, loadEphemeris, NAIF_TARGETS, type BodyName } from "@/lib/astronomy/apparent";
import { julianDayFromUtcIso } from "@/lib/astrology/sidereal";
import type { CalculationMode, PlanetTarget } from "@/types/astrology";

/**
 * Sun, Moon and Mercury to Pluto, calculated locally from NASA JPL's DE440s.
 * Mars to Pluto are the positions of their system barycentres.
 */
export class DeEphemerisProvider implements EphemerisProvider {
  readonly name = "NASA/JPL DE440";

  constructor() {
    loadEphemeris();
  }

  /** Exposed so a composite provider can route by capability. */
  supportsTarget(target: PlanetTarget): boolean {
    return Object.hasOwn(NAIF_TARGETS, target.name);
  }

  async getPosition(
    target: PlanetTarget,
    utcDateTime: string,
    mode: CalculationMode,
    observer: ObserverLocation
  ): Promise<RawPosition> {
    if (!this.supportsTarget(target)) {
      throw new Error(
        `unsupported_object: DE440 covers the Sun, Moon and Mercury to Pluto, not "${target.name}".`
      );
    }
    const position = apparentEcliptic(
      target.name as BodyName,
      julianDayFromUtcIso(utcDateTime),
      mode === "topocentric" ? observer : undefined
    );
    return {
      target,
      source: "NASA/JPL DE440 (apparent ecliptic-of-date)",
      tropicalLongitude: position.longitude,
      tropicalLatitude: position.latitude,
      distanceAu: position.distanceAu,
      speedDegPerDay: position.speedDegPerDay,
      utcDateTime,
    };
  }

  async getPositions(
    targets: PlanetTarget[],
    utcDateTime: string,
    mode: CalculationMode,
    observer: ObserverLocation
  ): Promise<RawPosition[]> {
    return Promise.all(targets.map((t) => this.getPosition(t, utcDateTime, mode, observer)));
  }
}
