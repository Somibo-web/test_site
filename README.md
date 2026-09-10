# Kundali

A technical validation tool: enter birth details, compute planetary
positions with **Swiss Ephemeris** and fetch small-body positions from
**NASA/JPL Horizons**, convert them to **sidereal** coordinates (Lahiri or
Krishnamurti/KP), calculate **Rashi / Nakshatra / Pada** and **KP
Star/Sub/Sub-Sub Lord**, plus **Panchang**, **Vimshottari Dasha** and
**Ashtakavarga**, and render a **North Indian style Kundali** — with every
intermediate value visible, so the result can be checked, field by field,
against any reference chart.

This is a calculation-validation prototype, not a predictions/interpretation
product.

## 1. Project purpose

Answer one question with full traceability: *can we reproduce a reference
Kundli's planetary positions using JPL Horizons plus our own sidereal /
Nakshatra calculations?* Every number on screen — tropical longitude,
ayanamsa, sidereal longitude, house, Nakshatra/Pada — is inspectable, and
nothing is ever a hardcoded or fabricated value. If a position can't be
calculated (e.g. no network path to JPL), the app says so; it does not
invent a number.

## 2. Architecture

```
app/
  page.tsx                    Single-page dashboard (client component)
  api/
    kundli/calculate/route.ts POST — runs the full pipeline
    jpl/test/route.ts         GET  — "is JPL reachable right now?"
components/
  kundli/  BirthDetailsForm, KundliChart, PlanetTable, CalculationDetails,
           PanchangPanel, DashaPanel, AshtakavargaPanel, TransitPanel,
           ExportPdfButton, JplDebugPanel, JplStatusBadge
  ui/      Hand-rolled shadcn-style primitives (Radix + Tailwind)
lib/
  jpl/         horizons.ts (raw HTTP client), targets.ts (object config),
               parser.ts (response -> normalized shape)
  ephemeris/   provider.ts (interface), jplProvider.ts (real, default),
               mockProvider.ts (DEMO DATA — NOT JPL, UI dev only),
               cachingProvider.ts (decorator), index.ts (factory)
  astrology/   sidereal.ts, rashi.ts, nakshatra.ts, houses.ts,
               ascendant.ts, nodes.ts, coordinates.ts, kp.ts,
               cusps.ts, bhava.ts, navamsa.ts, ashtakavarga.ts,
               dasha.ts, panchang.ts, panchangTimes.ts
  kundli/      pipeline.ts (orchestrates the whole calculation),
               transitPipeline.ts, schema.ts (Zod request validation)
types/         astrology.ts, jpl.ts
__tests__/     unit tests + one integration test against a real fixture
```

The frontend **never** calls JPL directly — every request goes through
`POST /api/kundli/calculate`, which is the only place that talks to
`lib/ephemeris`.

## 3. How JPL Horizons works (for this app)

Horizons is a real-time **ephemeris calculation service**, not a live
telescope feed. It computes where a body was/is/will be at a requested
instant. This app requests **OBSERVER** ephemerides with
`QUANTITIES=31` — the observer-centered, apparent, ecliptic-of-date
longitude/latitude (light-time + gravitational deflection + stellar
aberration corrected). That "ecliptic-of-date" longitude is the tropical
longitude this app's sidereal-conversion pipeline expects as input.

Small bodies (the three test objects, or any custom designation) are looked
up with `COMMAND='DES=<designation>;'`. Major planets and the Moon use their
numeric JPL body ID directly (Sun=10, Moon=301, Mercury=199, … Pluto=999).

### Observer vs Vectors

- **OBSERVER** (what this app uses by default): apparent RA/DEC, ecliptic
  lon/lat, distances, angular rates, as seen from a chosen center. This is
  the direct route to a usable tropical longitude.
- **VECTORS**: Cartesian state vectors (position + velocity) in a chosen
  reference frame/plane (`REF_PLANE=ECLIPTIC`). `lib/jpl/horizons.ts`
  exposes `buildVectorsUrl()` as a documented, supported alternative for a
  future geometric-longitude pipeline — it is not the default and returns a
  fundamentally different kind of data than OBSERVER. Do not conflate them.

### Geocentric vs Topocentric

- Geocentric (default): `CENTER='500@399'` — Earth's geocenter.
- Topocentric: `CENTER='coord@399'` with `SITE_COORD='{lon},{lat},{elev_km}'`
  — the exact birth location. Selected via the "Calculation Mode" radio in
  the Birth Details form; the app never silently switches between the two.

## 4. Lahiri sidereal conversion

`lib/astrology/sidereal.ts` computes the Lahiri ayanamsa fresh for every
Julian Day — a reference value at J2000.0 (23.85675°) plus the IAU 2006
general precession rate (5028.796195 arcsec/Julian century), not a fixed
constant subtracted from every longitude. `siderealLongitude =
normalize(tropicalLongitude - ayanamsa)`. The method string is included in
every API response (`ayanamsa.method`) so a discrepancy against a reference
chart is traceable to its source. For arcsecond-level agreement with
Swiss Ephemeris's own Lahiri mode, swap this module for a direct Swiss
Ephemeris call (see §15, "Adding another ephemeris provider").

## 5. Rashi / Nakshatra / Pada

- Rashi: `floor(siderealLongitude / 30)`, 12 signs × 30°, English + Sanskrit
  names (`lib/astrology/rashi.ts`).
- Nakshatra: 27 × 13°20′ (`lib/astrology/nakshatra.ts`).
- Pada: 4 × 3°20′ per Nakshatra.
- Houses: **Whole Sign only** (`lib/astrology/houses.ts`) — the Ascendant's
  Rashi is House 1, and each following Rashi in zodiacal order is the next
  house. The North Indian chart component has **fixed house positions on
  screen**; it is the Rashi that rotates into each position according to
  the Ascendant. `KundliChart.tsx` never recomputes a house — it only reads
  the `house` field already present on each object from the pipeline, so
  the chart and the planetary table are always reading the same canonical
  data.

### KP Star Lord / Sub Lord / Sub-Sub Lord

`lib/astrology/kp.ts` implements the standard Krishnamurti Paddhati
subdivision: each 13°20′ Nakshatra is split into 9 unequal segments
proportional to the Vimshottari Dasha's 120-year cycle (Ketu 7, Venus 20,
Sun 6, Moon 10, Mars 7, Rahu 18, Jupiter 16, Saturn 19, Mercury 17 years) to
get the **Sub Lord**, and each Sub Lord's own span is subdivided the same
way again to get the **Sub-Sub Lord**. At every level the 9-lord cycle
restarts from the ruling lord one level up — the Sub sequence starts from
the Star Lord, the Sub-Sub sequence starts from the Sub Lord — rather than
a fixed order every time. This is purely geometric (input: a sidereal
longitude, nothing else), so it's computed identically for the Ascendant,
every planet, Rahu/Ketu, and Kuber/Vishwakerma/Manmatha, and appears as
three columns in the Planetary Positions table and a dedicated "KP Lords"
tab in Calculation Details.

## 6. Rahu / Ketu

Rahu/Ketu are not JPL targets — JPL has no "lunar node" body to query. They
are computed from the **Mean Node** formula (Meeus, *Astronomical
Algorithms*), the same family Swiss Ephemeris's `MEAN_NODE` mode
implements. This choice (Mean, not True, Node) is explicit and appears in
every Rahu/Ketu result's `source`/`notes` fields — it is never picked
silently.

## 7. Ascendant

Also not a JPL query — the Ascendant is computed from a standard spherical-
astronomy formula (`lib/astrology/ascendant.ts`): Julian Day → Greenwich
Mean Sidereal Time → Local Sidereal Time (RAMC) → mean obliquity of the
ecliptic → `atan2`-based ascendant formula, then converted to sidereal the
same way every other object is.

## 8. The Kuber / Vishwakerma / Manmatha minor bodies — known open question

This app's default target set includes three JPL small-body designations
per the technical spec that drove this build. They were originally labeled
`X`/`Y`/`Z` in the spec and in this app's UI; the display labels were later
renamed to match the client's original requirements-call naming:

```
Kuber       → 2007 RH283   (formerly labeled X)
Vishwakerma → 1999 JV127   (formerly labeled Y)
Manmatha    → 2008 FC76    (formerly labeled Z)
```

**Important, carried over from the surrounding project's validation work:**
there is a documented, unresolved conflict between (a) this designation
mapping, which is explicit in the technical spec, and (b) separate project
notes from the client's original requirements call, which describe the
three "custom asteroids" as *Sun-relative calculated points* named Kubera,
Manmatha, and Vishwakarma — not physical JPL bodies at all. All three JPL
designations above are real, verified centaurs (orbiting between Jupiter
and Neptune) but none has ever been assigned an official name, and nothing
public connects them to Vedic astrology. This app implements the JPL-
designation interpretation because that's what the technical spec
explicitly specifies, and surfaces it as-is under the client's preferred
display names — it does not resolve or paper over the identity conflict.
See `lib/jpl/targets.ts` for the in-code note, and treat any
Kuber/Vishwakerma/Manmatha result as unverified until that question is
settled.

## 9. Network limitation in this build/dev environment

This project was built and tested inside a sandboxed cloud container whose
outbound network access is restricted to a small domain allowlist (package
registries + anthropic.com) — `ssd.jpl.nasa.gov` is not reachable from it.
`GET /api/jpl/test` in this environment therefore correctly reports
`"connected": false` with the real HTTP 403 and the exact request URL that
was attempted — this is the app behaving correctly (honest failure
reporting), not a bug. In a normal deployment environment with open
outbound internet access, `JplHorizonsProvider` will reach the real API
with no code changes. This was verified end-to-end: the pipeline was smoke
tested against the real production build, confirming that (a) formula-based
objects (Ascendant, Rahu, Ketu) compute correctly without any network
access, (b) real JPL failures are surfaced as per-object warnings rather
than fabricated positions, and (c) the mock provider path is unmistakably
labeled `"DEMO DATA — NOT JPL"` wherever it appears in a response.

## 10. Install & run

```bash
npm install
cp .env.local.example .env.local   # edit if needed; JPL needs no API key
npm run dev                        # http://localhost:3000
```

Production build:

```bash
npm run build
npm run start
```

## 11. Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `JPL_HORIZONS_BASE_URL` | `https://ssd.jpl.nasa.gov/api/horizons.api` | Override only if JPL changes endpoints or you proxy the request. |
| `EPHEMERIS_PROVIDER` | `hybrid` | `hybrid` (default: Swiss for the Sun/Moon/planets, JPL for Chiron and Kuber/Vishwakerma/Manmatha), `swiss`, `jpl`, or `mock` (DEMO DATA — NOT REAL, for UI dev without network access). |

No API key is required or invented for the public Horizons endpoint.

## 12. API endpoints

### `POST /api/kundli/calculate`

Request:

```json
{
  "birthDate": "1986-01-01",
  "birthTime": "04:06:00",
  "timezone": "Asia/Kolkata",
  "latitude": 19.0760,
  "longitude": 72.8777,
  "elevation": 14,
  "calculationMode": "geocentric",
  "selectedTargets": ["Sun", "Moon", "Rahu", "Ketu", "2007 RH283"],
  "includeMinorBodies": true,
  "provider": "jpl"
}
```

Response (abbreviated):

```json
{
  "birthDetails": { "...": "..." },
  "utcDateTime": "1985-12-31T22:36:00.000Z",
  "julianDayUt": 2446431.4416666667,
  "ayanamsa": { "value": 23.661, "method": "Lahiri (...)" },
  "ascendant": { "rashi": "Scorpio", "degree": 3, "minute": 43, "...": "..." },
  "planets": [ { "name": "Sun", "source": "NASA/JPL Horizons (...)", "...": "..." } ],
  "chart": { "ascendant": { "...": "..." }, "houses": [ { "house": 1, "rashi": "Scorpio", "objects": ["Me", "Sa"] } ] },
  "jplRequests": [ { "target": "Sun", "url": "https://ssd.jpl.nasa.gov/...", "ephemType": "OBSERVER" } ],
  "warnings": []
}
```

If a target's JPL request fails, it's omitted from `planets` and a
human-readable message is appended to `warnings` — e.g.
`"Sun: JPL Horizons did not return a valid position for \"Sun\". (Horizons responded with HTTP 403)"`.
Never a fabricated position.

### `GET /api/jpl/test`

Pings Horizons for the Sun's current position. Response:
`{ "connected": true|false, "requestUrl": "...", "latencyMs": 123, "error"?: "..." }`.
Drives the header's "JPL Connected / JPL Offline" badge.

## 13. Which ephemeris answers for which object

The ephemeris source is **not a user choice** — it is selected per object by
capability (`lib/ephemeris/hybridProvider.ts`):

| Object | Source |
| --- | --- |
| Sun, Moon, Mercury … Pluto | Swiss Ephemeris, locally, no network |
| Chiron, 2007 RH283 (Kuber), 1999 JV127 (Vishwakerma), 2008 FC76 (Manmatha) | JPL Horizons, over the network |
| Rahu / Ketu | Neither — formula-derived (`lib/astrology/nodes.ts`) |
| Ascendant, cusps | Neither — formula-derived (`ascendant.ts`, `cusps.ts`) |

Offering the choice in the UI meant one branch always produced warnings
instead of positions: Swiss's zero-config Moshier mode has no small-body
ephemeris, and routing the Sun through JPL costs a network round-trip for a
number the machine can compute exactly.

**Mixing two ephemerides is only valid if both are asked for the same
quantity, in the same frame, from the same origin.** All three are matched:

| Requirement | Swiss Ephemeris | JPL Horizons |
| --- | --- | --- |
| Quantity/plane | `calc_ut()` with no frame flags → apparent ecliptic lon/lat | `EPHEM_TYPE=OBSERVER`, `QUANTITIES=31` (ObsEcLon/ObsEcLat), not R.A./Dec |
| Equinox | Ecliptic of date (`SEFLG_J2000` never passed) | True ecliptic and equinox of date |
| Origin (geocentric) | Library default geocentre | `CENTER=500@399` |
| Origin (topocentric) | `set_topo()` + `SEFLG_TOPOCTR` | `CENTER=coord@399` + `SITE_COORD` |

Both are therefore **tropical**. The sidereal conversion happens once, in
`runKundliPipeline()`, subtracting the same per-Julian-Day ayanamsa from
every object regardless of source — so no provider is ever handed an
ayanamsa and a sidereal mismatch between them is impossible by construction.

Verified empirically, not just by inspection — Mars, 1986-01-01 02:00 UTC,
geocentric: Swiss gives 220.6217112°, JPL gives 220.6216952°, a difference of
**0.058 arcseconds**. A J2000-vs-of-date frame mismatch would show as roughly
0.19° (~690″) at that epoch.

Swiss Ephemeris could instead compute the small bodies from orbital elements
in `seorbel.txt`, putting everything behind one library. That is deliberately
not done: it means shipping hand-entered elements whose epoch goes stale and
integrating them locally, rather than reading JPL's own numerically
integrated solution for the same body.

## 14. JPL fair-use considerations

Per Horizons' documented policy: only one request in flight at a time, no
simultaneous bursts. `JplHorizonsProvider.getPositions()` and
`fetchHorizonsSequential()` process targets **sequentially**, never with
`Promise.all`. `CachingEphemerisProvider` additionally memoizes results
in-memory (server-side, TTL-bounded, keyed by target + UTC time + mode +
coordinates) so repeat requests for the same exact position don't hit
Horizons again.

## 15. Adding another ephemeris provider

Implement `EphemerisProvider` (`lib/ephemeris/provider.ts`):

```ts
class MpcProvider implements EphemerisProvider {
  readonly name = "Minor Planet Center";
  async getPosition(target, utcDateTime, mode, observer) { /* ... */ }
  async getPositions(targets, utcDateTime, mode, observer) { /* ... */ }
}
```

Wire it into the factory in `lib/ephemeris/index.ts`. Nothing else in the
app needs to change — `lib/kundli/pipeline.ts` only depends on the
interface, not on any concrete provider.

## 16. Testing

```bash
npm run test        # vitest — unit tests + one integration test
npm run typecheck    # tsc --noEmit, strict mode
npm run lint
```

Covers: longitude normalization, Lahiri ayanamsa/tropical→sidereal, Rashi
boundaries, Nakshatra/Pada boundaries, KP Star/Sub/Sub-Sub Lord (including
regression cases pinned to Kuber/Vishwakerma/Manmatha's already-verified values), angular
difference (0°/360° wraparound), timezone conversion (including DST), one
integration test parsing a real captured Horizons OBSERVER response fixture
end-to-end, and small-body identity lookup (`horizons_lookup.api`) against
captured real response fixtures. 34 tests total, all passing as of this build.

## 17. JPL precision verification (2026-08-26)

Per the "JPL Horizons Precise Planet and Minor Planet Position Integration"
spec, this section is the required verification report: live JPL Horizons
data fetched for the test case (1986-01-01 04:06 IST Mumbai → 1985-12-31
22:36 UTC) via browser automation (this sandbox cannot reach
`ssd.jpl.nasa.gov` directly — see §9), compared against this app's own
calculation method and against the reference chart.

**1-2. Provider file:** No structural changes — `lib/ephemeris/jplProvider.ts`
already implemented geocentric OBSERVER queries against the correct target
IDs. Two real gaps found and fixed:
- `lib/jpl/horizons.ts`: `isoToHorizonsTime()` was truncating the birth time
  to `HH:MM`, silently dropping seconds before the request ever reached
  Horizons — a real (if usually small) precision bug for any birth time with
  non-zero seconds. Now formats and sends `HH:MM:SS`, verified against a live
  Horizons response that it correctly echoes back the requested second and
  emits an `HR:MN:SS` column.
- Added `lib/jpl/lookup.ts` (`verifySmallBodyDesignation`), wired into
  `JplHorizonsProvider.getPosition()`: every small-body designation is now
  verified against `horizons_lookup.api` *before* a position is requested.
  An unresolved or ambiguous designation throws `unsupported_object:` rather
  than silently proceeding — per spec §5/§21.

**3. Minor planet identifiers verified live:**

| Designation | JPL resolves to | SPK-ID |
|---|---|---|
| 2007 RH283 | `523620 (2007 RH283)` | 20523620 |
| 1999 JV127 | `(1999 JV127)` (no permanent number) | — |
| 2008 FC76 | `281371 (2008 FC76)` | — |

**4. Request format:** `format=text`, `COMMAND='<id>'` (major bodies) or
`COMMAND='DES=<designation>;'` (small bodies, `;` and space percent-encoded),
`EPHEM_TYPE='OBSERVER'`, `CENTER='500@399'`, `QUANTITIES='31'` (apparent
ecliptic-of-date lon/lat), single-minute window bracketing the exact instant.

**5-7. Coordinate system / time scale / center:** Geocentric ecliptic-of-date
apparent longitude (`ObsEcLon`), UTC, Earth geocenter (`500@399`) — matches
spec §8/§9 exactly.

**8. Tropical → Lahiri → sidereal:** unchanged, already separated
(`lib/astrology/sidereal.ts`); independently confirmed accurate to 1.25
arcseconds against Swiss Ephemeris's own Lahiri value for this JD.

**9-10. Test results / comparison — existing app calculation vs. live JPL
(both geocentric, same instant):**

| Object | App (pre-verification) | Live JPL (tropical) | Match |
|---|---|---|---|
| Mars | 220.5351° | 220.5351280° | Exact (< 0.0001°) |
| Neptune | 273.5843° | 273.5842553° | Exact (< 0.0001°) |
| Pluto | 216.9111° | 216.9110284° | Exact (< 0.0001°) |
| 2007 RH283 (X) | 193.1517° | 193.1517213° | Exact |
| 1999 JV127 (Y) | 149.3198° | 149.3198394° | Exact |
| 2008 FC76 (Z) | 213.2978° | 213.2977870° | Exact |

**11. Neptune vs. reference chart:** confirmed a real ~37′ difference
between live JPL (sidereal Sagittarius 9°55′22″) and the
reference chart's stated 9°18′. Live JPL data rules out an ephemeris-source
or precision explanation on our side — the discrepancy is not in this app's
pipeline.

**12. Pluto vs. reference chart:** confirmed a real ~11° difference between
live JPL (sidereal Libra 13°14′58″) and the reference chart's stated 24°11′.
Same conclusion: live NASA data matches this app's prior calculation to
better than a thousandth of a degree, so the discrepancy originates in
whatever produced the reference chart, not in this pipeline. Per spec §20,
this app's JPL-backed value is preserved rather than adjusted to match the
reference.

**13. X/Y/Z results** (this verification pass predates the display-label
rename in §8; "X/Y/Z" below refers to the same three objects now shown as
Kuber/Vishwakerma/Manmatha): all three sidereal longitudes reproduced
exactly by live JPL data (see table above). This confirms the
*calculation* for these three designations is correct. It does **not**
confirm the three designations are the correct *identity* match for the
reference chart's "X/Y/Z" labels — that question (§8 above) remains open
and requires source material from the reference chart's own documentation
or vendor.

**14. Unresolved discrepancies:** the Kuber/Vishwakerma/Manmatha (X/Y/Z)
identity question (see §8); no other unresolved discrepancies as of this
verification pass.

**15. Assumptions made:** none beyond what's already documented — the
verification used the app's existing default configuration (geocentric,
OBSERVER/QUANTITIES=31, Lahiri). No values were adjusted to force agreement
with the reference chart, per spec §15/§20/§25.
