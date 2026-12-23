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

/** As the recorder did: sunset is searched from sunrise when there is one. */
const searchFrom = (row: Row, event: Event) =>
  julianDay(event === "sunset" && row.sunrise ? row.sunrise : row.utc);

describe.each(Object.keys(EVENTS) as Event[])("%s against the Swiss baseline", (event) => {
  const { body, which, seconds } = EVENTS[event];

  it("is null exactly where the baseline is, and otherwise within tolerance", () => {
    const failures: string[] = [];
    for (const row of baseline.riseSet) {
      const geo = { longitude: row.lon, latitude: row.lat, elevation: row.elevation };
      const from = searchFrom(row, event);
      const got = riseOrSet(from, body, geo, which);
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
  });
});

/**
 * Latitudes the baseline does not cover (37° to 70°). Expected values are the
 * output of sweph rise_trans, called as the old panchangTimes.ts called it:
 * sunset searched from sunrise, the rest from the row's instant.
 */
// place, utc, latitude, longitude, elevation, sunrise, sunset, moonrise, moonset
type MidLatitudeRow = [
  string, string, number, number, number,
  string | null, string | null, string | null, string | null,
];
const MID_LATITUDES: MidLatitudeRow[] = [
  ["London", "1925-12-21T00:00:00.000Z", 51.5074, -0.1278, 11, "1925-12-21T08:03:22.097Z", "1925-12-21T15:53:42.423Z", "1925-12-21T12:06:34.653Z", "1925-12-21T23:07:30.607Z"],
  ["London", "1988-06-21T00:00:00.000Z", 51.5074, -0.1278, 11, "1988-06-21T03:42:41.588Z", "1988-06-21T20:21:54.472Z", "1988-06-21T11:03:23.772Z", "1988-06-21T23:47:09.389Z"],
  ["London", "2024-09-10T00:00:00.000Z", 51.5074, -0.1278, 11, "2024-09-10T05:27:47.511Z", "2024-09-10T18:25:47.610Z", "2024-09-10T13:50:09.599Z", "2024-09-10T20:44:41.820Z"],
  ["London", "2077-03-05T00:00:00.000Z", 51.5074, -0.1278, 11, "2077-03-05T06:35:22.143Z", "2077-03-05T17:49:05.117Z", "2077-03-05T13:01:48.147Z", "2077-03-05T05:18:47.418Z"],
  ["Oslo", "1931-06-19T00:00:00.000Z", 59.9139, 10.7522, 23, "1931-06-19T01:52:40.128Z", "1931-06-19T20:43:25.853Z", "1931-06-19T05:05:38.667Z", "1931-06-19T23:22:15.840Z"],
  ["Oslo", "1975-12-22T00:00:00.000Z", 59.9139, 10.7522, 23, "1975-12-22T08:17:50.976Z", "1975-12-22T14:12:48.581Z", "1975-12-22T19:51:01.529Z", "1975-12-22T09:44:43.974Z"],
  ["Oslo", "2024-01-15T00:00:00.000Z", 59.9139, 10.7522, 23, "2024-01-15T08:04:15.944Z", "2024-01-15T14:48:40.851Z", "2024-01-15T09:50:53.114Z", "2024-01-15T20:56:39.817Z"],
  ["Oslo", "2063-09-23T00:00:00.000Z", 59.9139, 10.7522, 23, "2063-09-23T05:03:08.733Z", "2063-09-23T17:14:13.420Z", "2063-09-23T06:48:19.079Z", "2063-09-23T16:52:34.882Z"],
  ["Reykjavik", "1910-12-20T00:00:00.000Z", 64.1466, -21.9426, 61, "1910-12-20T11:20:43.473Z", "1910-12-20T15:29:37.225Z", "1910-12-20T21:02:59.249Z", "1910-12-20T14:19:12.817Z"],
  ["Reykjavik", "1999-06-18T00:00:00.000Z", 64.1466, -21.9426, 61, "1999-06-18T02:54:44.391Z", "1999-06-19T00:03:26.594Z", "1999-06-18T09:53:58.062Z", "1999-06-18T01:37:34.538Z"],
  ["Reykjavik", "2024-12-21T00:00:00.000Z", 64.1466, -21.9426, 61, "2024-12-21T11:21:43.897Z", "2024-12-21T15:30:28.011Z", "2024-12-22T00:12:30.153Z", "2024-12-21T13:32:52.808Z"],
  ["Reykjavik", "2090-04-10T00:00:00.000Z", 64.1466, -21.9426, 61, "2090-04-10T06:11:46.112Z", "2090-04-10T20:48:06.413Z", "2090-04-10T14:55:35.250Z", "2090-04-10T05:21:56.594Z"],
  ["66 N", "1947-12-20T00:00:00.000Z", 66, 25.7, 180, "1947-12-20T08:49:52.106Z", "1947-12-20T11:39:03.681Z", "1947-12-20T11:08:48.999Z", "1947-12-20T21:55:27.190Z"],
  ["66 N", "1995-06-12T00:00:00.000Z", 66, 25.7, 180, null, null, "1995-06-12T19:26:37.762Z", "1995-06-13T00:37:39.881Z"],
  ["66 N", "2024-03-20T00:00:00.000Z", 66, 25.7, 180, "2024-03-20T04:15:56.325Z", "2024-03-20T16:34:56.445Z", "2024-03-20T07:57:13.490Z", "2024-03-20T06:19:09.212Z"],
  ["66 N", "2050-10-05T00:00:00.000Z", 66, 25.7, 180, "2050-10-05T04:40:30.855Z", "2050-10-05T15:29:03.949Z", "2050-10-05T16:57:44.930Z", "2050-10-05T11:55:29.963Z"],
  ["69.9 N", "1905-03-01T00:00:00.000Z", 69.9, 18.9, 500, "1905-03-01T06:14:38.337Z", "1905-03-01T15:41:06.727Z", "1905-03-01T05:33:46.642Z", "1905-03-01T08:56:14.129Z"],
  ["69.9 N", "1968-09-15T00:00:00.000Z", 69.9, 18.9, 500, "1968-09-15T03:56:29.084Z", "1968-09-15T17:20:12.074Z", null, null],
  ["69.9 N", "2024-05-05T00:00:00.000Z", 69.9, 18.9, 500, "2024-05-05T00:50:09.601Z", "2024-05-05T20:37:14.626Z", "2024-05-05T02:03:01.542Z", "2024-05-05T15:14:36.880Z"],
  ["69.9 N", "2085-11-10T00:00:00.000Z", 69.9, 18.9, 500, "2085-11-10T08:04:32.522Z", "2085-11-10T12:50:57.639Z", "2085-11-10T22:59:28.366Z", "2085-11-10T12:40:34.385Z"],
];

describe("between latitudes 37° and 70°", () => {
  it.each(MID_LATITUDES)(
    "%s %s",
    (_, utc, latitude, longitude, elevation, ...expected) => {
      const geo = { latitude, longitude, elevation };
      const failures: string[] = [];
      const sunrise = expected[0];
      (Object.keys(EVENTS) as Event[]).forEach((event, i) => {
        const { body, which, seconds } = EVENTS[event];
        const from = event === "sunset" && sunrise ? sunrise : utc;
        const got = riseOrSet(julianDay(from), body, geo, which);
        const want = expected[i];
        if (got === null || want === null) {
          if (got !== null || want !== null) failures.push(`${event}: got ${got}, expected ${want}`);
          return;
        }
        const off = (got - julianDay(want)) * 86400;
        if (!(Number.isFinite(off) && Math.abs(off) <= seconds)) {
          failures.push(`${event}: off by ${off.toFixed(1)} s`);
        }
      });
      expect(failures).toEqual([]);
    },
  );
});

/** The Sun returns to Longyearbyen on the 16th, too late for a search on the 15th. */
describe("an event beyond the search window", () => {
  const geo = { latitude: 78.22, longitude: 15.65, elevation: 0 };

  it("is not reported", () => {
    expect(riseOrSet(julianDay("2024-02-15T00:00:00Z"), "Sun", geo, "rise")).toBeNull();
  });

  it("is reported once the search starts within reach of it", () => {
    const got = riseOrSet(julianDay("2024-02-16T00:00:00Z"), "Sun", geo, "rise");
    expect(got).not.toBeNull();
    // sweph rise_trans; above latitude 70 the limit is 10 minutes.
    expect(Math.abs(got! - julianDay("2024-02-16T10:25:37.289Z")) * 86400).toBeLessThanOrEqual(POLAR_SECONDS);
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
    ["a night shorter than an hour", 65.62, "2000-06-20T12:30:00Z", "set", "rise"],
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
