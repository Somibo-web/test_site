import type { CalculationMode, PlanetTarget } from "@/types/astrology";

export interface ObserverLocation {
  latitude: number;
  longitude: number;
  elevation?: number; // meters
}

export interface RawPosition {
  target: PlanetTarget;
  source: string; // human-readable provider name, shown in the UI as-is
  tropicalLongitude: number; // degrees, ecliptic-of-date
  tropicalLatitude: number | null;
  distanceAu: number | null;
  speedDegPerDay: number | null; // null if motion could not be determined
  utcDateTime: string;
  requestUrl?: string;
  rawResponse?: string;
  notes?: string[];
}

/**
 * Provider-independent interface (spec section 25). Implementations:
 *  - JplHorizonsProvider — the real, default, production provider.
 *  - MockEphemerisProvider — clearly-labeled demo data for UI development
 *    ONLY, never used unless explicitly selected.
 * A SwissEphemerisProvider or MpcProvider could be added later without
 * touching any caller of this interface.
 */
export interface EphemerisProvider {
  readonly name: string;

  getPosition(
    target: PlanetTarget,
    utcDateTime: string,
    mode: CalculationMode,
    observer: ObserverLocation
  ): Promise<RawPosition>;

  getPositions(
    targets: PlanetTarget[],
    utcDateTime: string,
    mode: CalculationMode,
    observer: ObserverLocation
  ): Promise<RawPosition[]>;
}
