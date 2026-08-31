import type { EphemerisProvider, ObserverLocation, RawPosition } from "./provider";
import type { CalculationMode, PlanetTarget } from "@/types/astrology";
import { fetchHorizons } from "@/lib/jpl/horizons";
import { normalizeHorizonsObserverResult, HorizonsParseError } from "@/lib/jpl/parser";
import { verifySmallBodyDesignation } from "@/lib/jpl/lookup";

/**
 * The real, default, production ephemeris provider. Calls the actual
 * NASA/JPL Horizons API — no fabricated data path exists in this class.
 *
 * Requests are made ONE AT A TIME (see getPositions), per JPL's documented
 * fair-use policy. Motion (Direct/Retrograde) is determined by a second,
 * sequential fetch 1 day later and taking the finite-difference longitude
 * rate — Horizons' OBSERVER ephemeris does not return an ecliptic-longitude
 * rate directly, so this two-sample approach is the most direct way to get
 * a real (not guessed) motion value without switching to VECTORS.
 */
export class JplHorizonsProvider implements EphemerisProvider {
  readonly name = "NASA/JPL Horizons";

  async getPosition(
    target: PlanetTarget,
    utcDateTime: string,
    mode: CalculationMode,
    observer: ObserverLocation
  ): Promise<RawPosition> {
    const center = this.buildCenter(mode, observer);
    const isSmallBody = target.type === "small-body";
    const notes: string[] = [];

    // Per the integration spec §5/§21: verify a small-body designation
    // actually resolves to exactly one known JPL object BEFORE requesting a
    // position for it. Never silently substitute or guess — an unresolved
    // or ambiguous designation is a hard failure, not a fallback.
    if (isSmallBody) {
      const lookup = await verifySmallBodyDesignation(target.designation);
      if (lookup.status === "unsupported_object") {
        throw new Error(
          `unsupported_object: JPL Horizons could not resolve small-body designation "${target.designation}" (${lookup.error}). Refusing to guess a position for an unverified object.`
        );
      }
      if (lookup.status === "ambiguous") {
        throw new Error(
          `unsupported_object: designation "${target.designation}" is ambiguous in JPL Horizons (${lookup.matches.length} matches: ${lookup.matches.map((m) => m.name).join("; ")}). Refusing to guess which object is intended.`
        );
      }
      notes.push(
        `JPL identity verified via horizons_lookup.api: "${lookup.match.name}" (designation ${lookup.match.pdes}, SPK-ID ${lookup.match.spkid}, type: ${lookup.match.type}).`
      );
    }

    const primary = await fetchHorizons({
      designation: target.designation,
      isSmallBody,
      utcDateTime,
      center: center.center,
      siteCoord: center.siteCoord,
      ephemType: "OBSERVER",
    });

    if (!primary.ok) {
      throw new Error(
        `JPL Horizons did not return a valid position for "${target.name}". (${primary.error ?? "unknown error"})`
      );
    }

    let normalized;
    try {
      normalized = normalizeHorizonsObserverResult(primary, target.designation);
    } catch (e) {
      if (e instanceof HorizonsParseError) {
        throw new Error(`JPL Horizons did not return a valid position for "${target.name}". (${e.message})`);
      }
      throw e;
    }

    // Second sample, 1 day later, for a real finite-difference motion value.
    let speedDegPerDay: number | null = null;
    try {
      const nextDay = new Date(new Date(utcDateTime).getTime() + 86_400_000).toISOString();
      const secondary = await fetchHorizons({
        designation: target.designation,
        isSmallBody,
        utcDateTime: nextDay,
        center: center.center,
        siteCoord: center.siteCoord,
        ephemType: "OBSERVER",
      });
      if (secondary.ok) {
        const normalized2 = normalizeHorizonsObserverResult(secondary, target.designation);
        let delta = normalized2.obsEcLon - normalized.obsEcLon;
        if (delta > 180) delta -= 360;
        if (delta < -180) delta += 360;
        speedDegPerDay = delta; // degrees per day, already
      } else {
        notes.push(`Motion could not be determined: second Horizons sample failed (${secondary.error}).`);
      }
    } catch (e) {
      notes.push(`Motion could not be determined: ${e instanceof Error ? e.message : String(e)}`);
    }

    return {
      target,
      source: "NASA/JPL Horizons (OBSERVER, apparent ecliptic-of-date)",
      tropicalLongitude: normalized.obsEcLon,
      tropicalLatitude: normalized.obsEcLat,
      distanceAu: null,
      speedDegPerDay,
      utcDateTime,
      requestUrl: primary.requestUrl,
      rawResponse: primary.rawText,
      notes,
    };
  }

  async getPositions(
    targets: PlanetTarget[],
    utcDateTime: string,
    mode: CalculationMode,
    observer: ObserverLocation
  ): Promise<RawPosition[]> {
    // Sequential, not Promise.all — JPL fair-use policy asks for one
    // request in flight at a time.
    const results: RawPosition[] = [];
    for (const target of targets) {
      const pos = await this.getPosition(target, utcDateTime, mode, observer);
      results.push(pos);
    }
    return results;
  }

  private buildCenter(
    mode: CalculationMode,
    observer: ObserverLocation
  ): { center: string; siteCoord?: string } {
    if (mode === "topocentric") {
      const elevKm = (observer.elevation ?? 0) / 1000;
      return {
        center: "coord@399",
        siteCoord: `${observer.longitude},${observer.latitude},${elevKm}`,
      };
    }
    return { center: "500@399" }; // Earth geocenter
  }
}
