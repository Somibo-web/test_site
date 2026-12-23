/**
 * Records what Swiss Ephemeris (sweph) computes today, as the reference the
 * JPL replacement is tested against. Deleted once sweph is removed.
 *
 * Needs the app running (BASE_URL, default http://localhost:3000):
 *   node scripts/record-swiss-baseline.mjs
 *
 * Seeded, and free of timestamps, so a rerun writes a byte-identical file.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sweph from "sweph";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = fileURLToPath(new URL("../__tests__/fixtures/swiss-baseline.json", import.meta.url));

const C = sweph.constants;
const MOSEPH = C.SEFLG_MOSEPH;
const BODIES = {
  Sun: C.SE_SUN,
  Moon: C.SE_MOON,
  Mercury: C.SE_MERCURY,
  Venus: C.SE_VENUS,
  Mars: C.SE_MARS,
  Jupiter: C.SE_JUPITER,
  Saturn: C.SE_SATURN,
  Uranus: C.SE_URANUS,
  Neptune: C.SE_NEPTUNE,
  Pluto: C.SE_PLUTO,
};

// mulberry32, seed 1
let seed = 1;
function random() {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (min, max) => min + random() * (max - min);
const pick = (list) => list[Math.floor(random() * list.length)];
const round = (x, places) => Math.round(x * 10 ** places) / 10 ** places;

const START = Date.UTC(1900, 0, 1);
const END = Date.UTC(2101, 0, 1);
const randomIso = (from = START, to = END) => new Date(Math.floor(between(from, to) / 1000) * 1000).toISOString();
const julianDay = (iso) => new Date(iso).getTime() / 86400000 + 2440587.5;
const isoFromJulianDay = (jd) => new Date((jd - 2440587.5) * 86400000).toISOString();
/** ΔT (TT - UT) in seconds, with the same ephemeris flag calc_ut uses internally. */
const deltaT = (jd) => round(sweph.deltat_ex(jd, MOSEPH).data * 86400, 6);
const randomPlace = (minLat, maxLat) => ({
  lat: round(between(minLat, maxLat), 4),
  lon: round(between(-180, 180), 4),
  elevation: Math.round(between(0, 2000)),
});

// --- positions (flags as in lib/ephemeris/swissEphemerisProvider.ts) ---
function recordPositions() {
  const rows = [];
  for (let i = 0; i < 2000; i++) {
    const utc = randomIso();
    const jd = julianDay(utc);
    const topo = i % 10 === 9 ? randomPlace(-60, 60) : undefined;
    for (const [body, id] of Object.entries(BODIES)) {
      let flags = MOSEPH | C.SEFLG_SPEED;
      if (topo) {
        sweph.set_topo(topo.lon, topo.lat, topo.elevation);
        flags |= C.SEFLG_TOPOCTR;
      }
      const result = sweph.calc_ut(jd, id, flags);
      if (result.flag < 0) throw new Error(`${body} at ${utc}: ${result.error}`);
      const [lon, lat, , speed] = result.data;
      rows.push({ utc, body, lon: round(lon, 8), lat: round(lat, 8), speed: round(speed, 8), topo, deltaT: deltaT(jd) });
    }
  }
  return rows;
}

// --- Krishnamurti ayanamsa (as in lib/astrology/sidereal.ts) ---
function ayanamsaAt(jd) {
  sweph.set_sid_mode(C.SE_SIDM_KRISHNAMURTI, 0, 0);
  return ((sweph.get_ayanamsa_ex_ut(jd, MOSEPH).data % 360) + 360) % 360;
}

function recordAyanamsa() {
  return Array.from({ length: 500 }, () => {
    const jdUt = julianDay(randomIso());
    return { jdUt, value: round(ayanamsaAt(jdUt), 9), deltaT: deltaT(jdUt) };
  });
}

// --- rise / set (rise_trans called as in lib/astrology/panchangTimes.ts) ---
function riseOrSet(fromJd, body, geo, which) {
  const rsmi = which === "rise" ? C.SE_CALC_RISE : C.SE_CALC_SET;
  const result = sweph.rise_trans(fromJd, body, null, MOSEPH, rsmi, geo, 0, 0);
  if (result.flag < 0 || !Number.isFinite(result.data)) return null;
  return isoFromJulianDay(result.data);
}

function riseSetRow(utc, place) {
  const jd = julianDay(utc);
  const geo = [place.lon, place.lat, place.elevation];
  const sunrise = riseOrSet(jd, C.SE_SUN, geo, "rise");
  return {
    utc,
    ...place,
    sunrise,
    // Sunset is searched from sunrise when there is one, as the app does.
    sunset: riseOrSet(sunrise ? julianDay(sunrise) : jd, C.SE_SUN, geo, "set"),
    moonrise: riseOrSet(jd, C.SE_MOON, geo, "rise"),
    moonset: riseOrSet(jd, C.SE_MOON, geo, "set"),
    deltaT: deltaT(jd),
  };
}

function recordRiseSet() {
  const rows = Array.from({ length: 200 }, () => riseSetRow(randomIso(), randomPlace(8, 37)));
  // Five above latitude 70; four sit on a solstice so the Sun does not rise or set.
  for (const monthDay of ["06-21", "12-21", "06-21", "12-21", "03-20"]) {
    const year = Math.floor(between(1900, 2101));
    rows.push(riseSetRow(`${year}-${monthDay}T00:00:00.000Z`, randomPlace(70, 85)));
  }
  return rows;
}

// --- full charts through the app ---
const PLACES = [
  { place: "Mumbai", timezone: "Asia/Kolkata", latitude: 19.076, longitude: 72.8777, elevation: 14 },
  { place: "Delhi", timezone: "Asia/Kolkata", latitude: 28.6139, longitude: 77.209, elevation: 216 },
  { place: "Chennai", timezone: "Asia/Kolkata", latitude: 13.0827, longitude: 80.2707, elevation: 7 },
  { place: "Kolkata", timezone: "Asia/Kolkata", latitude: 22.5726, longitude: 88.3639, elevation: 9 },
  { place: "Amritsar", timezone: "Asia/Kolkata", latitude: 31.634, longitude: 74.8723, elevation: 234 },
  { place: "London", timezone: "Europe/London", latitude: 51.5074, longitude: -0.1278, elevation: 11 },
  { place: "New York", timezone: "America/New_York", latitude: 40.7128, longitude: -74.006, elevation: 10 },
  { place: "Sydney", timezone: "Australia/Sydney", latitude: -33.8688, longitude: 151.2093, elevation: 3 },
  { place: "Tokyo", timezone: "Asia/Tokyo", latitude: 35.6762, longitude: 139.6503, elevation: 40 },
  { place: "Nairobi", timezone: "Africa/Nairobi", latitude: -1.2921, longitude: 36.8219, elevation: 1795 },
];

const TARGETS = [...Object.keys(BODIES), "Rahu", "Ketu"];
const PLANET_FIELDS = [
  "siderealLongitude",
  "rashi",
  "nakshatra",
  "pada",
  "house",
  "cuspalHouse",
  "bhavaChalitHouse",
  "kpStarLord",
  "kpSubLord",
  "kpSubSubLord",
  "navamsaRashi",
  "motion",
];
const ASCENDANT_FIELDS = [
  "siderealLongitude",
  "rashi",
  "nakshatra",
  "pada",
  "kpStarLord",
  "kpSubLord",
  "kpSubSubLord",
  "navamsaRashi",
];

const only = (source, fields) =>
  Object.fromEntries(
    fields.map((f) => [f, f === "siderealLongitude" ? round(source[f], 8) : source[f]])
  );
const anga = (span) => ({
  name: span.value.name,
  index: span.value.index,
  startUtc: span.startUtc,
  endUtc: span.endUtc,
});

function compared(response) {
  const p = response.panchang;
  return {
    utcDateTime: response.utcDateTime,
    deltaT: deltaT(response.julianDayUt),
    ayanamsa: round(response.ayanamsa.value, 9),
    planets: Object.fromEntries(response.planets.map((x) => [x.name, only(x, PLANET_FIELDS)])),
    ascendant: only(response.ascendant, ASCENDANT_FIELDS),
    cusps: response.cusps.map((c) => round(c.siderealLongitude, 8)),
    panchang: {
      vara: p.vara.name,
      tithi: { ...anga(p.tithi), paksha: p.tithi.value.paksha },
      nakshatra: { ...anga(p.nakshatra), pada: p.nakshatra.value.pada },
      yoga: anga(p.yoga),
      karana: anga(p.karana),
      sunriseUtc: p.sunriseUtc,
      sunsetUtc: p.sunsetUtc,
      moonriseUtc: p.moonriseUtc,
      moonsetUtc: p.moonsetUtc,
    },
  };
}

function chartInput(i) {
  // The first 60 are born before 1972, where ΔT is not set by leap seconds.
  const iso = i < 60 ? randomIso(START, Date.UTC(1972, 0, 1)) : randomIso();
  return {
    birthDate: iso.slice(0, 10),
    birthTime: iso.slice(11, 19),
    ...pick(PLACES),
    calculationMode: i % 10 === 9 ? "topocentric" : "geocentric",
    provider: "swiss",
    ayanamsa: "krishnamurti",
    selectedTargets: TARGETS,
    includeMinorBodies: false,
  };
}

async function recordCharts() {
  const charts = [];
  for (let i = 0; i < 200; i++) {
    const input = chartInput(i);
    const res = await fetch(`${BASE_URL}/api/kundli/calculate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    const response = await res.json();
    const label = `chart ${i} (${input.birthDate} ${input.birthTime} ${input.place})`;
    if (!res.ok) throw new Error(`${label}: HTTP ${res.status} ${JSON.stringify(response)}`);
    const missing = TARGETS.filter((t) => !response.planets.some((p) => p.name === t));
    if (missing.length || !response.panchang) {
      throw new Error(`${label}: incomplete, missing ${missing} ${response.warnings.join("; ")}`);
    }
    charts.push({ input, response: compared(response) });
  }
  return charts;
}

// One row per line keeps the file compact and its diffs readable.
const lines = (rows) => `[\n${rows.map((r) => JSON.stringify(r)).join(",\n")}\n]`;

const data = {
  positions: recordPositions(),
  ayanamsa: recordAyanamsa(),
  riseSet: recordRiseSet(),
  charts: await recordCharts(),
};
mkdirSync(new URL("../__tests__/fixtures/", import.meta.url), { recursive: true });
writeFileSync(OUT, `{\n${Object.entries(data).map(([k, v]) => `"${k}": ${lines(v)}`).join(",\n")}\n}\n`);
console.log(
  `sweph ${sweph.version()} → ${OUT}\n` +
    Object.entries(data).map(([k, v]) => `  ${k}: ${v.length}`).join("\n")
);
