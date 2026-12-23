/**
 * Records, from Swiss Ephemeris (sweph), reference values for the chart
 * conventions of BizPandit's vedic-astro-api (vedicastro/VedicAstro.py): true
 * node, geocentric latitude for the cusps, and the new KP ayanamsa. Our own
 * code is tested against them after sweph is removed.
 *
 *   node scripts/record-bizpandit-baseline.mjs
 *
 * Seeded, and free of timestamps, so a rerun writes a byte-identical file.
 */
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sweph from "sweph";

const OUT = fileURLToPath(new URL("../__tests__/fixtures/bizpandit-baseline.json", import.meta.url));

const C = sweph.constants;
const MOSEPH = C.SEFLG_MOSEPH;

const SOURCE = [
  `Swiss Ephemeris ${sweph.version()} through the sweph package, Moshier mode (SEFLG_MOSEPH), written by scripts/record-bizpandit-baseline.mjs.`,
  "Conventions: BizPandit vedic-astro-api, vedicastro/VedicAstro.py. Angles are degrees, speeds degrees/day, deltaT (TT - UT) seconds.",
  "nodes: apparent true node (SE_TRUE_NODE) of date, tropical (nutation included), geocentric: longitude and speed.",
  "ayanamsa.value: the new KP ayanamsa = SE_SIDM_KRISHNAMURTI from get_ayanamsa_ex_ut, which INCLUDES nutation in longitude",
  "(as lib/astrology/sidereal.ts krishnamurtiAyanamsa does), + (10.20 + 0.13703 * (jdUt - 2448079.570139) / 365.25) arcsec.",
  "cusps: Placidus. lat is the geodetic latitude; the house function was given the geocentric latitude",
  "atan((1 - 0.00669437999014) * tan(lat)). lon is east longitude. ayanamsa is the new KP value above;",
  "every sidereal value is the tropical value minus it.",
].join(" ");

// mulberry32, seed 9
let seed = 9;
function random() {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (min, max) => min + random() * (max - min);
const round = (x, places) => {
  assert.ok(Number.isFinite(x), `not a finite number: ${x}`);
  return Math.round(x * 10 ** places) / 10 ** places;
};
const degrees = (x) => ((x % 360) + 360) % 360;

const START = Date.UTC(1900, 0, 1);
const END = Date.UTC(2101, 0, 1);
/** A random whole second from 1900 through 2100, with its Julian Day (UT) and ΔT. */
function randomInstant() {
  const utc = new Date(Math.floor(between(START, END) / 1000) * 1000).toISOString();
  const jdUt = new Date(utc).getTime() / 86400000 + 2440587.5;
  return { jdUt, utc, deltaT: round(sweph.deltat_ex(jdUt, MOSEPH).data * 86400, 6) };
}

// --- true node ---
function recordNode() {
  const instant = randomInstant();
  const result = sweph.calc_ut(instant.jdUt, C.SE_TRUE_NODE, MOSEPH | C.SEFLG_SPEED);
  assert.ok(result.flag >= 0, `true node at ${instant.utc}: ${result.error}`);
  const [lon, , , speed] = result.data;
  return { ...instant, lon: round(lon, 8), speed: round(speed, 8) };
}

// --- new KP ayanamsa ---
function newKpAyanamsa(jdUt) {
  sweph.set_sid_mode(C.SE_SIDM_KRISHNAMURTI, 0, 0);
  const result = sweph.get_ayanamsa_ex_ut(jdUt, MOSEPH);
  assert.ok(result.flag >= 0, `ayanamsa at ${jdUt}: ${result.error}`);
  const correctionArcsec = 10.2 + (0.13703 * (jdUt - 2448079.570139)) / 365.25;
  return degrees(result.data + correctionArcsec / 3600);
}

function recordAyanamsa() {
  const instant = randomInstant();
  return { ...instant, value: round(newKpAyanamsa(instant.jdUt), 9) };
}

// --- ascendant and Placidus cusps ---
const geocentricLatitude = (lat) =>
  (Math.atan((1 - 0.00669437999014) * Math.tan((lat * Math.PI) / 180)) * 180) / Math.PI;

function recordCusps() {
  const instant = randomInstant();
  const lat = round(between(-60, 60), 4);
  const lon = round(between(-180, 180), 4);
  const ayanamsa = newKpAyanamsa(instant.jdUt);
  const result = sweph.houses_ex(instant.jdUt, MOSEPH, geocentricLatitude(lat), lon, "P");
  assert.ok(result.flag >= 0, `houses at ${instant.utc}, latitude ${lat}`);
  const ascendant = result.data.points[C.SE_ASC];
  assert.equal(result.data.houses.length, 12);
  const sidereal = (x) => round(degrees(x - ayanamsa), 8);
  return {
    ...instant,
    lat,
    lon,
    ayanamsa: round(ayanamsa, 9),
    tropicalAscendant: round(ascendant, 8),
    siderealAscendant: sidereal(ascendant),
    cusps: result.data.houses.map(sidereal),
  };
}

const rows = (count, record) => Array.from({ length: count }, record);
// One row per line keeps the file compact and its diffs readable.
const lines = (list) => `[\n${list.map((r) => JSON.stringify(r)).join(",\n")}\n]`;

const data = {
  nodes: rows(500, recordNode),
  cusps: rows(200, recordCusps),
  ayanamsa: rows(100, recordAyanamsa),
};
mkdirSync(new URL("../__tests__/fixtures/", import.meta.url), { recursive: true });
writeFileSync(
  OUT,
  `{\n"source": ${JSON.stringify(SOURCE)},\n${Object.entries(data)
    .map(([k, v]) => `"${k}": ${lines(v)}`)
    .join(",\n")}\n}\n`
);
console.log(
  `sweph ${sweph.version()} → ${OUT}\n` +
    Object.entries(data).map(([k, v]) => `  ${k}: ${v.length}`).join("\n")
);
