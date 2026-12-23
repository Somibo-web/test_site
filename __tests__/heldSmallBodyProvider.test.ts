import { describe, expect, it } from "vitest";
import { HeldSmallBodyProvider, type HeldStore } from "@/lib/ephemeris/heldSmallBodyProvider";
import type { EphemerisProvider, RawPosition } from "@/lib/ephemeris/provider";
import { CHIRON, STANDARD_PLANETS } from "@/lib/jpl/targets";

const observer = { latitude: 19, longitude: 72 };
const MIN = 60_000;

function setup() {
  const calls: string[] = [];
  let fail = false;
  let clock = 0;
  const inner: EphemerisProvider = {
    name: "fake",
    async getPosition(target, utcDateTime) {
      calls.push(target.name);
      if (fail) throw new Error("parse failure");
      return {
        target,
        source: "Horizons",
        tropicalLongitude: calls.length,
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
  const get = (target = CHIRON, at = clock) =>
    new HeldSmallBodyProvider(inner, store, () => clock).getPosition(
      target,
      new Date(at).toISOString(),
      "geocentric",
      observer
    );
  return { calls, get, tick: (ms: number) => (clock += ms), setFail: (v: boolean) => (fail = v) };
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

  it("fetches again after 10 minutes", async () => {
    const t = setup();
    await t.get();
    t.tick(10 * MIN);
    await t.get();
    expect(t.calls).toHaveLength(2);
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

  it("keeps the last value when a refresh fails, and waits 10 minutes to retry", async () => {
    const t = setup();
    const first = await t.get();
    t.tick(10 * MIN);
    t.setFail(true);
    const held = await t.get();
    expect(held.tropicalLongitude).toBe(first.tropicalLongitude);
    expect(held.source).toContain("held from");
    t.tick(MIN);
    await t.get();
    expect(t.calls).toHaveLength(2);
  });

  it("does not retry a failed first fetch within 10 minutes", async () => {
    const t = setup();
    t.setFail(true);
    await expect(t.get()).rejects.toThrow("parse failure");
    t.tick(MIN);
    await expect(t.get()).rejects.toThrow("parse failure");
    expect(t.calls).toHaveLength(1);
  });
});
