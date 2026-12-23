import type { EphemerisProvider, ObserverLocation, RawPosition } from "./provider";
import type { CalculationMode, PlanetTarget } from "@/types/astrology";

const HOLD_MS = 10 * 60 * 1000;
/** Wait before asking again for a body that has never been fetched successfully. */
const RETRY_MS = 60 * 1000;
/** A request this close to the present is a live tick; any other date is not held. */
const NOW_WINDOW_MS = 5 * 60 * 1000;
/** How long one chart waits, in all, for bodies that have no earlier value. */
const FIRST_WAIT_MS = 4000;
const MAX_ENTRIES = 100;

interface HeldEntry {
  /** When the last fetch finished. */
  fetchedAt: number;
  /** The fetch queued or running now, if any. */
  pending?: Promise<void>;
  /** The last request that succeeded, shown while a refresh runs or after it fails. */
  lastGood?: RawPosition;
  /** Why there is no value, if the only fetch so far failed. */
  error?: unknown;
}

export type HeldStore = Map<string, HeldEntry>;

const liveStore: HeldStore = new Map();

/** The end of each store's fetch queue: JPL asks for one Horizons request at a time. */
const queues = new WeakMap<HeldStore, Promise<void>>();

/**
 * For live charts only. Small bodies come from JPL Horizons over the network,
 * so each one is asked for at most once per 10 minutes, one at a time, in the
 * background; meanwhile the last value is returned at once, labelled with the
 * time it was calculated for. A body with no value yet is waited for only
 * briefly. Planets, and dates that are not now, pass straight through.
 * Make one instance per chart request.
 */
export class HeldSmallBodyProvider implements EphemerisProvider {
  readonly name: string;
  private deadline?: number;

  constructor(
    private inner: EphemerisProvider,
    private store: HeldStore = liveStore,
    private now: () => number = Date.now,
    private options: { firstWaitMs?: number } = {}
  ) {
    this.name = inner.name;
  }

  async getPosition(
    target: PlanetTarget,
    utcDateTime: string,
    mode: CalculationMode,
    observer: ObserverLocation
  ): Promise<RawPosition> {
    if (target.type !== "small-body" || Math.abs(Date.parse(utcDateTime) - this.now()) > NOW_WINDOW_MS) {
      return this.inner.getPosition(target, utcDateTime, mode, observer);
    }

    const place = mode === "topocentric" ? [observer.latitude, observer.longitude, observer.elevation ?? 0] : [];
    const key = [this.name, target.designation, mode, ...place].join("|");
    let entry = this.store.get(key);
    if (!entry) {
      // A Map keeps insertion order, so the first key is the oldest.
      if (this.store.size >= MAX_ENTRIES) this.store.delete(this.store.keys().next().value!);
      entry = { fetchedAt: -Infinity };
      this.store.set(key, entry);
    }

    const holdFor = entry.lastGood ? HOLD_MS : RETRY_MS;
    if (!entry.pending && this.now() - entry.fetchedAt >= holdFor) {
      this.enqueue(entry, () => this.inner.getPosition(target, utcDateTime, mode, observer));
    }

    if (!entry.lastGood && entry.pending) await this.waitForFirst(entry.pending);

    const value = entry.lastGood;
    if (!value) {
      if (!entry.pending) throw entry.error;
      throw new Error("not yet available: still being fetched from JPL Horizons; a later live update will show it.");
    }
    if (value.utcDateTime === utcDateTime) return value;

    const heldFrom = `held from ${value.utcDateTime.slice(0, 19).replace("T", " ")} UTC`;
    return {
      ...value,
      source: `${value.source} — ${heldFrom}`,
      notes: [...(value.notes ?? []), `Small-body position ${heldFrom}; refreshed at most every 10 minutes while live.`],
    };
  }

  private enqueue(entry: HeldEntry, fetchPosition: () => Promise<RawPosition>): void {
    const run = (queues.get(this.store) ?? Promise.resolve())
      .then(fetchPosition)
      .then(
        (value) => {
          entry.lastGood = value;
          entry.error = undefined;
        },
        (e) => {
          entry.error = e;
        }
      )
      .then(() => {
        entry.fetchedAt = this.now();
        entry.pending = undefined;
      });
    entry.pending = run;
    queues.set(this.store, run);
  }

  private async waitForFirst(pending: Promise<void>): Promise<void> {
    this.deadline ??= Date.now() + (this.options.firstWaitMs ?? FIRST_WAIT_MS);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, Math.max(0, this.deadline! - Date.now()));
    });
    await Promise.race([pending, timeout]);
    clearTimeout(timer);
  }

  /** Resolves when the fetches queued so far have finished. */
  settled(): Promise<void> {
    return queues.get(this.store) ?? Promise.resolve();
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
