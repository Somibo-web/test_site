import { describe, expect, it } from "vitest";
import { runKundliPipeline } from "@/lib/kundli/pipeline";
import { getEphemerisProvider } from "@/lib/ephemeris";

describe("text shown with a result", () => {
  it("dates the correction, names the latitude and does not mention the old app", async () => {
    const result = await runKundliPipeline({
      provider: getEphemerisProvider("de"),
      birthDetails: {
        birthDate: "1986-01-01",
        birthTime: "04:06:00",
        timezone: "Asia/Kolkata",
        latitude: 19.076,
        longitude: 72.8777,
        calculationMode: "geocentric",
      },
      selectedTargetNames: ["Sun", "Moon"],
    });
    expect(result.ayanamsa.method).toContain("on 1990-07-07");
    expect(result.cuspMethod).toContain("latitude = geocentric");
    expect(JSON.stringify(result.panchang)).not.toMatch(/old (app|site)/i);
  });
});
