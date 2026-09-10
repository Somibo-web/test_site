# JPL Kundli Lab - Project Documentation

## Overview

JPL Kundli Lab is a technical Kundli (Vedic astrology chart) calculation and validation application. It accepts birth details, obtains tropical ecliptic positions from a selected ephemeris provider, converts them to sidereal coordinates, and presents several chart and validation views.

The project is a calculation and comparison tool, not a prediction or interpretation product. Its guiding rule is traceability: calculation inputs, provider sources, derived values, raw JPL request details, and warnings are retained in the response instead of being silently replaced with estimated data.

## Technology Stack

| Area | Technology |
| --- | --- |
| Framework | Next.js 16 (App Router) |
| Language | TypeScript, strict mode |
| UI | React 19, Tailwind CSS 4, Radix UI primitives, Lucide icons |
| Validation | Zod |
| Primary ephemeris | Swiss Ephemeris via `sweph` in Moshier mode (Sun, Moon, 8 planets) |
| Small-body ephemeris | NASA/JPL Horizons HTTP API (Chiron, Kuber/Vishwakerma/Manmatha) |
| Geocoding | OpenStreetMap Nominatim (server-side proxy) |
| Export | `jspdf`, `jspdf-autotable`, plus native SVG-to-canvas rasterization |
| Testing | Vitest |

## What the Application Calculates

For a birth time and location, the application calculates:

- Tropical ecliptic positions for selectable celestial objects.
- Lahiri or Krishnamurti/KP ayanamsa and sidereal longitudes.
- Ascendant from the supplied time and coordinates.
- Rashi, degree/minute/second, Nakshatra, Pada, and KP Star/Sub/Sub-Sub Lords.
- Whole Sign house placement, Placidus cusps, Cuspal house placement, and Bhava Chalit house placement.
- Navamsa (D9) placement and chart.
- Motion status from longitude speed.
- A natal-relative transit (Gochar) chart at a separate selected date/time.
- Ashtakavarga: the Prastara matrix, the seven Bhinnashtakavargas, and Sarvashtakavarga.
- Vimshottari Dasha from the birth Moon, expandable to Sookshma level.
- Panchang for the birth moment: the five angas with start/end times, sunrise/sunset/moonrise/moonset, and the sunrise-based day divisions.

The selectable targets are the Sun, Moon, Mercury through Pluto, Rahu, Ketu, Chiron, and three configured small bodies: `2007 RH283` (Kuber), `1999 JV127` (Vishwakerma), and `2008 FC76` (Manmatha).

Rahu and Ketu are formula-derived mean lunar nodes; they are not queried from JPL or Swiss Ephemeris. The Ascendant is also formula-derived rather than an ephemeris target.

## Repository Layout

```text
app/
  layout.tsx                         Root layout and page metadata
  page.tsx                           Client-side dashboard and workflow state
  globals.css                        Global styling
  api/
    kundli/calculate/route.ts        Natal calculation endpoint
    kundli/transit/route.ts          Natal-relative transit endpoint
    geocode/pincode/route.ts         Pincode to coordinates lookup endpoint
    jpl/test/route.ts                JPL connectivity diagnostic

components/
  kundli/                            Domain UI: forms, charts, tables, export,
                                     debug, transit, Panchang, Dasha,
                                     Ashtakavarga, and status panels
  ui/                                Reusable Radix/Tailwind UI primitives

lib/
  astrology/                         Time, coordinate, zodiac, house, cusp, KP,
                                     Navamsa, node, and ascendant calculations,
                                     plus Ashtakavarga, Vimshottari Dasha, and
                                     Panchang
  ephemeris/                         Provider interface, JPL, Swiss, mock, cache,
                                     and provider factory
  jpl/                               Horizons request client, parser, lookup, and targets
  kundli/                            Input schemas and natal/transit orchestrators

types/
  astrology.ts                       Core domain response and model types
  jpl.ts                             JPL Horizons request/response shapes

__tests__/                           Unit and integration tests
```

## User Workflow

1. Enter birth date, local birth time, location, IANA timezone, and optional elevation.
2. Optionally use an Indian pincode to resolve the location coordinates through Nominatim.
3. Choose geocentric or topocentric calculation mode.
4. Choose Krishnamurti/KP (the UI default) or Lahiri ayanamsa. The ephemeris source is not a user choice — it is selected per object by capability.
5. Select the objects to calculate and run the natal chart.
7. Review planetary positions, the North Indian charts, cusps, calculation details and JPL debug information.
8. Review the Panchang for the birth moment, browse the Vimshottari Dasha tree down to Sookshma level, and inspect Sarvashtakavarga, the Bhinnashtakavargas, and the Prastara matrix of any planet.
9. Optionally create a transit chart, at the bottom of the results column. The transit form takes its own date/time/timezone plus an independently editable place, latitude and longitude (defaulting to the natal birth details). Transit objects are placed into the calculated natal houses and natal cusps; the endpoint does not calculate a competing transit Ascendant. The transit chart itself has the same Whole Sign / Cuspal / Bhava Chalit / Navamsa tab switcher as the natal chart, and once calculated, its planetary positions also appear as a "Transit" tab next to "Natal" in the Planetary Positions card.
10. Export the currently rendered result to PDF from the dashboard. The PDF carries the four charts, the cusp and planetary tables, the Panchang, the Dasha table, and the full Ashtakavarga including every Prastara matrix.

## Calculation Pipeline

### Natal calculation

`POST /api/kundli/calculate` validates input with Zod, validates the IANA timezone, creates the requested provider, and calls `runKundliPipeline()`.

The pipeline performs the following work:

1. Converts local date/time plus IANA timezone to an ISO UTC instant.
2. Computes Julian Day (UT).
3. Calculates the tropical Ascendant using GMST, local sidereal time, mean obliquity, and spherical astronomy; it then converts the result to sidereal longitude.
4. Calculates Placidus tropical cusps, converts them to sidereal coordinates, and records any individual Equal-house fallback at circumpolar latitudes.
5. Fetches selected provider-backed targets sequentially — Swiss Ephemeris locally for the Sun, Moon and planets, JPL Horizons over the network for Chiron and Kuber/Vishwakerma/Manmatha — then derives each object's sidereal, zodiac, house, KP, and Navamsa fields.
6. Derives Rahu and Ketu from the mean-node formula.
7. Builds Whole Sign, Cuspal, Bhava Chalit, and Navamsa charts.
8. Derives Ashtakavarga, Vimshottari Dasha, and Panchang (see "Ashtakavarga, Dasha, and Panchang" below). None of these issues a second provider request; the first two read the sidereal longitudes already computed, and Panchang recomputes only the Sun and Moon locally.

Per-object provider failures become warning entries. They do not create substitute positions.

### Transit calculation

`POST /api/kundli/transit` receives a transit date/time/location plus the natal Ascendant and twelve natal sidereal cusps from a prior natal response. `runTransitPipeline()` fetches positions for the transit instant but assigns house placement relative to those preserved natal inputs. This keeps natal and transit chart house systems aligned.

## Coordinate and Astrology Rules

### Ephemeris coordinates

JPL uses Horizons `OBSERVER` ephemerides with `QUANTITIES=31`, producing apparent, ecliptic-of-date longitude and latitude. Requests use:

- Geocentric center: `500@399` (Earth's geocenter).
- Topocentric center: `coord@399` plus longitude, latitude, and elevation in kilometres.
- A one-minute window starting at the exact UTC second provided by the user.

The JPL provider samples one day later to calculate longitude speed and derive direct/retrograde motion. Requests are sequential to respect Horizons fair-use expectations.

### Sidereal conversion

All provider positions are normalized and converted as follows:

```text
sidereal longitude = normalize(tropical longitude - ayanamsa)
```

Two methods are available:

- `krishnamurti`: Swiss Ephemeris `SE_SIDM_KRISHNAMURTI`; this is the UI default and is conventionally paired with KP/cuspal work.
- `lahiri`: a documented J2000 reference-epoch and IAU 2006 precession-rate approximation calculated for each Julian Day.

### Chart systems

| View | Rule |
| --- | --- |
| Whole Sign | The Ascendant's Rashi is house 1; each following sign is the next house. |
| Cuspal | Planet assigned using the calculated sidereal Placidus cusp boundaries. |
| Bhava Chalit | Planet assigned using the Bhava Chalit interpretation of the same Placidus cusps. |
| Navamsa (D9) | Geometric ninth-division sign derived from each sidereal longitude. |

The Placidus cusp solver uses fixed-point iteration for intermediate cusps. If a cusp cannot converge at a circumpolar location, that cusp alone uses Equal-house fallback and the API includes the affected house numbers in `cuspFallbackHouses`.

### Other derived fields

- Rashi: 12 equal signs of 30 degrees.
- Nakshatra: 27 equal divisions of 13 degrees 20 minutes, each with four Padas.
- KP Lords: each Nakshatra is proportionally subdivided according to the Vimshottari Dasha cycle for Star, Sub, and Sub-Sub Lords.
- Nodes: Rahu is the Meeus mean-node longitude; Ketu is Rahu plus 180 degrees.

## Ashtakavarga, Dasha, and Panchang

These three subsystems are derived from values the pipeline has already produced. They add no external requests and are computed on every natal calculation.

### Ashtakavarga (`lib/astrology/ashtakavarga.ts`)

Pure sign arithmetic on the sidereal longitudes. For each of the seven classical planets, each of eight contributors (the same seven planets plus the Lagna) contributes bindus to the signs falling at that planet's benefic houses counted from the contributor. The Parashara (BPHS ch. 66) benefic-house tables are transcribed as data in `BENEFIC_HOUSES`.

Three levels of output are kept, none collapsed into the next:

| Output | Shape |
| --- | --- |
| Prastarashtakavarga | Per planet, the 8 x 12 matrix, with the benefic-house rule that produced each row |
| Bhinnashtakavarga | Per planet, the column sums, 0-8 per sign |
| Sarvashtakavarga | Per sign, the sum of the seven Bhinnashtakavargas, plus that sign's whole-sign house |

The per-planet totals are fixed for every chart (48/49/39/54/56/52/39, summing to 337), so `__tests__/ashtakavarga.test.ts` asserts them as a transcription checksum on the tables.

Rahu and Ketu are neither contributors nor subjects, matching the classical definition. If any of the seven planets was excluded from the calculation, `ashtakavarga` is `null` and a warning names the missing planets; a partial matrix is never returned.

### Vimshottari Dasha (`lib/astrology/dasha.ts`)

Derived from one number, the Moon's sidereal longitude. The Moon's nakshatra index modulo 9 selects the birth dasha lord, and the fraction of the nakshatra already traversed is the elapsed fraction of that lord's period, so the first mahadasha begins before birth by exactly that amount (`cycleStartUtc`, reported explicitly). Sub-periods divide their parent proportionally to the lords' years; `subPeriods()` implements that one rule and is applied at every level.

The response carries all nine Mahadashas, each with its nine Antardashas, plus the Maha/Antar/Pratyantar/Sookshma chain running at calculation time. Deeper levels are expanded in the browser by calling the same pure `subPeriods()` function, so the UI never re-implements the rule and never needs another request.

A Vimshottari year is taken as 365.25 days (`VIMSHOTTARI_YEAR_DAYS`). This is a convention, not a fact; the constant is named and documented so a different convention can be adopted traceably.

The module imports nothing from `sweph` or Node, which is what makes it safe in the client bundle.

### Panchang (`lib/astrology/panchang.ts`, `lib/astrology/panchangTimes.ts`)

Split in two: `panchang.ts` holds the names and the pure anga arithmetic and is client-safe; `panchangTimes.ts` holds the ephemeris work and imports `sweph`.

The five limbs:

| Anga | Definition |
| --- | --- |
| Vara | Weekday, reckoned sunrise to sunrise; a moment before sunrise takes the previous weekday, flagged by `beforeSunrise` |
| Tithi | 12-degree step of the Moon's elongation from the Sun; 30 per lunar month, split into Shukla and Krishna paksha |
| Nakshatra | The Moon's sidereal nakshatra, from the same function the chart uses |
| Yoga | 13-degree-20-minute step of the sum of the sidereal Sun and Moon longitudes |
| Karana | Half a tithi; four fixed karanas in fixed slots, seven movable karanas repeating eight times |

Tithi and karana are longitude differences, so the ayanamsa cancels exactly; nakshatra and yoga are sidereal.

Each anga is returned with the exact instant it began and ends, found by bisection on the underlying angle. That is sound because all three angles increase monotonically. Sunrise, sunset, moonrise, and moonset come from Swiss Ephemeris `rise_trans` with `SE_CALC_RISE` default flags, that is the apparent rise of the upper limb including refraction, which is what modern drik panchangs print. Rahu Kaal, Yamaganda, and Gulika Kaal are the weekday's eighth of the sunrise-to-sunset span; Abhijit Muhurta is the eighth of fifteen muhurtas centred on local apparent noon.

Panchang computes the Sun and Moon from Swiss Ephemeris in Moshier mode rather than from the chart's selected provider, because boundary root-finding evaluates both bodies at dozens of trial instants and doing that against JPL Horizons would mean dozens of rate-limited requests per chart. The trade-off is exposed rather than hidden: the longitudes actually used are returned in `sourceLongitudes`, and the pipeline compares them with the chart's own Sun and Moon, raising a warning if they differ by more than 0.01 degrees.

## Ephemeris Providers

The common provider contract is in `lib/ephemeris/provider.ts`. New providers implement `getPosition()` and `getPositions()`; the Kundli pipelines remain provider-independent.

| Provider | Selection | Coverage and behavior |
| --- | --- | --- |
| Hybrid | `hybrid`, **default** | Routes by capability: Swiss Ephemeris for the Sun, Moon and eight planets; JPL Horizons for Chiron and the Kuber/Vishwakerma/Manmatha small bodies. Not user-selectable — see "Mixing Swiss Ephemeris and JPL safely" below. |
| Swiss Ephemeris | `swiss` | Local Moshier-mode calculation for Sun, Moon, and eight planets only. Chiron and Kuber/Vishwakerma/Manmatha each produce an honest warning rather than a position. |
| JPL Horizons | `jpl` | Live NASA/JPL position data for every target. Small-body identifiers are verified through `horizons_lookup.api` before calculation. |
| Mock provider | `mock` | Explicitly selected development data only, labelled as demo data. It is never a silent fallback. |

### Mixing Swiss Ephemeris and JPL safely

Two ephemerides may only be combined if both are asked for the same quantity, in the same frame, from the same origin. A mismatch produces a silent constant offset that looks like a plausible position. All three are matched, each enforced in one place:

| Requirement | Swiss Ephemeris | JPL Horizons |
| --- | --- | --- |
| Quantity and plane | `calc_ut()` with no frame flags returns apparent ecliptic longitude/latitude | `EPHEM_TYPE=OBSERVER` with `QUANTITIES=31` (ObsEcLon/ObsEcLat), not R.A./Dec |
| Equinox | Ecliptic of date (SEFLG_J2000 is never passed) | True ecliptic and equinox of date |
| Origin, geocentric | Library default geocentre | `CENTER=500@399` |
| Origin, topocentric | `set_topo()` + `SEFLG_TOPOCTR` | `CENTER=coord@399` with `SITE_COORD` |

Both sources therefore return TROPICAL positions. The sidereal conversion happens later and exactly once, in `runKundliPipeline()`, which subtracts the ayanamsa computed for that chart's Julian Day from every object identically regardless of its source — so a sidereal mismatch between providers is impossible by construction, because no provider is ever handed an ayanamsa.

This is verified empirically, not only by inspection: for Mars at 1986-01-01 02:00 UTC, geocentric, Swiss Ephemeris gives ecliptic longitude 220.6217112° and JPL Horizons gives 220.6216952° — a difference of **0.058 arcseconds** (latitude differs by 0.013"). A frame mismatch (J2000 versus of-date) would show as roughly 0.19° — about 690 arcseconds — for that epoch.

An alternative would be to give Swiss Ephemeris the small bodies' orbital elements via `seorbel.txt` and compute everything in one library. That is not done here: it means shipping hand-entered elements whose epoch goes stale, and integrating them locally instead of reading JPL's own numerically integrated solution for the same body. For a tool whose purpose is validating positions, querying the authoritative source is worth more than collapsing to one library.

Providers are wrapped by `CachingEphemerisProvider`, which caches server-side results by target, instant, mode, and observer location to avoid repeated external requests.

## API Reference

### `POST /api/kundli/calculate`

Calculates a natal chart.

Required request fields:

```json
{
  "birthDate": "1986-01-01",
  "birthTime": "04:06:00",
  "timezone": "Asia/Kolkata",
  "latitude": 19.076,
  "longitude": 72.8777
}
```

Optional fields: `elevation` (metres), `calculationMode` (`geocentric` or `topocentric`), `place`, `selectedTargets`, `includeMinorBodies`, `provider` (`jpl`, `swiss`, or `mock`), and `ayanamsa` (`lahiri` or `krishnamurti`).

Successful responses contain `birthDetails`, `utcDateTime`, `julianDayUt`, `ayanamsa`, `ascendant`, `planets`, `chart`, `cusps`, `cuspalChart`, `bhavaChalitChart`, `navamsaChart`, `jplRequests`, and `warnings`.

Malformed JSON, schema violations, and invalid timezone names return `400`. Unexpected pipeline failures return `502`.

### `POST /api/kundli/transit`

Calculates positions for a transit instant and places them in natal houses. In addition to the date/time/location and the optional provider settings above, it requires:

```json
{
  "natalAscendant": { "siderealLongitude": 0 },
  "natalCuspsSidereal": [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330]
}
```

`natalAscendant` must match the full `AscendantResult` schema returned by the natal endpoint; `natalCuspsSidereal` must contain exactly twelve values. The response has the `TransitResult` shape: timestamp, ayanamsa, planets, four chart views, request diagnostics, and warnings.

### `GET /api/geocode/pincode?pincode=<value>&country=<value>`

Looks up a postal code through OpenStreetMap Nominatim. `country` defaults to `India`. On success it returns the resolved latitude, longitude, display name, source, and request URL. This route is server-side to provide the required Nominatim User-Agent and avoid direct browser calls.

### `GET /api/jpl/test`

Checks whether the deployment can currently contact Horizons by requesting a current Sun ephemeris. It always returns a connectivity payload, including `connected`, `latencyMs`, and, where available, `requestUrl` and `error`.

## Response Model

The authoritative TypeScript contracts are in `types/astrology.ts` and `types/jpl.ts`.

`PlanetResult` preserves raw and derived information for each object: source, tropical longitude/latitude, sidereal longitude, ayanamsa, Rashi, Nakshatra/Pada, KP lords, all house placements, Navamsa fields, motion, speed, calculation time, raw JPL debug fields when available, and notes.

`KundliCalculationResult` adds the birth details, Ascendant, all chart views, Placidus cusp metadata, `ashtakavarga`, `dasha`, `panchang`, JPL request records, and warnings. Those three fields are nullable and are `null` when their inputs were unavailable, with the reason recorded in `warnings`. Consumers should use `warnings` and nullability fields rather than assuming every requested target was available.

## Configuration

No API key is required for the public Horizons endpoint.

| Variable | Default | Purpose |
| --- | --- | --- |
| `JPL_HORIZONS_BASE_URL` | `https://ssd.jpl.nasa.gov/api/horizons.api` | Override the JPL endpoint, for example when using an approved proxy. |
| `EPHEMERIS_PROVIDER` | `jpl` | Default provider when an API request does not explicitly supply `provider`. Supports `jpl`, `swiss`, and `mock`. |

An `.env.local` file is appropriate for local overrides. Keep environment files out of source control when they contain deployment-specific values.

## Local Development

Prerequisites: current Node.js LTS compatible with Next.js 16 and npm.

```bash
npm install
npm run dev
```

Open `http://localhost:3000` after the development server starts.

Other project scripts:

```bash
npm run build      # production build
npm run start      # run production build
npm run lint       # ESLint
npm run typecheck  # TypeScript without emitting files
npm run test       # Vitest suite
```

## Testing

Tests reside in `__tests__/` and cover the core deterministic calculation modules and JPL response handling. Current test areas include coordinate/timezone conversion, sidereal calculation, Rashi boundaries, Nakshatra/Pada boundaries, KP subdivision, angular difference wraparound, JPL parser integration, JPL lookup handling, the Ashtakavarga tables and matrix, Vimshottari period layout and proportional subdivision, and the Panchang angas, day divisions, and end-to-end sunrise/anga output for the reference chart.

The project uses Vitest with the Node environment and the `@/` alias mapped to the repository root. Network-dependent behavior should be tested with captured fixtures or explicit integration runs, not assumed to be available in every development or CI environment.

## Operational Constraints and Failure Behavior

- JPL Horizons and Nominatim require outbound network access. A restrictive deployment environment can make these services unavailable.
- JPL failures are reported as per-target warnings. The pipeline still returns formula-derived Ascendant/Rahu/Ketu and any targets that succeeded.
- Swiss Moshier mode intentionally has narrower object coverage than JPL. It does not manufacture small-body values.
- Placidus intermediate cusps may be undefined at high/circumpolar latitudes; the result flags any per-cusp Equal-house fallback.
- The client never calls JPL directly; server routes mediate all external ephemeris and geocoding calls.
- The configured Kuber/Vishwakerma/Manmatha bodies (JPL designations `2007 RH283`, `1999 JV127`, `2008 FC76`, formerly labeled X/Y/Z) are technical target mappings, not an assertion that they have established Vedic-astrology meanings. Treat them as externally verified astronomical objects only.

## Extending the Project

### Add an ephemeris provider

1. Implement `EphemerisProvider` in `lib/ephemeris/`.
2. Return `RawPosition` values in tropical ecliptic-of-date coordinates.
3. Add the provider selection to `getEphemerisProvider()`.
4. Update request validation and the UI provider controls if the provider should be user-selectable.
5. Add provider-specific tests and document object coverage/failure behavior.

### Add a target

1. Define a `PlanetTarget` in `lib/jpl/targets.ts`.
2. Include it in the appropriate target collection.
3. Update UI selection controls if it should be selectable.
4. Confirm provider coverage and add parser/lookup tests where applicable.

### Preserve traceability

When changing calculations, retain the existing pattern of exposing source, method, warnings, and intermediate numeric data. Do not introduce implicit provider fallbacks or replace unavailable positions with estimates.

## Key Files

| File | Responsibility |
| --- | --- |
| `app/page.tsx` | Main dashboard state and composition. |
| `lib/kundli/pipeline.ts` | Canonical natal calculation orchestration. |
| `lib/kundli/transitPipeline.ts` | Transit computation against natal houses/cusps. |
| `lib/astrology/sidereal.ts` | Ayanamsa methods and tropical-to-sidereal conversion. |
| `lib/astrology/cusps.ts` | Placidus cusp calculation and fallback reporting. |
| `lib/astrology/ashtakavarga.ts` | Parashara bindu tables, Prastara matrix, Bhinna/Sarvashtakavarga. |
| `lib/astrology/dasha.ts` | Vimshottari period layout and proportional subdivision (client-safe). |
| `lib/astrology/panchang.ts` | Anga names and pure tithi/yoga/karana arithmetic (client-safe). |
| `lib/astrology/panchangTimes.ts` | Sunrise/sunset/moonrise/moonset and anga boundary root-finding. |
| `lib/ephemeris/jplProvider.ts` | Live JPL Horizons provider and motion sampling. |
| `lib/ephemeris/swissEphemerisProvider.ts` | Local Swiss Moshier provider. |
| `lib/jpl/horizons.ts` | Horizons URL generation, request execution, and basic observer parsing. |
| `types/astrology.ts` | Main domain and API response types. |
| `lib/kundli/schema.ts` | Zod request contracts. |

