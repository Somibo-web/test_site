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
| Primary ephemeris | NASA/JPL Horizons HTTP API |
| Alternate ephemeris | Swiss Ephemeris via `sweph` in Moshier mode |
| Geocoding | OpenStreetMap Nominatim (server-side proxy) |
| Export | `html2canvas`, `jspdf`, `jspdf-autotable` |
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

The selectable targets are the Sun, Moon, Mercury through Pluto, Rahu, Ketu, Chiron, and three configured small bodies: `2007 RH283` (X), `1999 JV127` (Y), and `2008 FC76` (Z).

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
                                     debug, validation, transit, and status panels
  ui/                                Reusable Radix/Tailwind UI primitives

lib/
  astrology/                         Time, coordinate, zodiac, house, cusp, KP,
                                     Navamsa, node, and ascendant calculations
  ephemeris/                         Provider interface, JPL, Swiss, mock, cache,
                                     and provider factory
  jpl/                               Horizons request client, parser, lookup, and targets
  kundli/                            Input schemas and natal/transit orchestrators
  validation/                        Reference-chart and angular-difference helpers

types/
  astrology.ts                       Core domain response and model types
  jpl.ts                             JPL Horizons request/response shapes

__tests__/                           Unit and integration tests
```

## User Workflow

1. Enter birth date, local birth time, location, IANA timezone, and optional elevation.
2. Optionally use an Indian pincode to resolve the location coordinates through Nominatim.
3. Choose geocentric or topocentric calculation mode.
4. Choose JPL Horizons or Swiss Ephemeris as the planetary source.
5. Choose Krishnamurti/KP (the UI default) or Lahiri ayanamsa.
6. Select the objects to calculate and run the natal chart.
7. Review planetary positions, the North Indian charts, cusps, calculation details, JPL debug information, and Greenstone comparison results.
8. Optionally create a transit chart. Transit objects are placed into the calculated natal houses and natal cusps; the endpoint does not calculate a competing transit Ascendant.
9. Export the currently rendered result to PDF from the dashboard.

## Calculation Pipeline

### Natal calculation

`POST /api/kundli/calculate` validates input with Zod, validates the IANA timezone, creates the requested provider, and calls `runKundliPipeline()`.

The pipeline performs the following work:

1. Converts local date/time plus IANA timezone to an ISO UTC instant.
2. Computes Julian Day (UT).
3. Calculates the tropical Ascendant using GMST, local sidereal time, mean obliquity, and spherical astronomy; it then converts the result to sidereal longitude.
4. Calculates Placidus tropical cusps, converts them to sidereal coordinates, and records any individual Equal-house fallback at circumpolar latitudes.
5. Fetches selected provider-backed targets sequentially, then derives each object's sidereal, zodiac, house, KP, and Navamsa fields.
6. Derives Rahu and Ketu from the mean-node formula.
7. Builds Whole Sign, Cuspal, Bhava Chalit, and Navamsa charts.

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

## Ephemeris Providers

The common provider contract is in `lib/ephemeris/provider.ts`. New providers implement `getPosition()` and `getPositions()`; the Kundli pipelines remain provider-independent.

| Provider | Selection | Coverage and behavior |
| --- | --- | --- |
| JPL Horizons | `jpl`, default | Live NASA/JPL position data. Small-body identifiers are verified through `horizons_lookup.api` before calculation. Supports all configured provider-backed targets. |
| Swiss Ephemeris | `swiss` | Local Moshier-mode calculation for Sun, Moon, and eight planets. Does not provide Chiron or X/Y/Z in the zero-configuration setup; each unsupported target produces a warning. |
| Mock provider | `mock` | Explicitly selected development data only, labelled as demo data. It is never a silent fallback. |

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

`KundliCalculationResult` adds the birth details, Ascendant, all chart views, Placidus cusp metadata, JPL request records, and warnings. Consumers should use `warnings` and nullability fields rather than assuming every requested target was available.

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

Tests reside in `__tests__/` and cover the core deterministic calculation modules and JPL response handling. Current test areas include coordinate/timezone conversion, sidereal calculation, Rashi boundaries, Nakshatra/Pada boundaries, KP subdivision, angular difference wraparound, JPL parser integration, and JPL lookup handling.

The project uses Vitest with the Node environment and the `@/` alias mapped to the repository root. Network-dependent behavior should be tested with captured fixtures or explicit integration runs, not assumed to be available in every development or CI environment.

## Operational Constraints and Failure Behavior

- JPL Horizons and Nominatim require outbound network access. A restrictive deployment environment can make these services unavailable.
- JPL failures are reported as per-target warnings. The pipeline still returns formula-derived Ascendant/Rahu/Ketu and any targets that succeeded.
- Swiss Moshier mode intentionally has narrower object coverage than JPL. It does not manufacture small-body values.
- Placidus intermediate cusps may be undefined at high/circumpolar latitudes; the result flags any per-cusp Equal-house fallback.
- The client never calls JPL directly; server routes mediate all external ephemeris and geocoding calls.
- The configured X/Y/Z bodies are technical target mappings, not an assertion that they have established Vedic-astrology meanings. Treat them as externally verified astronomical objects only.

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
| `lib/ephemeris/jplProvider.ts` | Live JPL Horizons provider and motion sampling. |
| `lib/ephemeris/swissEphemerisProvider.ts` | Local Swiss Moshier provider. |
| `lib/jpl/horizons.ts` | Horizons URL generation, request execution, and basic observer parsing. |
| `types/astrology.ts` | Main domain and API response types. |
| `lib/kundli/schema.ts` | Zod request contracts. |

