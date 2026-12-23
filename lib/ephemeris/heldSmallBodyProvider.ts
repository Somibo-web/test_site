import type { EphemerisProvider, ObserverLocation, RawPosition } from "./provider";
import type { CalculationMode, PlanetTarget } from "@/types/astrology";

const HOLD_MS = 10 * 60 * 1000;

interface HeldEntry {
  fetchedAt: number;
  request: Promise<RawPosition>;
  /** The last request that succeeded, shown if a later refresh fails. */
  lastGood?: RawPosition;
}

export type HeldStore = Map<string, HeldEntry>;

const liveStore: HeldStore = new Map();

/**
 * For live charts only. Small bodies come from JPL Horizons over the network,
 * so each one is asked for at most once per 10 minutes; in between, the last
 * value is returned, labelled with the time it was calculated for. A failed
 * request counts too, so a failing Horizons is not retried on every tick.
 * Everything else passes straight through.
 */
export class HeldSmallBodyProvider implements EphemerisProvider {
  readonly name: string;

  constructor(
    private inner: EphemerisProvider,
    private store: HeldStore = liveStore,
    private now: () => number = Date.now
  ) {
    this.name = inner.name;
  }

  async getPosition(
    target: PlanetTarget,
    utcDateTime: string,
    mode: CalculationMode,
    observer: ObserverLocation
  ): Promise<RawPosition> {
    if (target.type !== "small-body") {
      return this.inner.getPosition(target, utcDateTime, mode, observer);
    }

    const key = [this.name, target.designation, mode, observer.latitude, observer.longitude, observer.elevation ?? 0].join("|");
    let entry = this.store.get(key);
    if (!entry || this.now() - entry.fetchedAt >= HOLD_MS) {
      const next: HeldEntry = {
        fetchedAt: this.now(),
        request: this.inner.getPosition(target, utcDateTime, mode, observer),
        lastGood: entry?.lastGood,
      };
      next.request.then(
        (value) => (next.lastGood = value),
        () => {}
      );
      this.store.set(key, next);
      entry = next;
    }

    let value: RawPosition;
    try {
      value = await entry.request;
    } catch (e) {
      if (!entry.lastGood) throw e;
      value = entry.lastGood;
    }
    if (value.utcDateTime === utcDateTime) return value;

    const heldFrom = `held from ${value.utcDateTime.slice(0, 19).replace("T", " ")} UTC`;
    return {
      ...value,
      source: `${value.source} — ${heldFrom}`,
      notes: [...(value.notes ?? []), `Small-body position ${heldFrom}; refreshed at most every 10 minutes while live.`],
    };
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
