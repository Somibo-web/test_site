import { describe, expect, it } from "vitest";
import { riseOrSet } from "@/lib/astronomy/riseSet";
import baseline from "./fixtures/swiss-baseline.json";

const julianDay = (iso: string) => Date.parse(iso) / 86_400_000 + 2440587.5;

type Row = (typeof baseline.riseSet)[number];
type Event = "sunrise" | "sunset" | "moonrise" | "moonset";

const EVENTS: Record<Event, { body: "Sun" | "Moon"; which: "rise" | "set"; seconds: number }> = {
  sunrise: { body: "Sun", which: "rise", seconds: 30 },
  sunset: { body: "Sun", which: "set", seconds: 30 },
  moonrise: { body: "Moon", which: "rise", seconds: 60 },
  moonset: { body: "Moon", which: "set", seconds: 60 },
};

/** Above this latitude a body grazes the horizon, and the limit is 10 minutes. */
const POLAR_LATITUDE = 70;
const POLAR_SECONDS = 600;

/**
 * Rows where the search starts within seconds of the event itself, so that our
 * convention puts it just after the start and Swiss just before: we report it,
 * Swiss the next day's. The next one after ours must match the baseline.
 */
const STARTS_ON_THE_EVENT: { utc: string; event: Event }[] = [
  { utc: "1984-01-06T06:49:37.000Z", event: "sunrise" },
];

/** As the recorder did: sunset is searched from sunrise when there is one. */
const searchFrom = (row: Row, event: Event) =>
  julianDay(event === "sunset" && row.sunrise ? row.sunrise : row.utc);

describe.each(Object.keys(EVENTS) as Event[])("%s against the Swiss baseline", (event) => {
  const { body, which, seconds } = EVENTS[event];

  it("is null exactly where the baseline is, and otherwise within tolerance", () => {
    const failures: string[] = [];
    let excepted = 0;
    for (const row of baseline.riseSet) {
      const geo = { longitude: row.lon, latitude: row.lat, elevation: row.elevation };
      const from = searchFrom(row, event);
      let got = riseOrSet(from, body, geo, which);
      if (STARTS_ON_THE_EVENT.some((e) => e.utc === row.utc && e.event === event)) {
        expect(got).not.toBeNull();
        expect((got! - from) * 86400).toBeLessThanOrEqual(seconds);
        got = riseOrSet(got! + 60 / 86400, body, geo, which);
        excepted++;
      }
      const expected = row[event];
      const label = `${row.utc} lat ${row.lat} elevation ${row.elevation}`;
      if (got === null || expected === null) {
        if (got !== null || expected !== null) failures.push(`${label}: got ${got}, expected ${expected}`);
        continue;
      }
      const off = (got - julianDay(expected)) * 86400;
      const limit = Math.abs(row.lat) > POLAR_LATITUDE ? POLAR_SECONDS : seconds;
      // NaN fails this comparison, so it cannot pass.
      if (!(Number.isFinite(off) && Math.abs(off) <= limit)) {
        failures.push(`${label}: off by ${off.toFixed(1)} s`);
      }
    }
    expect(failures).toEqual([]);
    expect(excepted).toBe(STARTS_ON_THE_EVENT.filter((e) => e.event === event).length);
  });
});

/**
 * Near the polar circle the Sun can be up, or down, for less than the hour
 * between two samples of the search. The search starts on a half hour so that
 * noon or midnight falls between samples.
 */
describe("a Sun that only grazes the horizon", () => {
  const minutes = (a: number, b: number) => (b - a) * 1440;

  it.each([
    ["a day shorter than an hour", 67.38, "2000-12-21T00:30:00Z", "rise", "set"],
    ["a night shorter than an hour", 65.72, "2000-06-20T12:30:00Z", "set", "rise"],
  ] as const)("finds %s", (_, latitude, utc, first, second) => {
    const geo = { longitude: 0, latitude, elevation: 0 };
    const begin = riseOrSet(julianDay(utc), "Sun", geo, first);
    expect(begin).not.toBeNull();
    const end = riseOrSet(begin!, "Sun", geo, second);
    expect(end).not.toBeNull();
    expect(minutes(julianDay(utc), begin!)).toBeLessThan(12 * 60);
    expect(minutes(begin!, end!)).toBeGreaterThan(0);
    expect(minutes(begin!, end!)).toBeLessThan(60);
  });
});
