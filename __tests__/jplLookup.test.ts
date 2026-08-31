import { describe, it, expect, vi, afterEach } from "vitest";
import { verifySmallBodyDesignation } from "@/lib/jpl/lookup";

/**
 * Tests for the horizons_lookup.api client (spec §5: verify identity before
 * calculating a position). Uses REAL captured response fixtures — retrieved
 * live via browser automation during development, since this sandboxed test
 * environment cannot reach ssd.jpl.nasa.gov directly — with global fetch
 * mocked so these tests don't depend on live network access (spec §24).
 */

const REAL_RESOLVED_FIXTURE = JSON.stringify({
  signature: { source: "NASA/JPL Horizons Lookup API", version: "1.1" },
  result: [
    {
      type: "asteroid (integrated barycenter)",
      alias: ["50397496", "3397473", "2523620", "K07RS3H"],
      pdes: "2007 RH283",
      spkid: "20523620",
      name: "523620 (2007 RH283)",
    },
  ],
  count: 1,
});

const NOT_FOUND_FIXTURE = JSON.stringify({
  signature: { source: "NASA/JPL Horizons Lookup API", version: "1.1" },
  result: [],
  count: 0,
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("verifySmallBodyDesignation", () => {
  it("resolves a known designation to exactly one match (real captured fixture)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(JSON.parse(REAL_RESOLVED_FIXTURE)),
      })
    );
    const result = await verifySmallBodyDesignation("2007 RH283");
    expect(result.status).toBe("resolved");
    if (result.status === "resolved") {
      expect(result.match.name).toBe("523620 (2007 RH283)");
      expect(result.match.spkid).toBe("20523620");
    }
  });

  it("reports unsupported_object for a designation JPL has zero matches for — never guesses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(JSON.parse(NOT_FOUND_FIXTURE)),
      })
    );
    const result = await verifySmallBodyDesignation("not a real designation");
    expect(result.status).toBe("unsupported_object");
  });

  it("reports unsupported_object (not a thrown crash) on HTTP failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 503, json: () => Promise.resolve({}) })
    );
    const result = await verifySmallBodyDesignation("2007 RH283");
    expect(result.status).toBe("unsupported_object");
  });
});
