import { describe, it, expect } from "vitest";
import { runKundliPipeline } from "@/lib/kundli/pipeline";
import { HybridEphemerisProvider } from "@/lib/ephemeris/hybridProvider";
import { apparentEcliptic, NAIF_TARGETS, type BodyName } from "@/lib/astronomy/apparent";
import { tropicalToSidereal } from "@/lib/astrology/sidereal";
import { deltaTSeconds } from "@/lib/astronomy/time";
import { rashiFromSiderealLongitude } from "@/lib/astrology/rashi";
import { nakshatraFromSiderealLongitude } from "@/lib/astrology/nakshatra";
import { kpLordsFromSiderealLongitude } from "@/lib/astrology/kp";
import { navamsaFromSiderealLongitude } from "@/lib/astrology/navamsa";
import type { BirthDetails } from "@/types/astrology";
import baseline from "./fixtures/swiss-baseline.json";

/**
 * The 200 charts recorded from the Swiss-based app, run through the whole
 * pipeline. Every label must match, unless the baseline longitude is closer to
 * the label's boundary than the two calculations differ; each such case is
 * printed. The app's own ΔT is used, and the baseline stores Swiss's, which
 * differs for future dates, so that part of a difference is measured apart.
 */

/**
 * Allowed difference from the baseline at the same ΔT, arcseconds. The wider
 * limits are where the baseline's Moshier theory is known to be off from DE440
 * (see the exceptions in apparent.test.ts, checked there against JPL Horizons).
 */
function limit(name: string, utc: string): number {
  if (name === "Moon") return 3.1;
  if (name === "Neptune" && utc >= "2038") return 2.4;
  if (name === "Pluto" && utc >= "2093") return 1.3;
  return 1;
}

/**
 * Rows where the baseline itself is out by more than its limit. Each must match
 * JPL Horizons instead, within 1″ at Horizons' own ΔT. Values are Horizons
 * quantities 30 and 31, fetched 2026-12-23: Mars near its 1956 close approach
 * seen from Amritsar, and Neptune on the last day before its wider limit.
 */
const HORIZONS_ROWS: Record<string, { deltaT: number; longitude: number }> = {
  "1956-09-29T00:01:01.000Z Mars": { deltaT: 31.176427, longitude: 344.0126192 },
  "2037-12-31T20:07:56.000Z Neptune": { deltaT: 69.183925, longitude: 26.3209608 },
};

const LONGITUDE_LABELS = {
  rashi: (lon: number) => rashiFromSiderealLongitude(lon).rashi.name,
  nakshatra: (lon: number) => nakshatraFromSiderealLongitude(lon).nakshatra,
  pada: (lon: number) => nakshatraFromSiderealLongitude(lon).pada,
  kpStarLord: (lon: number) => kpLordsFromSiderealLongitude(lon).starLord,
  kpSubLord: (lon: number) => kpLordsFromSiderealLongitude(lon).subLord,
  kpSubSubLord: (lon: number) => kpLordsFromSiderealLongitude(lon).subSubLord,
  navamsaRashi: (lon: number) => navamsaFromSiderealLongitude(lon).rashi.name,
};
type LongitudeLabel = keyof typeof LONGITUDE_LABELS;

/** a − b in arcseconds, across 0°/360°. */
const arcsec = (a: number, b: number) => (((a - b + 540) % 360) - 180) * 3600;

/** Arcseconds from `lon` to where `label` next changes, up to a degree away. */
function toBoundary(lon: number, label: (lon: number) => unknown): number {
  const here = label(lon);
  const changes = (d: number) => label((lon + d + 360) % 360) !== here || label((lon - d + 360) % 360) !== here;
  let inside = 0;
  let outside = 1 / 3600;
  while (!changes(outside)) {
    inside = outside;
    outside *= 2;
    if (outside > 1) return Infinity;
  }
  for (let i = 0; i < 40; i++) {
    const middle = (inside + outside) / 2;
    if (changes(middle)) outside = middle;
    else inside = middle;
  }
  return outside * 3600;
}

/** The boundaries a cusp-based house can change at, degrees. */
const houseBoundaries = {
  cuspalHouse: (cusps: number[]) => cusps,
  bhavaChalitHouse: (cusps: number[]) =>
    cusps.map((cusp, i) => {
      const previous = cusps[(i + 11) % 12];
      return (previous + ((cusp - previous + 360) % 360) / 2) % 360;
    }),
};

describe("charts against the Swiss baseline", () => {
  it("has the same labels in all 200 charts, apart from those on a boundary", async () => {
    const provider = new HybridEphemerisProvider();
    const failures: string[] = [];
    const boundaryCases: string[] = [];
    const deltaTOnly: string[] = [];
    const largest: Record<string, { engine: number; total: number; at: string }> = {};
    let compared = 0;
    let checkedAgainstHorizons = 0;
    expect(baseline.charts.length).toBe(200);

    for (const [i, { input, response: want }] of baseline.charts.entries()) {
      const got = await runKundliPipeline({
        provider,
        birthDetails: input as BirthDetails,
        selectedTargetNames: input.selectedTargets,
        includeMinorBodies: input.includeMinorBodies,
        // The conventions the baseline was recorded with.
        ayanamsaMethod: "krishnamurti-uncorrected",
        nodeType: "mean",
        houses: "swissBaseline",
      });
      const chart = `chart ${i} ${want.utcDateTime}${input.calculationMode === "topocentric" ? " topo" : ""}`;
      expect(got.utcDateTime, chart).toBe(want.utcDateTime);
      expect(got.planets.map((p) => p.name).sort(), chart).toEqual(Object.keys(want.planets).sort());

      expect(got.cusps.length, chart).toBe(12);
      expect(want.cusps.length, chart).toBe(12);
      const jdUt = got.julianDayUt!;
      const deltaTChange = deltaTSeconds(jdUt) - want.deltaT;
      const note = (name: string, engine: number, total: number, allowed: number | null) => {
        const worst = (largest[name] ??= { engine: 0, total: 0, at: "" });
        if (Math.abs(engine) > worst.engine) worst.engine = Math.abs(engine);
        if (Math.abs(total) > worst.total) {
          worst.total = Math.abs(total);
          worst.at = chart;
        }
        if (allowed !== null && !(Math.abs(engine) <= allowed)) failures.push(`${chart} ${name}: ${engine.toFixed(2)}″ off`);
      };

      const cuspChange = got.cusps.map((c, h) => {
        const off = arcsec(c.siderealLongitude, want.cusps[h]);
        note("cusps", off, off, 1);
        return Math.abs(off);
      });
      const ascendantOff = arcsec(got.ascendant.siderealLongitude, want.ascendant.siderealLongitude);
      note("Ascendant", ascendantOff, ascendantOff, 1);

      const points = [
        { name: "Ascendant", got: got.ascendant, want: want.ascendant, atSwissDeltaT: got.ascendant.siderealLongitude },
        ...got.planets.map((planet) => {
          const wanted = want.planets[planet.name as keyof typeof want.planets];
          // The pipeline's own longitude, at the app's ΔT. The baseline limit
          // below is applied at the baseline's ΔT, so this ties the two.
          if (Object.hasOwn(NAIF_TARGETS, planet.name)) {
            const recomputed = tropicalToSidereal(
              apparentEcliptic(
                planet.name as BodyName,
                jdUt,
                input.calculationMode === "topocentric" ? input : undefined,
              ).longitude,
              jdUt,
              "krishnamurti-uncorrected",
            ).siderealLongitude;
            const off = arcsec(planet.siderealLongitude, recomputed);
            if (!(Math.abs(off) <= 0.001)) {
              failures.push(`${chart} ${planet.name}: pipeline ${off.toFixed(4)}″ from recomputation`);
            }
          }
          // The same body at the baseline's ΔT. Rahu and Ketu do not use ΔT.
          const atSwissDeltaT = Object.hasOwn(NAIF_TARGETS, planet.name)
            ? tropicalToSidereal(
                apparentEcliptic(
                  planet.name as BodyName,
                  jdUt,
                  input.calculationMode === "topocentric" ? input : undefined,
                  jdUt + want.deltaT / 86400,
                ).longitude,
                jdUt,
                "krishnamurti-uncorrected",
              ).siderealLongitude
            : planet.siderealLongitude;
          const horizons = HORIZONS_ROWS[`${want.utcDateTime} ${planet.name}`];
          if (horizons) {
            checkedAgainstHorizons++;
            const ours = apparentEcliptic(
              planet.name as BodyName,
              jdUt,
              input,
              jdUt + horizons.deltaT / 86400,
            ).longitude;
            const off = arcsec(ours, horizons.longitude);
            if (!(Math.abs(off) <= 1)) failures.push(`${chart} ${planet.name} vs Horizons: ${off.toFixed(2)}″ off`);
          }
          note(
            planet.name,
            arcsec(atSwissDeltaT, wanted.siderealLongitude),
            arcsec(planet.siderealLongitude, wanted.siderealLongitude),
            horizons ? null : limit(planet.name, want.utcDateTime),
          );
          return { name: planet.name, got: planet, want: wanted, atSwissDeltaT };
        }),
      ];

      for (const point of points) {
        const was = point.want as Record<string, unknown>;
        const is = point.got as unknown as Record<string, unknown>;
        const lon = point.want.siderealLongitude;
        const moved = Math.abs(arcsec(point.got.siderealLongitude, lon));
        for (const field of Object.keys(was)) {
          if (field === "siderealLongitude") continue;
          compared++;
          if (is[field] === was[field]) continue;

          const what = `${chart} ${point.name} ${field}: ${was[field]} → ${is[field]}`;
          let distance = Infinity;
          let allowed = 0;
          let sameAtSwissDeltaT = false;
          if (field in LONGITUDE_LABELS) {
            const label = LONGITUDE_LABELS[field as LongitudeLabel];
            distance = toBoundary(lon, label);
            allowed = moved;
            sameAtSwissDeltaT = label(point.atSwissDeltaT) === was[field];
          } else if (field === "house") {
            // Whole sign: the body or the Ascendant crossed a sign boundary.
            const sign = LONGITUDE_LABELS.rashi;
            const body = toBoundary(lon, sign);
            const ascendant = toBoundary(want.ascendant.siderealLongitude, sign);
            const bodyCrossed = body <= moved;
            distance = bodyCrossed ? body : ascendant;
            allowed = bodyCrossed ? moved : Math.abs(ascendantOff);
            sameAtSwissDeltaT = bodyCrossed && sign(point.atSwissDeltaT) === sign(lon);
          } else if (field === "cuspalHouse" || field === "bhavaChalitHouse") {
            const boundaries = houseBoundaries[field](want.cusps);
            distance = Math.min(...boundaries.map((b) => Math.abs(arcsec(lon, b))));
            allowed = moved + Math.max(...cuspChange);
            sameAtSwissDeltaT = Math.abs(arcsec(point.atSwissDeltaT, lon)) < distance;
          }

          if (!(distance <= allowed)) {
            failures.push(`${what}, ${distance.toFixed(2)}″ from a boundary, moved ${moved.toFixed(2)}″`);
            continue;
          }
          const line = `${what} (boundary ${distance.toFixed(2)}″ away, difference ${allowed.toFixed(2)}″)`;
          if (sameAtSwissDeltaT) deltaTOnly.push(`${line}, ΔT differs by ${deltaTChange.toFixed(1)} s`);
          else boundaryCases.push(line);
        }
      }

      const p = got.panchang!;
      for (const [field, is, was] of [
        ["vara", p.vara.name, want.panchang.vara],
        ["tithi", p.tithi.value.name, want.panchang.tithi.name],
        ["paksha", p.tithi.value.paksha, want.panchang.tithi.paksha],
        ["nakshatra", p.nakshatra.value.name, want.panchang.nakshatra.name],
        ["nakshatra pada", p.nakshatra.value.pada, want.panchang.nakshatra.pada],
        ["yoga", p.yoga.value.name, want.panchang.yoga.name],
        ["karana", p.karana.value.name, want.panchang.karana.name],
      ]) {
        compared++;
        if (is !== was) failures.push(`${chart} panchang ${field}: ${was} → ${is}`);
      }
    }

    console.log(
      [
        `${compared} labels compared in ${baseline.charts.length} charts.`,
        `Labels that differ on a boundary (${boundaryCases.length}):`,
        ...boundaryCases,
        `Labels that differ only because of ΔT (${deltaTOnly.length}):`,
        ...deltaTOnly,
        "Largest longitude difference, arcseconds (at the same ΔT / with the app's ΔT):",
        ...Object.entries(largest).map(
          ([name, d]) => `  ${name}: ${d.engine.toFixed(3)} / ${d.total.toFixed(3)} (${d.at})`,
        ),
      ].join("\n"),
    );
    expect(failures).toEqual([]);
    // Per chart: 12 bodies × 11 labels, 7 Ascendant labels and 7 Panchang names.
    expect(compared).toBe(200 * (12 * 11 + 7 + 7));
    expect(checkedAgainstHorizons).toBe(Object.keys(HORIZONS_ROWS).length);
  }, 120_000);
});
