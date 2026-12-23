# Kundali — Frontend Documentation

A complete specification of this app's frontend, written so it can be **regenerated inside another codebase** without reading the original source. It covers every component, its props, its internal state, the exact data fields it reads, the styling tokens it depends on, and the non-obvious rules that are easy to lose in a port.

Backend, calculation methods, and API internals are documented separately in `PROJECT_DOCUMENTATION.md`. This file assumes the API exists and describes only what consumes it.

---

## 1. Stack and ground rules

| Area | Choice |
| --- | --- |
| Framework | Next.js 16, App Router, single route (`/`) |
| Rendering | One `"use client"` page; no server components below the layout |
| Language | TypeScript, strict |
| UI | React 19, Tailwind CSS 4, Radix UI primitives, `lucide-react` icons |
| Class merging | `clsx` + `tailwind-merge` via a `cn()` helper |
| Date formatting | `date-fns`, `date-fns-tz` |
| PDF | `jspdf` + `jspdf-autotable` (dynamically imported) |
| Ephemeris source | Not a frontend concern — chosen per object, server-side |

Four rules the frontend follows throughout. They are the reason several components look more verbose than they need to be, and a port that drops them will look right while being wrong:

1. **The frontend never calls an external service directly.** Every network call goes to a same-origin `/api/*` route. No JPL, no Nominatim from the browser.
2. **The frontend never recomputes astrology.** Houses, signs, cusps, bindus, dasha dates and panchang times all arrive computed. Components format and arrange; they never derive a house number or re-sort a chart. The one deliberate exception is `subPeriods()` for deeper dasha levels (§7.7), which calls the *same* pure function the server used.
3. **Nothing is silently substituted.** Missing values render as `—`, and `warnings[]` from the API is always displayed rather than swallowed.
4. **Dates and times are locale-proof.** Day-first `dd-mm-yyyy` and 24-hour `hh:mm:ss` on screen for every visitor, ISO/canonical in state. See §5.

---

## 2. Design tokens

Defined in `app/globals.css` as CSS custom properties on `:root`, then re-exported through Tailwind 4's `@theme inline` so they become utility classes (`bg-primary-900`, `text-afflicted`, …). They mirror the Devyakt Astrogain token set (`ui-library/DESIGN-TOKENS.md` in the main project).

```css
@import "tailwindcss";

:root {
  --background: #fbf9f4;
  --foreground: #171717;

  --color-primary-50:  #eef1f6;   --color-primary-100: #d6dce8;
  --color-primary-200: #b9c4d9;   --color-primary-300: #93a4c2;
  --color-primary-400: #2f4a7a;   --color-primary-500: #1c2f54;
  --color-primary-700: #14223e;   --color-primary-800: #111a30;
  --color-primary-900: #0f1e3d;   --color-primary-950: #0a1428;

  --color-accent-100: #f6e9c9;    --color-accent-400: #c99a1f;
  --color-accent-500: #b8860b;    --color-accent-600: #8f6708;

  --color-afflicted: #d1453b;     --color-afflicted-bg: #fbeae8;
  --color-benefic:   #3e8e5a;     --color-benefic-bg:   #e9f5ee;
  --color-neutral-status-bg: #f2f2f0;
  --color-neutral-status-fg: #52525b;
}
```

Semantic use:

| Token family | Used for |
| --- | --- |
| `primary-*` | Brand chrome, headings, primary buttons, table headers, active/selected states, emphasized numbers |
| `accent-*` | Provider notes, sign numbers in the chart, mid-tier strength bars |
| `benefic` / `benefic-bg` | "Good" status — connected, direct motion, strong Ashtakavarga, auspicious muhurta |
| `afflicted` / `afflicted-bg` | Errors, failed states, checksum mismatches |
| `neutral-*` | Tailwind's stock neutral scale — body text, borders, surfaces |
| `--background` `#fbf9f4` | Page ground (warm off-white); cards sit on `bg-white` |

**Port notes.** `primary-600` is not defined (the scale jumps 500 → 700), and `accent` has only 100/400/500/600 — if the target design system defines the full ramps, map deliberately rather than assuming. The chart SVG (§8) intentionally uses **hard-coded hex, not tokens**; that is load-bearing for the PDF export (§9).

---

## 3. File map

```
app/
  layout.tsx          Root layout: <html lang="en"> + metadata; imports globals.css
  page.tsx            The entire application shell and orchestration state
  globals.css         Tokens + @theme + body typography

components/ui/        Presentation primitives (shadcn-style, hand-rolled)
  alert.tsx  badge.tsx  button.tsx  card.tsx  input.tsx
  separator.tsx  table.tsx  tabs.tsx  tooltip.tsx  accordion.tsx
  select.tsx          UNUSED — no importer; drop it or wire it up

components/kundli/    Domain components
  BirthDetailsForm.tsx   DateField.tsx        TimeField.tsx
  BirthInfoBar.tsx
  KundliChart.tsx        CuspTable.tsx        PlanetTable.tsx
  CalculationDetails.tsx PanchangPanel.tsx    DashaPanel.tsx
  AshtakavargaPanel.tsx  TransitPanel.tsx     ExportPdfButton.tsx
  JplDebugPanel.tsx      JplStatusBadge.tsx

lib/format/date.ts    Day-first date display formatting (client-safe)
lib/format/time.ts    24-hour time parsing/normalization (client-safe)
lib/utils.ts          cn()
types/astrology.ts    All response shapes the UI reads
```

---

## 4. UI primitives

All are thin, dependency-light, and take `className` merged through `cn()`. Reproduce these first — every domain component builds on them.

| Component | API | Styling |
| --- | --- | --- |
| `Card` / `CardHeader` / `CardTitle` / `CardDescription` / `CardContent` | plain `div`/`h3`/`p` props | Card: `rounded-xl border border-neutral-200 bg-white shadow-sm`. Header `p-5 pb-3`, content `p-5 pt-0`. Title `text-sm font-semibold`, description `text-xs text-neutral-500` |
| `Button` | `variant?: "default" \| "outline" \| "ghost"`, `size?: "default" \| "sm"`, forwardRef | default `bg-primary-900 text-white hover:bg-primary-700`; outline `border-neutral-300 bg-white`; ghost transparent. Sizes `h-10 px-4` / `h-8 px-3 text-xs`. `disabled:opacity-50 disabled:pointer-events-none` |
| `Input` / `Label` | native input props, forwardRef | `h-10 w-full rounded-lg border-neutral-300`, focus ring `ring-2 ring-primary-800/40` + `border-primary-800`. Label `text-xs font-medium text-neutral-600` |
| `Badge` | `variant?: "default" \| "ok" \| "warn" \| "bad" \| "muted"` | pill, `text-[11px] font-semibold`. default `bg-primary-50/text-primary-900`, ok `bg-benefic-bg/text-benefic`, warn `bg-accent-100/text-accent-600`, bad `bg-afflicted-bg/text-afflicted`, muted `bg-neutral-status-bg/text-neutral-status-fg` |
| `Alert` | `variant?: "info" \| "warn" \| "error"`, `role="alert"` | tinted panel, `rounded-lg border px-4 py-3 text-sm`. info → primary, warn → accent, error → afflicted, each pairing the `-bg`/`-100` fill with the matching foreground |
| `Table` / `THead` / `TBody` / `TR` / `TH` / `TD` | native table props | **`Table` wraps itself in `<div class="w-full overflow-x-auto rounded-lg border">`** — required, several tables are 15 columns wide. `THead` is `bg-primary-950 text-white`; `TH` uppercase `text-xs`; `TR` hover `bg-neutral-50`; `TD` `align-top` |
| `Tabs` / `TabsList` / `TabsTrigger` / `TabsContent` | Radix Tabs | Segmented control on `bg-neutral-100 p-1`; active trigger `bg-white text-primary-900 shadow-sm` |
| `Tooltip*` | Radix Tooltip, portalled | dark card `bg-neutral-900 text-white text-xs max-w-xs`, `sideOffset` 6 |
| `Accordion*` | Radix Accordion, `ChevronDown` rotates on open | item `border-b border-neutral-200 last:border-0` |
| `Separator` | Radix Separator | `bg-neutral-200`, 1px in either orientation |

---

## 5. Date and time policy (do not skip when porting)

The rule, enforced by `lib/format/date.ts`:

```
STORED / SENT / COMPUTED   →  ISO "yyyy-MM-dd"
SHOWN / TYPED              →  "dd-MM-yyyy"
```

```ts
export const DISPLAY_DATE_PATTERN = "dd-MM-yyyy";  // date-fns pattern
export const DISPLAY_DATE_HINT    = "dd-mm-yyyy";  // placeholder text
export function isoToDisplayDate(iso: string): string;        // "1986-01-01" → "01-01-1986"
export function displayDateToIso(text: string): string | null; // reverse; null if not a real date
```

`displayDateToIso` accepts `-`, `/` or `.` separators and single-digit day/month, requires a 4-digit year, and validates by round-tripping through `Date` so `31-02-2024` and `29-02-2023` return `null` instead of rolling into the next month.

**Why there is no `<input type="date">` or `<input type="time">` anywhere.** Both native controls render in the *browser's* locale — mm/dd/yyyy and a 12-hour AM/PM clock on US English — and neither display format can be overridden from the page. A 12-hour birth-time control is also an easy way to enter 04:06 as 4:06 PM by accident. Text fields parsed by `displayDateToIso` / `parseTimeInput` are the only way to guarantee day-first and 24-hour for every visitor. The trade-off is the loss of the native pickers — accept it, or supply your own day-first / 24-hour ones.

Times use `lib/format/time.ts`, where the display form and the stored form are the same, so there is only parsing:

```ts
export const DISPLAY_TIME_HINT = "hh:mm:ss";
export function parseTimeInput(text: string): string | null;  // "4:6" → "04:06:00"
export function formatTimeValue(value: string): string;       // normalize, or pass through
```

It accepts `:` or `.`, single digits, and optional seconds (defaulting to `00`), and rejects out-of-range values including the `24:00` end-of-day marker, which is not a valid birth instant and would roll into the next day downstream.

Every displayed timestamp uses `${DISPLAY_DATE_PATTERN} HH:mm[:ss]`; times alone use `HH:mm:ss`. Server-side panchang strings already arrive in that form.

---

## 6. Page composition (`app/page.tsx`)

Single client component holding all cross-panel state.

```ts
values                 BirthFormValues            // the whole form, ISO dates inside
result                 KundliCalculationResult | null
loading                boolean
loadingStage           string | null              // staged progress text
error                  string | null
selectedPlanet         PlanetResult | null        // row clicked in the natal PlanetTable
showRawJson            boolean
secondChart            "cuspal" | "bhava" | "navamsa"
transitResult          TransitResult | null       // lifted from TransitPanel via onTransitResult
selectedTransitPlanet  PlanetResult | null        // row clicked in the Transit tab's PlanetTable
```

Layout: a header bar, an info `Alert`, then `grid lg:grid-cols-[360px_1fr] gap-6` — form rail on the left, results column on the right, each a `space-y-6` stack. Header and `<main>` are `max-w-7xl` **without** `mx-auto` — content is flush against the left edge with only `pr-6` on the right, not centered. The root wrapper switches from `overflow-x-hidden` to `overflow-x-auto` once `result` exists, so a chart/table that's wider than the viewport scrolls instead of clipping.

Results column order (each block gated on `result`):

1. `BirthInfoBar` + `ExportPdfButton` on one row (`flex items-start gap-3`)
2. Two chart cards side by side (`md:grid-cols-2`): **Lagna Chart — D1 Rasi**, and a second card whose content is switched by a three-way segmented control (Cuspal / Bhava Chalit / Navamsa). The Cuspal and Bhava views additionally render `CuspTable` beneath, plus a warning `Alert` when `cuspFallbackHouses.length > 0`.
3. **Panchang** → `PanchangPanel` (if `result.panchang`)
4. **Vimshottari Dasha** → `DashaPanel` (if `result.dasha`)
5. **Ashtakavarga** → `AshtakavargaPanel` (if `result.ashtakavarga`)
6. **Planetary Positions** → a `Tabs` control with **Natal** (`PlanetTable` over `result.planets`) and **Transit** (`PlanetTable` over `transitResult.planets`, disabled until a transit has been calculated), each followed by one `Alert variant="warn"` per that result's `warnings[]`
7. **Calculation Details** → `CalculationDetails` (natal only)
8. **Raw JPL Request / Response** → `JplDebugPanel`
9. **Raw API Result** → collapsible `<pre>` of `JSON.stringify(result, null, 2)`
10. **Transit (Gochar) Chart** → `TransitPanel`, last in the column. `onTransitResult={setTransitResult}` feeds item 6's Transit tab; a summary strip below the panel shows `selectedTransitPlanet`'s four house placements once a row is clicked.

Before the first calculation, the chart card shows an `EmptyState` (dashed border, muted text); the Planetary Positions card shows `No data yet.`

### `calculate(overrideTime?)`

`POST /api/kundli/calculate` with `{ birthDate, birthTime, timezone, latitude, longitude, elevation?, calculationMode, place, selectedTargets, provider, ayanamsa }`. Latitude/longitude are parsed from strings and rejected locally if not finite. On success: `setResult(data)` and `setSelectedPlanet(data.planets[0])`. On failure: the `error` field from the body, surfaced in an `Alert variant="error"` under the form.

Loading text advances through four stages via `setTimeout` at 0 / 200 / 4000 / 7000 ms — *"Calculating planetary positions…", "Querying JPL Horizons…", "Converting to Lahiri sidereal…", "Building Kundli…"*. These correspond to phases the request genuinely enters (a JPL chart takes seconds); all three timers are cleared in `finally`.

`useCurrentTime()` reads the current wall clock **in the form's timezone** via `Intl.DateTimeFormat("en-CA", …).formatToParts` (never the machine's local time), writes it into the form, and immediately calculates with an override — because `setValues` has not flushed yet at that point.

---

## 7. Domain components

### 7.1 `BirthDetailsForm`

```ts
props: {
  values: BirthFormValues;
  onChange: (v: BirthFormValues) => void;   // fully controlled
  onSubmit: () => void;
  onUseCurrentTime: () => void;
  loading: boolean;
  loadingStage: string | null;
}
```

`BirthFormValues` — all strings so partial typing is representable:

```ts
{ birthDate, birthTime, place, pincode, latitude, longitude, timezone, elevation,
  calculationMode: "geocentric" | "topocentric",
  selectedTargets: string[],
  ayanamsa: "lahiri" | "krishnamurti" }
```

There is deliberately **no ephemeris-source field**. The server routes each object to the local DE440 file or JPL Horizons by capability; the correct answer was always "DE440 where it works, Horizons where it must", and offering the choice meant one branch always produced warnings instead of positions.

Defaults (`DEFAULT_FORM_VALUES`): 1986-01-01, 04:06:00, Mumbai, 19.0760 / 72.8777, `Asia/Kolkata`, 14 m, geocentric, all targets selected, ayanamsa **`krishnamurti`** (KP houses are conventionally paired with the KP ayanamsa).

Sections, separated by `Separator`: Date (`DateField`) + Time (`TimeField`) · Place · Pincode lookup · Lat/Long · Timezone + Elevation · Calculation Mode (radios) · Ayanamsa (radios) · Objects (checkbox grid, `max-h-40 overflow-y-auto`) · actions.

**Pincode lookup.** `GET /api/geocode/pincode?pincode=…`, fired by the button or the Enter key. On success it writes `latitude`, `longitude` *and* overwrites `place` with the resolved `displayName`, then shows `Resolved: <displayName>`. On failure it shows the server's message — including the rate-limit text for HTTP 429, which the API returns as a real 429 with actionable wording. Local state: `geocoding`, `geocodeMessage: { text, isError } | null`.

Primary button label is `loadingStage ?? "Calculating…"` while loading. Secondary button is **Current Position**.

### 7.2 `DateField`

```ts
props: { value: string /* ISO */, onChange: (isoDate: string) => void, id?, className? }
```

Text input showing `dd-mm-yyyy`. Holds the typed text locally so a half-typed date neither propagates nor gets rewritten under the cursor; `onChange` fires **only** when the text parses to a real date. On blur, a valid value is normalized (`1-1-1986` → `01-01-1986`). Invalid non-empty text sets `aria-invalid` and shows `text-afflicted` helper text.

External changes (the "Current Position" / "Now" buttons) resync via React's *adjust-state-during-render* pattern — compare the incoming prop against a stored previous value and `setState` during render, **not** in an effect. An effect here causes a cascading render and trips React 19's `set-state-in-effect` lint rule.

### 7.2b `TimeField`

```ts
props: { value: string /* "HH:mm:ss" */, onChange: (time: string) => void, id?, className? }
```

The time counterpart of `DateField`, with identical mechanics: local text state, `onChange` only on a valid time, normalization on blur (`4:6` → `04:06:00`), `aria-invalid` plus `text-afflicted` helper text otherwise.

**The bug both fields must avoid.** Every accepted keystroke calls `onChange`, so the parent immediately echoes the same value back as a new prop. Adopting that echo rewrites the text mid-word — typing `1-1-1986` became `01-01-1986` under the caret, which then jumped to the end. The resync must therefore be conditional on the incoming value being a *genuinely different* date/time from the one already typed:

```ts
const [lastValue, setLastValue] = React.useState(value);
if (value !== lastValue) {
  setLastValue(value);
  if (parse(text) !== value) setText(format(value));   // ← the second guard
}
```

### 7.3 `BirthInfoBar`

`props: { result }`. A `flex flex-wrap gap-x-8 gap-y-3` strip of label/value pairs: Born (`isoToDisplayDate(birthDate)`, time), Place, Coordinates (2 dp with N/S, E/W), Ayanamsa (name + value to 4 dp), Houses, Lagna (rashi + DMS), Moon (nakshatra + pada). Labels are `text-[10px] uppercase tracking-wide text-neutral-400`.

### 7.4 `PlanetTable`

`props: { planets: PlanetResult[], onInspect: (p: PlanetResult) => void }`. Fourteen columns: Object · Longitude (tropical, 4 dp) · Sidereal (4 dp) · Rashi · Degree (DMS) · House · Nakshatra · Pada · Star Lord · Sub Lord · Sub-Sub Lord · Latitude · Motion (`Badge` — ok/warn/muted) · Source. Rows are `cursor-pointer` and call `onInspect`. Objects with a `label` render as `label · name`.

### 7.5 `CuspTable`

`props: { cusps: CuspInfo[], method: string }`. The method string prints above the table verbatim. Columns: Cusp · Sidereal Longitude · Rashi · Degree (DMS).

### 7.6 `PanchangPanel`

`props: { panchang: PanchangResult }`. Pure formatting — no anga or time is derived here.

* Badge row: date (day-first), timezone, paksha, solar month, ritu, ayana, moon rashi.
* `Alert variant="warn"` when `beforeSunrise` — the vara shown is the previous weekday's, because the Vedic day starts at sunrise.
* Five-anga table: Anga · Value · Began (local) · Ends (local) · Detail. Vara has no start/end (`—`); the other four carry index-of-total, percent elapsed and the underlying angle.
* Four `Fact` tiles: Sunrise, Sunset, Day length, Moonrise, Moonset.
* Day-division table: Rahu Kaal / Yamaganda / Gulika Kaal / Abhijit Muhurta, each with a badge — `warn` "avoid", except Abhijit which is `ok` "auspicious" — plus the basis sentence.
* `<details>` with the method string, the exact Sun/Moon longitudes used (6 dp), the ayanamsa, and the notes list.

### 7.7 `DashaPanel`

`props: { dasha: VimshottariDashaResult, timezone: string }`.

* Badge row: birth nakshatra + pada, starting lord, balance at birth (`Ny Nm Nd`), year length.
* Highlighted panel showing the chain running at `asOfUtc` (Maha › Antar › Pratyantar › Sookshma) with each level's range.
* Expandable table. The API ships two levels (Mahadasha, each with `children` = its nine Antardashas); **levels 3 and 4 are computed in the browser** by calling the same pure `subPeriods(period)` used server-side. Local state tracks one open key per depth (`openMaha`, `openAntar`, `openPratyantar`); opening a level resets the deeper ones. Rows indent by `depth × 14px`, show a ▸/▾ marker, and the currently-running periods are tinted and badged `running`. Duration prints in years when ≥ 1, otherwise days.

Set `openMaha` initially to the running mahadasha so the table opens where the user cares.

### 7.8 `AshtakavargaPanel`

`props: { ashtakavarga: AshtakavargaResult }`. Local state: `planet: AvPlanet` (default `"Sun"`).

1. **Sarvashtakavarga** — 12 rows sorted by house: House · Rashi (+ Sanskrit) · Bindus · a strength bar scaled to the chart's own max, coloured `benefic` ≥ 28, `primary-500` ≥ 25, else `accent-500`. A badge reads `Total N / 337` — `ok` when N is 337, `bad` otherwise. That total is invariant for every chart ever cast, so a `bad` badge means a real bug, not an unusual chart.
2. **Bhinnashtakavarga grid** — 7 planets × 12 signs (3-letter sign headers) + total. The cell for the sign a planet itself occupies is bold with a `title`. A total that disagrees with the classical constant renders an inline `≠ N` badge. Rows are clickable and select the planet for the Prastara below.
3. **Prastarashtakavarga** — the selected planet's full 8 × 12 matrix: one row per contributor (7 planets + Lagna), `●` / `·` per sign, the contributor's own sign, the bindu count, and the benefic-house rule that produced the row. A bold totals row closes the table. A button group above also switches planets.
4. `<details>` with the method string and notes.

Showing the matrix rather than only the totals is the point of this panel — it is the intermediate step the whole app exists to expose.

### 7.9 `TransitPanel`

```ts
props: { natalResult: KundliCalculationResult; birthDetails: BirthDetails;
         ayanamsa: "lahiri" | "krishnamurti";
         onTransitResult?: (transit: TransitResult | null) => void }
```

Own state: `dateTime` (defaults to *now in the birth timezone*), `timezone` (defaults to the birth timezone but separately editable — a transit is often wanted for the querent's current location), `place`/`latitude`/`longitude` (default to the natal `birthDetails` but are independently editable — the querent may want the transit read for wherever they are *now*, not their birthplace), `transit`, `loading`, `error`, `chartView: "whole" | "cuspal" | "bhava" | "navamsa"`.

`POST /api/kundli/transit` sends the transit moment and the (possibly edited) latitude/longitude **plus the natal `ascendant` and `cusps.map(c => c.siderealLongitude)`** — the transit is placed into the natal houses and must never derive a second Ascendant. The timezone is validated client-side with `Intl.DateTimeFormat` before the request; latitude/longitude are parsed from text and rejected locally if not finite. On success, `setTransit(data)` and `onTransitResult?.(data)` — the latter is how the parent page surfaces the same result in the main Planetary Positions card's "Transit" tab (§6), so `TransitPanel` itself no longer renders its own `PlanetTable`.

Chart rendering reuses the natal chart's tab pattern: a `Whole Sign / Cuspal / Bhava Chalit / Navamsa` button row (`bg-neutral-100 p-1` segmented control, same markup as `secondChart` in `page.tsx`) selects which of `transit.chart` / `transit.cuspalChart` / `transit.bhavaChalitChart` / `transit.navamsaChart` is passed to `KundliChart`, always with `ascendant={natalResult.ascendant}` and a `systemLabel` ending in `"(natal)"`. The Cuspal and Bhava Chalit views additionally render `CuspTable` with the **natal** `cusps`/`cuspMethod` beneath the chart, since a transit has no cusps of its own.

### 7.10 `JplStatusBadge`

No props. On mount, `GET /api/jpl/test`; renders `Badge` — muted "Checking small bodies…", ok "Small bodies online", bad "Small bodies offline", with a `title` explaining that only Chiron and Kuber/Vishwakerma/Manmatha depend on the network. Uses a `cancelled` flag in the effect cleanup to avoid setting state after unmount.

### 7.11 `JplDebugPanel`

`props: { result }`. Lists every entry of `result.jplRequests` as `[EPHEM_TYPE] target: url` in mono, then an `Accordion` (single, collapsible) of raw responses for planets carrying `jplRequestUrl` / `jplRawResponse`, each in a dark `<pre>` with a Copy button (`navigator.clipboard`, "Copied" for 1.5 s). Falls back to "No live JPL requests were made for this result."

### 7.12 `CalculationDetails`

`props: { result, selected: PlanetResult | null }`, falling back to `planets[0]`. Seven `Tabs` walking the pipeline for one object: **JPL Data** (source, UTC instant, ecliptic latitude, request URL, notes) · **Tropical** · **Lahiri Sidereal** (ayanamsa used, sidereal longitude, method string) · **Rashi** (+ whole-sign house) · **Nakshatra** · **Pada** (+ motion and speed) · **KP Lords** (star/sub/sub-sub + an explanatory footnote). Values render through a `Row` helper with an optional mono style.

---

## 8. Chart rendering (`KundliChart`)

```ts
props: { chart: KundliChartData; planets: PlanetResult[]; ascendant: AscendantResult;
         systemLabel?: string /* default "Whole Sign house" */ }
```

One generic component renders **all four** chart views (Rashi, Cuspal, Bhava Chalit, Navamsa). It reads only the `chart` object handed to it and never recomputes a house — the caller decides which house system the data represents, and `systemLabel` only changes the tooltip wording.

**Geometry.** A 400 × 400 `viewBox`, `className="w-full h-auto"`, North Indian style with **fixed house positions**: house 1 is always the top-centre rhombus, numbering runs anticlockwise. The twelve polygons tile the board exactly (areas sum to 160 000; the four rhombi are 20 000 each, the eight corner triangles 10 000 each):

```ts
 1: [[200,0],[100,100],[200,200],[300,100]]      7: [[200,400],[100,300],[200,200],[300,300]]
 2: [[0,0],[200,0],[100,100]]                    8: [[200,400],[300,300],[400,400]]
 3: [[0,0],[100,100],[0,200]]                    9: [[400,400],[300,300],[400,200]]
 4: [[0,200],[100,100],[200,200],[100,300]]     10: [[400,200],[300,300],[200,200],[300,100]]
 5: [[0,200],[100,300],[0,400]]                 11: [[400,200],[300,100],[400,0]]
 6: [[0,400],[100,300],[200,400]]               12: [[400,0],[300,100],[200,0]]
```

The inner diamond's edges run parallel to the corner diagonals, so the diagonals meet those edges at (100,100), (300,100), (300,300), (100,300) — **not** at the centre. Getting this wrong produces the common malformed chart where the corner triangles hinge on the centre point.

Drawing order: background `rect` → both diagonals → the diamond `polygon` → per house, its outline, the **rashi number** (1 = Aries … 12 = Pisces, *not* the house number — house positions are fixed, signs rotate), an `Asc` marker in house 1, then the object abbreviations stacked 14 px apart.

Colours are literal hex, deliberately not tokens: board `#fffdf7`, lines `#2e2a5c`, sign number `#b06a2c` (Georgia serif, 14 px, bold), `Asc` and object labels `#1a1a2e` (Verdana, 11–12 px, bold).

Objects use two-letter abbreviations, keyed by the object's technical `name` (not its display `label`): Su Mo Me Ve Ma Ju Sa Ur Ne Pl Ra Ke Ch for the standard bodies, and Ku/Vi/Mm for the three small bodies (`2007 RH283`/`1999 JV127`/`2008 FC76`, i.e. Kuber/Vishwakerma/Manmatha) — their full `label` is too long to fit an on-chart cell, so it's reserved for tables and tooltips while the chart glyph stays a 2-letter abbreviation. Anything without an `OBJ_ABBR` entry falls back to its `label`, then the first two characters of its name. Each glyph is a Radix `Tooltip` trigger (`asChild` on the `<text>`) showing name, house + sign, sidereal longitude, rashi + DMS, nakshatra + pada, and source. A caption under the chart repeats the ascendant's rashi, DMS and KP lords.

---

## 9. PDF export (`ExportPdfButton`)

`props: { result }`. Renders a Button, an inline error line, and — off-screen at `left: -99999` — **all four charts** so the export never depends on which chart the on-screen toggle is showing.

Document: A4, points, 36 pt margins. Sections in order: title + generated timestamp · birth/ascendant summary · the four charts 2 × 2 · Placidus cusps · full planetary positions · Panchang (angas, sun/moon times, day divisions) · Vimshottari Dasha (mahadashas with their antardashas inline) · Ashtakavarga (BAV + SAV grid, then a Prastara table per planet) · warnings · footer. Everything except the charts is real `jspdf-autotable` text, so numbers stay selectable.

**Two failure modes that produced no file at all and must not regress:**

1. **`applyPlugin(jsPDF)` is mandatory.** `jspdf-autotable` v5 installs `doc.autoTable` on import *only* when it finds jsPDF on `window` — i.e. only for the UMD script build. Under a bundled ES import `window.jspdf` never exists, so importing for side effects is not enough and every `doc.autoTable(...)` call throws. Import `{ applyPlugin }` and apply it to the imported class.
2. **Charts are rasterized from their SVG, never with html2canvas.** html2canvas 1.4.x parses computed CSS itself and throws on modern colour functions; Tailwind 4's palette is authored in `oklch()`, so a single Tailwind colour class inside the captured node aborts the whole export. Instead: clone the `<svg>`, `XMLSerializer` → `data:image/svg+xml` → `Image` → `<canvas>` at 3× → `toDataURL("image/png")`. This is why the chart uses hard-coded hex (§8) — the serialized SVG carries no stylesheet.

Wrap the handler in `try/catch` and surface the message. Without it the button silently returns to idle and the reason is console-only.

---

## 10. Data contracts the UI reads

Full definitions live in `types/astrology.ts`. What the frontend actually depends on:

```ts
KundliCalculationResult {
  birthDetails, utcDateTime, julianDayUt,
  ayanamsa: { value, method },
  ascendant: AscendantResult,
  planets: PlanetResult[],
  chart, cuspalChart, bhavaChalitChart, navamsaChart: KundliChart,
  cusps: CuspInfo[], cuspMethod: string, cuspFallbackHouses: number[],
  ashtakavarga: AshtakavargaResult | null,
  dasha: VimshottariDashaResult | null,
  panchang: PanchangResult | null,
  jplRequests: { target, url, ephemType }[],
  warnings: string[],
}

KundliChart { ascendant, houses: { house, rashi, rashiSanskrit, objects: string[] }[] }
```

`houses[].objects` holds the identifier `label ?? name`; look objects up by that same key, never by `name` alone, or labelled small bodies vanish from the chart.

Three fields are nullable by design (`ashtakavarga`, `dasha`, `panchang`) — each is `null` when its inputs were unavailable, with the reason in `warnings`. Gate the corresponding card on the field, and never invent a placeholder.

### API endpoints consumed

| Endpoint | Method | Notes |
| --- | --- | --- |
| `/api/kundli/calculate` | POST | The main calculation. Errors return `{ error }` with 4xx/5xx |
| `/api/kundli/transit` | POST | Requires `natalAscendant` + `natalCuspsSidereal` echoed from a prior result |
| `/api/geocode/pincode?pincode=&country=` | GET | Returns `{ latitude, longitude, displayName, source, requestUrl, cached? }`; 429 carries a rate-limit message |
| `/api/jpl/test` | GET | `{ connected: boolean, … }` for the header badge |

---

## 11. Conventions worth preserving

* **Formatting helpers.** `formatDms(d, m, s)` → `09°55'22.15"` (zero-padded). Longitudes print to 4 dp in tables, 6 dp in detail views. Missing values are `—`, never `0` or blank.
* **Method strings are shown verbatim.** `ayanamsa.method`, `cuspMethod`, `panchang.method`, `dasha.system` are prose written by the calculation layer; render them as-is inside `<details>` or captions rather than paraphrasing.
* **Warnings are never swallowed.** Every `warnings[]` renders as an `Alert variant="warn"`.
* **Per-object source attribution stays visible.** `PlanetResult.source` is rendered verbatim in the last column of `PlanetTable` and in `CalculationDetails`, so which ephemeris answered for which object is always on screen. Do not collapse it to one app-level label.
* **Responsive.** Single column below `lg`; charts stack below `md`; every wide table scrolls inside its own container. The header nav is `hidden sm:flex`.
* **Accessibility gaps to close in the port.** Radix supplies focus management for tabs/tooltips/accordion, but the segmented chart switcher and the Ashtakavarga planet switcher are plain buttons without `aria-pressed`; the header nav items are `<span>`s, not links; tables have no captions.

---

## 12. Porting checklist

1. Copy the token block into the target theme, or map `primary/accent/benefic/afflicted` onto the host design system. Verify `bg-primary-950` renders on table headers before going further — a missing token fails silently.
2. Recreate the ten UI primitives (§4). Skip `select.tsx`; nothing imports it.
3. Recreate `lib/format/{date,time}.ts` plus `DateField` and `TimeField` **before** the forms, so no native `<input type="date">` or `type="time"` sneaks back in — and keep the conditional-resync guard in §7.2b, without which typing in either field fights the caret.
4. Port `KundliChart` with the polygon table verbatim and hard-coded hex.
5. Port the domain panels; keep every "computed server-side" boundary intact.
6. Port `ExportPdfButton` last, and preserve both gotchas in §9.
7. Nothing in the frontend picks an ephemeris. If the target app has a provider selector, delete it — the server routes per object by capability.
