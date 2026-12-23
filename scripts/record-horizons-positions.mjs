/**
 * Regenerates __tests__/fixtures/horizons-positions.json from the JPL Horizons
 * API: the reference for baseline rows where Swiss and DE440 disagree.
 *
 *   node scripts/record-horizons-positions.mjs ["<utc> <body>" ...]
 *
 * It refetches the rows the fixture already lists. Name further rows of
 * swiss-baseline.json as arguments to add them. Requests are sent one at a time,
 * as JPL's fair-use policy asks. OUT=<path> writes somewhere else.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const fixture = (name) => fileURLToPath(new URL(`../__tests__/fixtures/${name}`, import.meta.url));
const read = (name) => JSON.parse(readFileSync(fixture(name), "utf8"));
const OUT = process.env.OUT ?? fixture("horizons-positions.json");

/** Mars to Pluto are system barycentres. */
const COMMAND = {
  Sun: 10, Moon: 301, Mercury: 199, Venus: 299, Mars: 4,
  Jupiter: 5, Saturn: 6, Uranus: 7, Neptune: 8, Pluto: 9,
};
/** Half the interval the speed is measured over, days. */
const STEP = 0.01;
const ROWS_PER_REQUEST = 15;

const julianDay = (utc) => Date.parse(utc) / 86_400_000 + 2440587.5;
const key = (row) => `${row.utc} ${row.body}`;

async function horizons(body, site, times) {
  const params = {
    format: "json",
    COMMAND: `'${COMMAND[body]}'`,
    OBJ_DATA: "NO",
    EPHEM_TYPE: "OBSERVER",
    CENTER: site ? "'coord@399'" : "'500@399'",
    ...(site && { COORD_TYPE: "GEODETIC", SITE_COORD: `'${site}'` }),
    TLIST: times.map((t) => `'${t.toFixed(9)}'`).join(" "),
    TLIST_TYPE: "JD",
    TIME_TYPE: "UT",
    QUANTITIES: "'30,31'",
    ANG_FORMAT: "DEG",
    EXTRA_PREC: "YES",
    CSV_FORMAT: "YES",
    CAL_FORMAT: "JD",
  };
  const response = await fetch(
    `https://ssd.jpl.nasa.gov/api/horizons.api?${new URLSearchParams(params)}`,
  );
  const text = (await response.json()).result;
  if (!text?.includes("$$SOE")) {
    throw new Error(`Horizons ${body}: HTTP ${response.status} ${String(text).slice(0, 800)}`);
  }

  const cells = (line) => line.split(",").map((cell) => cell.trim());
  const header = cells(
    text.slice(0, text.indexOf("$$SOE")).split("\n").findLast((line) => line.includes("ObsEcLon")),
  );
  const columns = [
    header.findIndex((name) => name.endsWith("-UT")),
    header.indexOf("ObsEcLon"),
    header.indexOf("ObsEcLat"),
  ];
  const rows = text.split("$$SOE")[1].split("$$EOE")[0].trim().split("\n").map(cells);

  return times.map((time) => {
    const row = rows.find((r) => Math.abs(Number(r[0]) - time) < 1e-6);
    const [deltaT, lon, lat] = columns.map((i) => Number(row?.[i]));
    if (![deltaT, lon, lat].every(Number.isFinite)) {
      throw new Error(`Horizons ${body}: no usable row for JD ${time}`);
    }
    return { deltaT, lon, lat };
  });
}

const baseline = new Map(read("swiss-baseline.json").positions.map((row) => [key(row), row]));
const wanted = new Set([...read("horizons-positions.json").positions.map(key), ...process.argv.slice(2)]);
const unknown = [...wanted].filter((k) => !baseline.has(k));
if (unknown.length) throw new Error(`Not in swiss-baseline.json: ${unknown.join(", ")}`);

// One request covers one body seen from one place.
const groups = new Map();
for (const [k, row] of baseline) {
  if (!wanted.has(k)) continue;
  const site = row.topo && `${row.topo.lon},${row.topo.lat},${row.topo.elevation / 1000}`;
  const group = `${row.body}|${site ?? ""}`;
  if (!groups.has(group)) groups.set(group, { body: row.body, site, rows: [] });
  groups.get(group).rows.push(row);
}

const results = new Map();
for (const { body, site, rows } of groups.values()) {
  for (let start = 0; start < rows.length; start += ROWS_PER_REQUEST) {
    const chunk = rows.slice(start, start + ROWS_PER_REQUEST);
    const times = chunk.flatMap((row) => {
      const jd = julianDay(row.utc);
      return [jd - STEP, jd, jd + STEP];
    });
    const values = await horizons(body, site, times);
    chunk.forEach((row, i) => {
      const [before, at, after] = values.slice(3 * i, 3 * i + 3);
      const change = ((((after.lon - before.lon) % 360) + 540) % 360) - 180;
      results.set(key(row), {
        utc: row.utc,
        body,
        topo: Boolean(row.topo),
        lon: at.lon,
        lat: at.lat,
        speed: Math.round((change / (2 * STEP)) * 1e8) / 1e8,
        deltaT: at.deltaT,
      });
    });
  }
}

// One row per line, in the order of the requests.
const lines = [...results.values()].map((row) => JSON.stringify(row));
const source =
  `JPL Horizons API, fetched ${new Date().toISOString().slice(0, 10)}: OBSERVER ephemeris, ` +
  "quantities 30,31, UT input, Mars to Pluto barycentres 4..9, center 500@399 or the baseline " +
  "row observer (coord@399, geodetic). speed is (lon(t+0.01 d) - lon(t-0.01 d)) / 0.02 d. " +
  "Written by scripts/record-horizons-positions.mjs.";
writeFileSync(
  OUT,
  `{\n"source": ${JSON.stringify(source)},\n"positions": [\n${lines.join(",\n")}\n]\n}\n`,
);
console.log(`${lines.length} rows → ${OUT}`);
