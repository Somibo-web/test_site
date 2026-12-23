import { describe, it, expect } from "vitest";
import { runKundliPipeline } from "@/lib/kundli/pipeline";
import { runTransitPipeline } from "@/lib/kundli/transitPipeline";
import { DeEphemerisProvider } from "@/lib/ephemeris/deProvider";
import { krishnamurtiAyanamsa, julianDayFromUtcIso, normalizeDegrees } from "@/lib/astrology/sidereal";
import { trueNodeLongitude, trueNodeSpeedDegPerDay } from "@/lib/astrology/nodes";
import type { BirthDetails, PlanetResult } from "@/types/astrology";
import baseline from "./fixtures/bizpandit-baseline.json";

/**
 * BizPandit's KP conventions, against rows recorded from the engine
 * vedic-astro-api uses (see the fixture's "source" text).
 */

/** a − b in arcseconds, across 0°/360°. */
const arcsec = (a: number, b: number) => (((a - b + 540) % 360) - 180) * 3600;

const largest = <T>(rows: T[], difference: (row: T) => number) =>
  rows.reduce((worst, row) => Math.max(worst, Math.abs(difference(row))), 0);

const MUMBAI: BirthDetails = {
  birthDate: "1986-01-01",
  birthTime: "04:06:00",
  timezone: "Asia/Kolkata",
  latitude: 19.076,
  longitude: 72.8777,
  calculationMode: "geocentric",
};

describe("KP ayanamsa", () => {
  it("is within 1″ of every row", () => {
    expect(baseline.ayanamsa.length).toBe(100);
    const worst = largest(baseline.ayanamsa, (row) => (krishnamurtiAyanamsa(row.jdUt) - row.value) * 3600);
    console.log(`ayanamsa: largest difference ${worst.toFixed(4)}″`);
    expect(worst).toBeLessThan(1);
  });
});

describe("true node", () => {
  it("is within 60″ of every row, with its speed", () => {
    expect(baseline.nodes.length).toBe(500);
    const longitude = largest(baseline.nodes, (row) => arcsec(trueNodeLongitude(row.jdUt), row.lon));
    const speed = largest(baseline.nodes, (row) => trueNodeSpeedDegPerDay(row.jdUt) - row.speed);
    console.log(`node: largest difference ${longitude.toFixed(3)}″, speed ${speed.toExponential(2)}°/day`);
    expect(longitude).toBeLessThan(60);
    // The speed gap is the reference's Moon theory (Moshier) against DE440: it
    // is the same whatever step either speed is measured over.
    expect(speed).toBeLessThan(0.015);
  });
});

describe("ascendant and Placidus cusps", () => {
  // From 2050 the reference engine works out sidereal time with a long-term
  // formula that steps about 2″ away from the IAU one. This app keeps the IAU
  // formula, so those rows have their own limit.
  it("are within 1″ of every row before 2050 and 3.5″ after, run through the pipeline", async () => {
    expect(baseline.cusps.length).toBe(200);
    const provider = new DeEphemerisProvider();
    const worst = { before2050: { ascendant: 0, cusps: 0 }, from2050: { ascendant: 0, cusps: 0 } };
    for (const row of baseline.cusps) {
      const got = await runKundliPipeline({
        provider,
        birthDetails: {
          birthDate: row.utc.slice(0, 10),
          birthTime: row.utc.slice(11, 19),
          timezone: "UTC",
          latitude: row.lat,
          longitude: row.lon,
          calculationMode: "geocentric",
        },
        selectedTargetNames: [],
      });
      const era = worst[row.utc < "2050" ? "before2050" : "from2050"];
      era.ascendant = Math.max(era.ascendant, Math.abs(arcsec(got.ascendant.siderealLongitude, row.siderealAscendant)));
      expect(got.cusps.length).toBe(12);
      era.cusps = Math.max(era.cusps, largest(got.cusps, (c) => arcsec(c.siderealLongitude, row.cusps[c.house - 1])));
    }
    console.log(`ascendant and cusps, arcseconds: ${JSON.stringify(worst)}`);
    expect(worst.before2050.ascendant).toBeLessThan(1);
    expect(worst.before2050.cusps).toBeLessThan(1);
    expect(worst.from2050.ascendant).toBeLessThan(3.5);
    expect(worst.from2050.cusps).toBeLessThan(3.5);
  }, 120_000);
});

describe("pipeline defaults", () => {
  const provider = new DeEphemerisProvider();

  function expectTrueNodes(planets: PlanetResult[], utc: string) {
    const jd = julianDayFromUtcIso(utc);
    const rahu = planets.find((p) => p.name === "Rahu")!;
    const ketu = planets.find((p) => p.name === "Ketu")!;
    expect(rahu.rawLongitude).toBeCloseTo(trueNodeLongitude(jd), 9);
    expect(ketu.rawLongitude).toBeCloseTo(normalizeDegrees(rahu.rawLongitude + 180), 9);
    expect(rahu.speedDegPerDay).toBe(trueNodeSpeedDegPerDay(jd));
    expect(ketu.speedDegPerDay).toBe(rahu.speedDegPerDay);
    expect(rahu.source).toContain("True Node");
    expect(rahu.siderealLongitude).toBeCloseTo(normalizeDegrees(rahu.rawLongitude - krishnamurtiAyanamsa(jd)), 9);
  }

  it("uses the KP ayanamsa and true nodes for a birth chart and a transit", async () => {
    const natal = await runKundliPipeline({ provider, birthDetails: MUMBAI, selectedTargetNames: ["Rahu", "Ketu"] });
    expect(natal.ayanamsa.method).toContain("Krishnamurti");
    expectTrueNodes(natal.planets, natal.utcDateTime);

    const transit = await runTransitPipeline({
      provider,
      transitDate: "2026-12-23",
      transitTime: "12:00",
      timezone: "Asia/Kolkata",
      latitude: MUMBAI.latitude,
      longitude: MUMBAI.longitude,
      calculationMode: "geocentric",
      natalAscendant: natal.ascendant,
      natalCuspsSidereal: natal.cusps.map((c) => c.siderealLongitude),
      selectedTargetNames: ["Rahu", "Ketu"],
    });
    expect(transit.ayanamsa.method).toContain("Krishnamurti");
    expectTrueNodes(transit.planets, transit.utcDateTime);
  });
});
