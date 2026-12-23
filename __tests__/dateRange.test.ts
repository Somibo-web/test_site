import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { POST as calculate } from "@/app/api/kundli/calculate/route";
import { POST as transit } from "@/app/api/kundli/transit/route";

const post = (handler: (request: NextRequest) => Promise<Response>, body: unknown) =>
  handler(new NextRequest("http://localhost/api", { method: "POST", body: JSON.stringify(body) }));

const place = { timezone: "Asia/Kolkata", latitude: 19.076, longitude: 72.8777, selectedTargets: ["Sun", "Moon", "Rahu"] };
const birth = (birthDate: string) => ({ ...place, birthDate, birthTime: "04:06:00" });

async function natal() {
  const data = await (await post(calculate, birth("1986-01-01"))).json();
  return { natalAscendant: data.ascendant, natalCuspsSidereal: data.cusps.map((c: { siderealLongitude: number }) => c.siderealLongitude) };
}

const BAD = ["1700-06-01", "1849-12-31", "2150-01-01", "2400-06-01", "2026-02-31", "2025-02-29", "2026-13-01", "2026-00-10"];

describe("dates the ephemeris cannot serve", () => {
  it.each(BAD)("calculate answers 400 with the supported range for %s, Rahu selected", async (date) => {
    const res = await post(calculate, birth(date));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/1850-01-01 to 2149-12-31/);
  });

  it.each(BAD)("transit answers 400 with the supported range for %s, Rahu selected", async (date) => {
    const res = await post(transit, { ...place, ...(await natal()), transitDate: date, transitTime: "04:06:00" });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/1850-01-01 to 2149-12-31/);
  });

  it.each(["1850-01-01", "2149-12-31", "2024-02-29"])("calculate accepts %s", async (date) => {
    const res = await post(calculate, birth(date));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.warnings.filter((w: string) => !w.startsWith("Ashtakavarga"))).toEqual([]);
    expect(data.planets.map((p: { name: string }) => p.name)).toContain("Rahu");
  });
});
