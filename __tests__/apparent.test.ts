import { describe, expect, it } from "vitest";
import { apparentEcliptic, type BodyName } from "@/lib/astronomy/apparent";
import { DeEphemerisProvider } from "@/lib/ephemeris/deProvider";
import type { PlanetTarget } from "@/types/astrology";
import horizons from "./fixtures/horizons-positions.json";
import baseline from "./fixtures/swiss-baseline.json";

const julianDay = (iso: string) => Date.parse(iso) / 86_400_000 + 2440587.5;

/** Signed difference of two longitudes, arcseconds. */
const arcsecBetween = (a: number, b: number) => ((((a - b) % 360) + 540) % 360 - 180) * 3600;

const target = (name: string): PlanetTarget => ({ name, designation: name, type: "planet" });

describe("apparent longitude against JPL Horizons, geocentric", () => {
  const cases: [string, BodyName, number][] = [
    ["2000-01-01T12:00:00Z", "Sun", 280.368909],
    ["2000-01-01T12:00:00Z", "Moon", 223.323786],
    ["2000-01-01T12:00:00Z", "Mercury", 271.88927],
    ["2000-01-01T12:00:00Z", "Venus", 241.565779],
    ["2000-01-01T12:00:00Z", "Mars", 327.963292],
    ["2000-01-01T12:00:00Z", "Jupiter", 25.253074],
    ["2000-01-01T12:00:00Z", "Saturn", 40.395649],
    ["2000-01-01T12:00:00Z", "Uranus", 314.809174],
    ["2000-01-01T12:00:00Z", "Neptune", 303.193],
    ["2000-01-01T12:00:00Z", "Pluto", 251.454764],
    ["1985-12-31T22:36:00Z", "Sun", 280.206684],
    ["1985-12-31T22:36:00Z", "Moon", 154.305564],
  ];

  it.each(cases)("%s %s", (utc, body, expected) => {
    const { longitude } = apparentEcliptic(body, julianDay(utc));
    expect(Math.abs(arcsecBetween(longitude, expected))).toBeLessThanOrEqual(1);
  });
});

// The Sun's light bending cannot apply to a body whose light it blocks. Values
// are from Horizons (quantities 30 and 31), with Horizons' own ΔT.
describe("a body behind the Sun's disk", () => {
  it.each([
    ["1932-01-16T23:25:52Z", "Saturn", 295.6414326, -0.1014146, 24.379802],
    ["2085-08-05T12:39:20Z", "Neptune", 134.0266315, 0.0388108, 69.18319],
  ] as const)("%s %s is not deflected", (utc, body, longitude, latitude, deltaT) => {
    const jdUt = julianDay(utc);
    const got = apparentEcliptic(body, jdUt, undefined, jdUt + deltaT / 86400);
    expect(Math.abs(arcsecBetween(got.longitude, longitude))).toBeLessThanOrEqual(1);
    expect(Math.abs(got.latitude - latitude) * 3600).toBeLessThanOrEqual(1);
  });
});

/**
 * Where DE440 and the Swiss baseline (Moshier) disagree by more than the
 * tolerance. A row listed here must instead match JPL Horizons as tightly, so
 * an exception moves the reference for that row and never widens the tolerance.
 * `rows` is the exact number of rows each one covers.
 */
const EXCEPTIONS: {
  body: BodyName;
  from: string;
  to: string;
  what: "position" | "speed";
  topocentricOnly?: true;
  rows: number;
  reason: string;
}[] = [
  { body: "Moon", from: "1900-01-01", to: "2100-12-31", what: "position", rows: 419,
    reason: "Moshier's lunar theory is off from DE440 by up to 3.1″" },
  { body: "Moon", from: "1900-01-01", to: "2100-12-31", what: "speed", topocentricOnly: true, rows: 155,
    reason: "Swiss topocentric Moon speed is off by up to 0.0040°/day" },
  { body: "Neptune", from: "2038-01-01", to: "2100-12-31", what: "position", rows: 579,
    reason: "Moshier's Neptune drifts from DE440, up to 2.4″" },
  { body: "Pluto", from: "2093-01-01", to: "2100-12-31", what: "position", rows: 57,
    reason: "Moshier's Pluto drifts from DE440, up to 1.2″" },
  { body: "Mars", from: "1988-09-24", to: "1988-10-11", what: "position", rows: 4,
    reason: "close approach magnifies Moshier's error, up to 1.1″" },
  // Behind the Sun's disk Swiss still bends the light; Horizons does not.
  { body: "Jupiter", from: "1907-07-16", to: "1907-07-16", what: "position", rows: 1,
    reason: "behind the Sun, 1.6″" },
  { body: "Jupiter", from: "1907-07-16", to: "1907-07-16", what: "speed", rows: 1,
    reason: "behind the Sun, 0.0013°/day" },
  { body: "Mars", from: "1919-05-09", to: "1919-05-09", what: "position", rows: 1,
    reason: "behind the Sun, 1.7″" },
  { body: "Saturn", from: "1932-01-16", to: "1932-01-16", what: "position", rows: 1,
    reason: "behind the Sun, 3.7″" },
  { body: "Saturn", from: "1932-01-16", to: "1932-01-16", what: "speed", rows: 1,
    reason: "behind the Sun, 0.0089°/day" },
  { body: "Mars", from: "1951-05-22", to: "1951-05-22", what: "position", rows: 1,
    reason: "behind the Sun, 1.2″" },
  { body: "Neptune", from: "2085-08-05", to: "2085-08-05", what: "speed", rows: 1,
    reason: "behind the Sun, 0.0025°/day" },
];

type Reference = { lon: number; lat: number; speed: number; deltaT: number };

/** What of a result is outside tolerance of a reference. */
function differences(
  got: { longitude: number; latitude: number; speedDegPerDay: number },
  reference: Reference,
) {
  const lon = arcsecBetween(got.longitude, reference.lon);
  const lat = (got.latitude - reference.lat) * 3600;
  const speed = got.speedDegPerDay - reference.speed;
  // The reference may be a whole fixture row, so its numbers are picked by name.
  const values = [
    got.longitude, got.latitude, got.speedDegPerDay,
    reference.lon, reference.lat, reference.speed, reference.deltaT,
  ];
  return {
    // NaN is never greater than a limit, so it needs its own check.
    invalid: !values.every((value) => Number.isFinite(value)),
    position: Math.abs(lon) > 1 || Math.abs(lat) > 1,
    speed: Math.abs(speed) > 0.001,
    text: `lon ${lon.toFixed(2)}″ lat ${lat.toFixed(2)}″ speed ${speed.toFixed(5)}`,
  };
}

const key = (row: { utc: string; body: string }) => `${row.utc} ${row.body}`;

describe("the baseline comparison", () => {
  const good = { longitude: 10, latitude: 1, speedDegPerDay: 0.5 };
  const reference = { lon: 10, lat: 1, speed: 0.5, deltaT: 69 };

  it("accepts an exact match", () => {
    expect(differences(good, reference)).toMatchObject({ position: false, speed: false, invalid: false });
  });

  it.each([NaN, Infinity, undefined, null])("rejects %s in any value of either side", (bad) => {
    for (const field of Object.keys(good)) {
      expect(differences({ ...good, [field]: bad }, reference).invalid).toBe(true);
    }
    for (const field of Object.keys(reference)) {
      expect(differences(good, { ...reference, [field]: bad }).invalid).toBe(true);
    }
  });
});

describe("apparent positions against the Swiss baseline", () => {
  it("matches every row within 1″ in longitude and latitude, and 0.001°/day in speed", () => {
    const horizonsRows = new Map(horizons.positions.map((row) => [key(row), row]));
    const used = EXCEPTIONS.map(() => 0);
    const failures: string[] = [];

    for (const row of baseline.positions) {
      const jdUt = julianDay(row.utc);
      const observer = row.topo && {
        latitude: row.topo.lat,
        longitude: row.topo.lon,
        elevation: row.topo.elevation,
      };
      // The reference's own ΔT, so the ephemeris is tested apart from ours.
      const compare = (reference: Reference) =>
        differences(
          apparentEcliptic(row.body as BodyName, jdUt, observer, jdUt + reference.deltaT / 86400),
          reference,
        );
      const label = `${key(row)}${row.topo ? " topo" : ""}`;

      const swiss = compare(row);
      if (swiss.invalid) {
        failures.push(`${label}: not a finite number against Swiss`);
        continue;
      }
      const missed = (["position", "speed"] as const).filter((what) => swiss[what]);
      if (missed.length === 0) continue;

      let allowed = true;
      for (const what of missed) {
        const index = EXCEPTIONS.findIndex(
          (e) =>
            e.body === row.body &&
            e.what === what &&
            (!e.topocentricOnly || row.topo !== undefined) &&
            row.utc.slice(0, 10) >= e.from &&
            row.utc.slice(0, 10) <= e.to,
        );
        if (index < 0) allowed = false;
        else used[index]++;
      }
      const reference = horizonsRows.get(key(row));
      if (!allowed || !reference) {
        failures.push(`${label} vs Swiss: ${swiss.text}`);
        continue;
      }
      const jpl = compare(reference);
      if (jpl.invalid || jpl.position || jpl.speed) failures.push(`${label} vs Horizons: ${jpl.text}`);
    }

    expect(baseline.positions.length).toBe(20000);
    expect(failures).toEqual([]);
    expect(used).toEqual(EXCEPTIONS.map((e) => e.rows));
  });
});

describe("DeEphemerisProvider", () => {
  const provider = new DeEphemerisProvider();
  const mumbai = { latitude: 19.076, longitude: 72.8777, elevation: 14 };
  const utc = "1985-12-31T22:36:00Z";

  it("supports Sun to Pluto only", () => {
    const names = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"];
    for (const name of names) expect(provider.supportsTarget(target(name))).toBe(true);
    for (const name of ["Rahu", "Ketu", "Chiron", "toString"]) {
      expect(provider.supportsTarget(target(name))).toBe(false);
    }
  });

  it("returns the apparent position with its source", async () => {
    const got = await provider.getPosition(target("Moon"), utc, "geocentric", mumbai);
    const expected = apparentEcliptic("Moon", julianDay(utc));
    expect(got).toMatchObject({
      source: "NASA/JPL DE440 (apparent ecliptic-of-date)",
      tropicalLongitude: expected.longitude,
      tropicalLatitude: expected.latitude,
      distanceAu: expected.distanceAu,
      speedDegPerDay: expected.speedDegPerDay,
      utcDateTime: utc,
    });
    expect(got.distanceAu).toBeCloseTo(0.0026, 3);
  });

  it("uses the observer only in topocentric mode", async () => {
    const got = await provider.getPosition(target("Moon"), utc, "topocentric", mumbai);
    expect(got.tropicalLongitude).toBe(apparentEcliptic("Moon", julianDay(utc), mumbai).longitude);
    expect(got.tropicalLongitude).not.toBe(apparentEcliptic("Moon", julianDay(utc)).longitude);
  });

  it("keeps the order of the requested targets", async () => {
    const got = await provider.getPositions([target("Mars"), target("Sun")], utc, "geocentric", mumbai);
    expect(got.map((p) => p.target.name)).toEqual(["Mars", "Sun"]);
  });

  it("refuses a target it cannot compute", async () => {
    await expect(provider.getPosition(target("Chiron"), utc, "geocentric", mumbai)).rejects.toThrow(
      "unsupported_object",
    );
  });

  it("refuses a date outside the ephemeris", async () => {
    await expect(
      provider.getPosition(target("Sun"), "1700-01-01T00:00:00Z", "geocentric", mumbai),
    ).rejects.toThrow("Date not supported");
  });
});
