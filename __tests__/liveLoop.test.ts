import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startLiveLoop } from "@/lib/live/liveLoop";

describe("startLiveLoop", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("runs at once, then every 30 s measured from the start of each run", async () => {
    const starts: number[] = [];
    const t0 = Date.now();
    const stop = startLiveLoop(async () => {
      starts.push(Date.now() - t0);
      await new Promise((r) => setTimeout(r, 5000));
    }, 30_000);
    await vi.advanceTimersByTimeAsync(65_000);
    expect(starts).toEqual([0, 30_000, 60_000]);
    stop();
  });

  it("never overlaps runs that take longer than the interval", async () => {
    let active = 0;
    let most = 0;
    let runs = 0;
    const stop = startLiveLoop(async () => {
      runs++;
      most = Math.max(most, ++active);
      await new Promise((r) => setTimeout(r, 70_000));
      active--;
    }, 30_000);
    await vi.advanceTimersByTimeAsync(150_000);
    expect(most).toBe(1);
    expect(runs).toBe(3);
    stop();
  });

  it("aborts the run in flight and schedules nothing more once stopped", async () => {
    let runs = 0;
    let signal: AbortSignal | undefined;
    const stop = startLiveLoop(async (s) => {
      runs++;
      signal = s;
      await new Promise((r) => setTimeout(r, 1000));
    }, 30_000);
    stop();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(signal?.aborted).toBe(true);
    expect(runs).toBe(1);
  });

  it("keeps going after a run fails", async () => {
    let runs = 0;
    const stop = startLiveLoop(async () => {
      runs++;
      throw new Error("boom");
    }, 30_000);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(runs).toBe(2);
    stop();
  });
});
