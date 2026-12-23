import { describe, expect, it } from "vitest";
import { HeldSmallBodyProvider, type HeldStore } from "@/lib/ephemeris/heldSmallBodyProvider";
import type { EphemerisProvider, RawPosition } from "@/lib/ephemeris/provider";
import { CHIRON, MINOR_BODIES, STANDARD_PLANETS } from "@/lib/jpl/targets";
import type { CalculationMode } from "@/types/astrology";

const observer = { latitude: 19, longitude: 72 };
const MIN = 60_000;

function setup(options: { firstWaitMs?: number } = {}) {
  const calls: string[] = [];
  let fail = false;
  let clock = 0;
  let gate: Promise<void> | null = null;
  let open = () => {};
  let running = 0;
  let peak = 0;
  const inner: EphemerisProvider = {
    name: "fake",
    async getPosition(target, utcDateTime) {
      calls.push(target.name);
      const n = calls.length;
      peak = Math.max(peak, ++running);
      await gate;
      await Promise.resolve();
      running--;
      if (fail) throw new Error("parse failure");
      return {
        target,
        source: "Horizons",
        tropicalLongitude: n,
        tropicalLatitude: null,
        distanceAu: null,
        speedDegPerDay: null,
        utcDateTime,
      } satisfies RawPosition;
    },
    async getPositions() {
      return [];
    },
  };
  const store: HeldStore = new Map();
  const make = () => new HeldSmallBodyProvider(inner, store, () => clock, options);
  const get = (
    target = CHIRON,
    { at = clock, mode = "geocentric" as CalculationMode, place = observer, provider = make() } = {}
  ) => provider.getPosition(target, new Date(at).toISOString(), mode, place);
  return {
    calls,
    get,
    make,
    store,
    tick: (ms: number) => (clock += ms),
    setFail: (v: boolean) => (fail = v),
    /** Makes Horizons hang until `release` is called. */
    hang: () => (gate = new Promise<void>((r) => (open = r))),
    release: () => {
      gate = null;
      open();
    },
    settle: () => make().settled(),
    peak: () => peak,
  };
}

describe("HeldSmallBodyProvider", () => {
  it("holds a small body for 10 minutes, labelled with the time it was fetched for", async () => {
    const t = setup();
    const first = await t.get();
    t.tick(9 * MIN);
    const held = await t.get();
    expect(t.calls).toHaveLength(1);
    expect(held.tropicalLongitude).toBe(first.tropicalLongitude);
    expect(held.utcDateTime).toBe(first.utcDateTime);
    expect(held.source).toContain("held from 1970-01-01 00:00:00 UTC");
    expect(first.source).toBe("Horizons");
  });

  it("returns the last value at once after 10 minutes and refreshes in the background", async () => {
    const t = setup();
    const first = await t.get();
    t.tick(10 * MIN);
    t.hang();
    const stale = await t.get();
    expect(stale.tropicalLongitude).toBe(first.tropicalLongitude);
    expect(stale.source).toContain("held from");
    t.release();
    await t.settle();
    expect(t.calls).toHaveLength(2);
    expect((await t.get()).tropicalLongitude).toBe(2);
  });

  it("does not hold planets", async () => {
    const t = setup();
    await t.get(STANDARD_PLANETS[0]);
    await t.get(STANDARD_PLANETS[0]);
    expect(t.calls).toHaveLength(2);
  });

  it("shares one request between concurrent callers", async () => {
    const t = setup();
    await Promise.all([t.get(), t.get()]);
    expect(t.calls).toHaveLength(1);
  });

  it("asks Horizons for one body at a time", async () => {
    const t = setup();
    await Promise.all([CHIRON, ...MINOR_BODIES].map((b) => t.get(b)));
    await t.settle();
    expect(t.calls).toHaveLength(4);
    expect(t.peak()).toBe(1);
  });

  it("keeps the last value when a refresh fails, and waits 10 minutes to retry", async () => {
    const t = setup();
    const first = await t.get();
    t.tick(10 * MIN);
    t.setFail(true);
    await t.get();
    await t.settle();
    t.tick(MIN);
    const held = await t.get();
    await t.settle();
    expect(held.tropicalLongitude).toBe(first.tropicalLongitude);
    expect(held.source).toContain("held from");
    expect(t.calls).toHaveLength(2);
  });

  it("retries a failed first fetch after about a minute, not before", async () => {
    const t = setup();
    t.setFail(true);
    await expect(t.get()).rejects.toThrow("parse failure");
    t.tick(MIN / 2);
    await expect(t.get()).rejects.toThrow("parse failure");
    expect(t.calls).toHaveLength(1);
    t.setFail(false);
    t.tick(MIN / 2);
    await expect(t.get()).resolves.toMatchObject({ tropicalLongitude: 2 });
  });

  it("gives up waiting for a first fetch, reports not yet available, and keeps fetching", async () => {
    const t = setup({ firstWaitMs: 200 });
    t.hang();
    const provider = t.make();
    const started = Date.now();
    for (const body of [CHIRON, ...MINOR_BODIES]) {
      await expect(t.get(body, { provider })).rejects.toThrow("not yet available");
    }
    // One limit for the whole request, not one per body.
    expect(Date.now() - started).toBeLessThan(400);
    t.release();
    await t.settle();
    expect(t.calls).toHaveLength(4);
    await expect(t.get()).resolves.toMatchObject({ source: "Horizons" });
  });

  it("does not hold a date that is not now", async () => {
    const t = setup();
    await t.get(CHIRON, { at: -30 * 24 * 60 * MIN });
    const other = await t.get(CHIRON, { at: -30 * 24 * 60 * MIN });
    expect(t.calls).toHaveLength(2);
    expect(other.source).toBe("Horizons");
    expect(t.store.size).toBe(0);
  });

  it("shares a geocentric value between places, but not a topocentric one", async () => {
    const t = setup();
    const elsewhere = { latitude: 28, longitude: 77 };
    await t.get();
    await t.get(CHIRON, { place: elsewhere });
    expect(t.calls).toHaveLength(1);
    await t.get(CHIRON, { mode: "topocentric" });
    await t.get(CHIRON, { mode: "topocentric", place: elsewhere });
    expect(t.calls).toHaveLength(3);
  });

  it("keeps the store bounded", async () => {
    const t = setup();
    for (let i = 0; i < 150; i++) {
      await t.get(CHIRON, { mode: "topocentric", place: { latitude: 0, longitude: i } });
    }
    expect(t.store.size).toBe(100);
  });
});
