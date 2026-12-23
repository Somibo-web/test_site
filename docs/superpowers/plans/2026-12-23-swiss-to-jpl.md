# Swiss Ephemeris to NASA JPL Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove the `sweph` dependency and calculate everything it did from NASA JPL's DE440s file, without changing any chart result in a visible way.

**Architecture:** A small TypeScript reader evaluates `de440s.bsp` directly, and our own code applies light-time, deflection, aberration, precession and nutation. Swiss is used one last time to record a baseline, which every replacement is tested against, and is removed only at the end. Chiron, Kuber, Vishwakerma and Manmatha stay on JPL Horizons.

**Tech Stack:** Next.js 16, TypeScript, Vitest, JPL DE440s (SPK type 2).

**Spec:** none. This plan follows the decision in conversation on 2026-12-23: move from Swiss to NASA JPL to avoid the Swiss licence.

## Decisions to confirm before starting

| Decision | Choice | Why |
|---|---|---|
| How to read JPL data | Own TypeScript reader, not the SPICE toolkit | No Python or native code on the server, and no toolkit redistribution permission needed |
| Data file | `de440s.bsp` (31 MB, 1849 to 2150), not `de440.bsp` (114 MB) | Same solution, shorter span, covers birth dates in use |
| Mars to Pluto | System barycentres | DE440s has no body centres for these; difference under 0.1″ on the dates tested |

## Global Constraints

- Sidereal longitude within 1″ of the Swiss baseline for Sun to Pluto, 1900 to 2100.
- Sunrise and sunset within 30 s of the baseline; moonrise and moonset within 60 s.
- No code, constants file or data copied from Swiss Ephemeris. Nutation coefficients come from ERFA `nut80.c` (BSD-3; keep its notice).
- `de440s.bsp` is not committed. SHA-256: `c1c7feeab882263fc493a9d5a5b2ddd71b54826cdf65d8d17a76126b260a49f2`.
- Lahiri ayanamsa, Rahu/Ketu, Ascendant and cusps are unchanged.
- Read `node_modules/next/dist/docs/` before changing Next.js config (see `AGENTS.md`).
- Work on branch `feature/swiss-to-jpl`.

## Review Focus

1. A birth before 1972: the clock correction (ΔT) comes from a formula, not leap seconds. Expect the same Moon sub-sub lord as before. (Tasks 1, 3)
2. A date outside 1849 to 2150: expect a clear "date not supported" error, not a wrong chart. (Task 2)
3. The data file is missing or half downloaded: expect a startup error naming the file and the fetch command. (Task 2)
4. A body within 1″ of a sign, Nakshatra or KP boundary: results may flip; expect the comparison to list each one, not hide it. (Task 8)
5. A polar latitude where the Sun does not rise: expect `null` times and the existing warning. (Task 7)

## File Structure

| File | Responsibility |
|---|---|
| `scripts/record-swiss-baseline.mjs` | Write the baseline (deleted in Task 8) |
| `scripts/fetch-de440s.mjs` | Download and verify the data file |
| `lib/astronomy/spk.ts` | Read the SPK file |
| `lib/astronomy/time.ts` | UT to TT |
| `lib/astronomy/frames.ts` | Precession, nutation, sidereal time |
| `lib/astronomy/apparent.ts` | Apparent ecliptic-of-date positions |
| `lib/astronomy/riseSet.ts` | Rise and set times |
| `lib/ephemeris/deProvider.ts` | `EphemerisProvider` over the above |

---

### Task 1: Record the Swiss baseline

**Files:** Create `scripts/record-swiss-baseline.mjs`, `__tests__/fixtures/swiss-baseline.json`

**Interfaces — Produces:** JSON `{ positions: {utc, body, lon, lat, speed, topo?}[], ayanamsa: {jdUt, value}[], riseSet: {utc, lat, lon, elevation, sunrise, sunset, moonrise, moonset}[], charts: {input, response}[] }`

- [ ] **Step 1:** Write the script. Seeded random generator (seed 1), so reruns match. 2,000 instants 1900 to 2100 for ten bodies (200 of them topocentric); 200 rise/set cases between latitudes 8 and 37 plus five above 70; 200 full `/api/kundli/calculate` responses with `provider: "swiss"` and `ayanamsa: "krishnamurti"`, at least 60 of them born before 1972.
- [ ] **Step 2:** Start the app, run `node scripts/record-swiss-baseline.mjs`. Expected: the fixture file is written; a second run produces no diff.
- [ ] **Step 3:** Commit: `test: record Swiss Ephemeris baseline`

### Task 2: Fetch and read DE440s

**Files:** Create `scripts/fetch-de440s.mjs`, `lib/astronomy/spk.ts`, `__tests__/spk.test.ts`; modify `package.json` (`"postinstall": "node scripts/fetch-de440s.mjs"`), `.gitignore` (`data/*.bsp`)

**Interfaces — Produces:**
- `openSpk(path: string): Spk`
- `Spk.state(target: number, etSeconds: number): { position: [number, number, number]; velocity: [number, number, number] }` — km and km/s, relative to the solar system barycentre, ICRF. `etSeconds` is TDB seconds past J2000.
- Targets: `1, 2, 4..9, 10, 199, 299, 301, 399`

- [ ] **Step 1:** Fetch script: source `https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/planets/de440s.bsp`, destination `data/de440s.bsp`; download to a temporary name, check the SHA-256, then rename. Skip if already correct.
- [ ] **Step 2:** Write failing tests:

```ts
it("places Earth about 1 AU from the Sun at J2000", () => {
  const e = spk.state(399, 0).position, s = spk.state(10, 0).position;
  const au = Math.hypot(e[0]-s[0], e[1]-s[1], e[2]-s[2]) / 149597870.7;
  expect(au).toBeCloseTo(0.98333, 4);
});
it("has a velocity that matches the position change", () => {
  const a = spk.state(301, -30).position, b = spk.state(301, 30).position;
  expect(spk.state(301, 0).velocity[0]).toBeCloseTo((b[0]-a[0])/60, 6);
});
it("rejects dates outside the file", () => {
  expect(() => spk.state(10, 200 * 365.25 * 86400)).toThrow(/date not supported/i);
});
it("names the file and the fix when it is missing", () => {
  expect(() => openSpk("data/none.bsp")).toThrow(/none\.bsp.*fetch-de440s/s);
});
```

- [ ] **Step 3:** Run `npx vitest run __tests__/spk.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 4:** Implement. File layout the reader needs:
  - DAF, little-endian, 1024-byte records, addresses count 8-byte words from 1.
  - File record: `ND=2`, `NI=6`, first summary record number at byte 76.
  - Summary record: next, previous, count (doubles), then 40-byte summaries: start, end (doubles); target, centre, frame, type, first address, last address (int32).
  - Type 2 segment: its last four doubles are `INIT, INTLEN, RSIZE, N`; each record is `MID, RADIUS, X[], Y[], Z[]` Chebyshev coefficients. Velocity is the series derivative divided by `RADIUS`.
  - Chain centres until 0 (for example 301 → 3 → 0).
- [ ] **Step 5:** Run the tests. Expected: PASS. Commit: `feat: read JPL DE440s`

### Task 3: Time scales

**Files:** Create `lib/astronomy/time.ts`, `__tests__/astronomyTime.test.ts`

**Interfaces — Produces:** `deltaTSeconds(jdUt: number): number`, `jdTtFromUt(jdUt: number): number`, `etSeconds(jdTt: number): number` (`(jdTt - 2451545) * 86400`; the TDB−TT difference of under 2 ms is ignored)

- [ ] **Step 1:** Write failing tests: ΔT is 29.1 s ±1 at 1950.0, 63.8 s ±0.5 at 2000.0, 69.2 s ±1.5 at 2025.0.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement: from 1972 to the last published leap second, `32.184 + TAI−UTC` from a table; outside that, the Espenak–Meeus polynomials published by NASA. Years after the table use 69.2 s until 2030, then the polynomial.
- [ ] **Step 4:** Run. Expected: PASS. Commit: `feat: add UT to TT conversion`

### Task 4: Precession, nutation, sidereal time

**Files:** Create `lib/astronomy/frames.ts`, `__tests__/frames.test.ts`

**Interfaces — Produces:**
- `precessionMatrix(jdTt: number): number[][]` (IAU 1976, J2000 to date)
- `nutation(jdTt: number): { dpsi: number; deps: number }` (IAU 1980, radians)
- `meanObliquity(jdTt: number): number` (IAU 1980, radians)
- `gast(jdUt: number, jdTt: number): number` (radians)

- [ ] **Step 1:** Write failing tests from ERFA's published check values for `eraNut80` and `eraPmat76` (`t_erfa_c.c`), to 1e-12; plus `dpsi` at JD 2451545.0 is −13.93″ ±0.02.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement with the 106-term table ported from ERFA.
- [ ] **Step 4:** Run. Expected: PASS. Commit: `feat: add precession and nutation`

### Task 5: Apparent positions and the DE provider

**Files:** Create `lib/astronomy/apparent.ts`, `lib/ephemeris/deProvider.ts`, `__tests__/apparent.test.ts`

**Interfaces:**
- Consumes: `Spk.state`, `jdTtFromUt`, `etSeconds`, `precessionMatrix`, `nutation`, `meanObliquity`, `gast`
- Produces: `apparentEcliptic(body: BodyName, jdUt: number, observer?: ObserverLocation): { longitude: number; latitude: number; distanceAu: number; speedDegPerDay: number }` (degrees); `class DeEphemerisProvider implements EphemerisProvider` with `supportsTarget(target): boolean` for Sun to Pluto

- [ ] **Step 1:** Write failing tests. Against JPL Horizons, geocentric, `2000-01-01T12:00Z`, each within 1″: Sun 280.368909, Moon 223.323786, Mercury 271.889270, Venus 241.565779, Mars 327.963292, Jupiter 25.253074, Saturn 40.395649, Uranus 314.809174, Neptune 303.193000, Pluto 251.454764. At `1985-12-31T22:36Z`: Sun 280.206684, Moon 154.305564. Then every `positions` row of the baseline within 1″, speed within 0.001°/day.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement, in this order (the order matters):
  1. Observer = Earth (399), plus the site vector rotated by `gast` when topocentric.
  2. Light-time: repeat `body(t − τ) − observer(t)` until τ changes by under 1e-8 days.
  3. Gravitational deflection by the Sun (not for the Sun itself).
  4. Aberration using the observer's velocity relative to the barycentre.
  5. Precess to date, rotate to the mean ecliptic, add `dpsi` to longitude.
  Speed is the difference of positions half a day either side.
- [ ] **Step 4:** Run. Expected: PASS. If a body misses 1″, report the size and pattern; do not widen the tolerance.
- [ ] **Step 5:** Commit: `feat: add JPL DE ephemeris provider`

### Task 6: KP ayanamsa

**Files:** Modify `lib/astrology/sidereal.ts`; test `__tests__/sidereal.test.ts`

**Interfaces — Produces:** `krishnamurtiAyanamsa(julianDayUt: number): number` (same signature as now)

- [ ] **Step 1:** Write failing tests, each within 1″: JD 2415020.5 → 22.36852076; 2433282.5 → 23.06095519; 2446431.5 → 23.56210952; 2451545.0 → 23.75637017; 2461397.0 → 24.13978548; 2488069.5 → 25.15832976. Add every `ayanamsa` row of the baseline.
- [ ] **Step 2:** Replace the `sweph` calls with:

```ts
const T = (jdTtFromUt(julianDayUt) - 2451545) / 36525;
const precession = (5028.796195 * T + 1.1054348 * T * T) / 3600;
return normalizeDegrees(23.76024004 + precession + nutation(jdTtFromUt(julianDayUt)).dpsi * 180 / Math.PI);
```

`23.76024004` is the mean value at J2000 measured from the current app. Without the nutation term this formula matched it to 0.001″ at six dates from 1900 to 2100.

- [ ] **Step 3:** Run `npx vitest run __tests__/sidereal.test.ts`. Expected: PASS. Update the method label and the file comment to drop "Swiss". Commit: `feat: compute KP ayanamsa without sweph`

### Task 7: Rise, set and Panchang

**Files:** Create `lib/astronomy/riseSet.ts`, `__tests__/riseSet.test.ts`; modify `lib/astrology/panchangTimes.ts`

**Interfaces:**
- Consumes: `apparentEcliptic`, `gast`, `meanObliquity`, `nutation`
- Produces: `riseOrSet(fromJdUt: number, body: "Sun" | "Moon", geo: { longitude: number; latitude: number; elevation: number }, which: "rise" | "set"): number | null` (JD UT)

- [ ] **Step 1:** Write failing tests over the baseline `riseSet` rows: Sun within 30 s, Moon within 60 s, `null` exactly where the baseline is `null`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement: topocentric altitude of the upper limb (semi-diameter from distance; Sun radius 696000 km, Moon 1737.4 km) with 34′ refraction at the horizon; scan 24 h in 1 h steps, then bisect each crossing to 1 s. Search up to 2 days ahead, as Swiss returns the next event.
- [ ] **Step 4:** In `panchangTimes.ts` use `apparentEcliptic` and `riseOrSet`; change `method` and `sourceLongitudes.source` text.
- [ ] **Step 5:** Run `npx vitest run __tests__/riseSet.test.ts __tests__/panchang.test.ts`. Expected: PASS. Commit: `feat: compute Panchang from JPL data`

### Task 8: Switch over, compare, remove Swiss

**Files:** Modify `lib/ephemeris/hybridProvider.ts`, `lib/ephemeris/index.ts`, `lib/kundli/schema.ts` (both `provider` enums: `"swiss"` becomes `"de"`), `lib/kundli/pipeline.ts`, `app/layout.tsx`, `app/page.tsx`, `components/kundli/BirthDetailsForm.tsx`, `next.config.ts`, `package.json`, `README.md`, `PROJECT_DOCUMENTATION.md`, `__tests__/hybridProvider.test.ts`; create `__tests__/chartsAgainstSwiss.test.ts`; delete `lib/ephemeris/swissEphemerisProvider.ts`, `scripts/record-swiss-baseline.mjs`

- [ ] **Step 1:** Route Sun to Pluto to `DeEphemerisProvider` in the hybrid provider; update its test. Make sure the deployed server includes `data/de440s.bsp`.
- [ ] **Step 2:** Write the chart test: run all 200 baseline inputs through `runKundliPipeline`. Every sign, Nakshatra, pada, house and KP lord must match, unless that longitude or cusp is within 1″ of the boundary; print each such case.
- [ ] **Step 3:** Run it. Expected: PASS, with the boundary list in the output. Show that list to the owner before going on.
- [ ] **Step 4:** Remove `sweph` (`npm uninstall sweph`), its `serverExternalPackages` entry, the old provider and the script. Replace "Swiss Ephemeris" in visible text with "NASA JPL DE440".
- [ ] **Step 5:** Run `npm run typecheck && npm test && npm run build`. Expected: all pass. `git grep -i "sweph" -- app lib components package.json` returns nothing.
- [ ] **Step 6:** Run the app. Calculate one geocentric and one topocentric chart, a transit, and a PDF export, and compare with screenshots taken before the change. Commit: `feat: replace Swiss Ephemeris with NASA JPL`

---

## Added 2026-12-23: BizPandit conventions and live chart

Owner decisions: follow BizPandit's calculation rules (`vedic-astro-api`), calculation rules only, Devyakt the same; add a live current chart.

**Order:** Tasks 1 to 7, then 9, then 8, then 10 and 11. Task 9 needs `sweph`, which Task 8 removes. Tasks 1 to 8 keep the old conventions, so engine differences and convention differences are never mixed.

### Task 9: Record the BizPandit-convention baseline

**Files:** Create `scripts/record-bizpandit-baseline.mjs`, `__tests__/fixtures/bizpandit-baseline.json`

- [ ] With `sweph`, seeded and reproducible: true node (`SE_TRUE_NODE`) longitude and speed at 500 instants 1900 to 2100; 200 ascendant and Placidus cusp cases using geocentric latitude `atan((1 - 0.00669437999014) * tan(lat))`, sidereal under the new KP ayanamsa below; the new ayanamsa at 100 instants. Store Swiss ΔT per row. Commit.

New KP ayanamsa (as in `vedic-astro-api/vedicastro/VedicAstro.py`): `SE_SIDM_KRISHNAMURTI + (10.20 + 0.13703 * (jdUt - 2448079.570139) / 365.25) arcsec`.

### Task 10: Apply BizPandit conventions

**Files:** Modify `lib/astrology/sidereal.ts`, `lib/astrology/nodes.ts`, `lib/astrology/cusps.ts` or `ascendant.ts`, `lib/kundli/pipeline.ts`, `lib/kundli/transitPipeline.ts`, the visible labels; test `__tests__/bizpanditConventions.test.ts`

- [ ] `krishnamurtiAyanamsa` adds the correction above (within 1″ of the Task 9 rows).
- [ ] Rahu is the true (osculating) node computed from the DE440s Moon position and velocity in the ecliptic of date; Ketu is Rahu + 180 (within 60″ of Task 9 rows; report the actual largest difference). Rahu's motion comes from its speed.
- [ ] Ascendant and Placidus cusps use geocentric latitude (within 1″ of Task 9 rows). Rise/set and topocentric positions keep geodetic latitude.
- [ ] KP ayanamsa is the default in the pipeline and UI.
- [ ] Run the app and check one chart. Commit.

### Task 11: Live current chart

**Files:** Modify `app/page.tsx` (reuse the existing chart, table and button components; no new UI components)

- [ ] A "Live" toggle next to "Current Position": while on, recalculate for the present instant at the form's location every 30 seconds, without scrolling or losing the selected row; show the time the positions are for. Stop when toggled off, when the form is edited, or when the tab is hidden. Never overlap requests.
- [ ] Small bodies come from JPL Horizons over the network: refresh them at most every 10 minutes.
- [ ] Run the app and watch two refreshes: the Moon's longitude advances and no errors appear. Commit.
