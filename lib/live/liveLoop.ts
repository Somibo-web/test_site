/**
 * Runs `run` at once, then again `intervalMs` after the previous run STARTED —
 * or as soon as it finishes, if it took longer. The next run is only scheduled
 * once the current one has settled, so runs never overlap. Returns `stop`,
 * which aborts the run in flight and cancels the next one.
 */
export function startLiveLoop(run: (signal: AbortSignal) => Promise<void>, intervalMs: number): () => void {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function tick() {
    const startedAt = Date.now();
    try {
      await run(controller.signal);
    } catch {
      // `run` reports its own errors; a failed tick must not end the loop.
    }
    if (controller.signal.aborted) return;
    timer = setTimeout(tick, Math.max(0, intervalMs - (Date.now() - startedAt)));
  }

  void tick();

  return () => {
    controller.abort();
    clearTimeout(timer);
  };
}
