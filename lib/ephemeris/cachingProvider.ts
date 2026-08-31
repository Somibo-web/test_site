import type { EphemerisProvider, ObserverLocation, RawPosition } from "./provider";
import type { CalculationMode, PlanetTarget } from "@/types/astrology";

interface CacheEntry {
  value: RawPosition;
  expiresAt: number;
}

/**
 * Server-side in-memory cache, decorating any EphemerisProvider. Per spec
 * section 23: deterministic cache key = target + UTC time + observer mode +
 * coordinates + options, TTL-bounded so we don't re-request the same exact
 * position repeatedly and stay within JPL's fair-use expectations.
 *
 * In-memory only (resets on server restart) — sufficient for this
 * validation tool; swap for Redis/etc. if this becomes a persistent
 * production service.
 */
export class CachingEphemerisProvider implements EphemerisProvider {
  readonly name: string;
  private cache = new Map<string, CacheEntry>();
  private ttlMs: number;

  constructor(private inner: EphemerisProvider, ttlMs: number = 10 * 60 * 1000) {
    this.name = inner.name;
    this.ttlMs = ttlMs;
  }

  private key(target: PlanetTarget, utcDateTime: string, mode: CalculationMode, observer: ObserverLocation): string {
    return [target.designation, target.type, utcDateTime, mode, observer.latitude, observer.longitude, observer.elevation ?? 0].join(
      "|"
    );
  }

  async getPosition(
    target: PlanetTarget,
    utcDateTime: string,
    mode: CalculationMode,
    observer: ObserverLocation
  ): Promise<RawPosition> {
    const cacheKey = this.key(target, utcDateTime, mode, observer);
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return { ...cached.value, notes: [...(cached.value.notes ?? []), "Served from server-side cache."] };
    }
    const value = await this.inner.getPosition(target, utcDateTime, mode, observer);
    this.cache.set(cacheKey, { value, expiresAt: Date.now() + this.ttlMs });
    return value;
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
}
