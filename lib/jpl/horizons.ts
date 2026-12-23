import type { HorizonsRawResult, HorizonsRequestParams } from "@/types/jpl";

/**
 * Thin, honest client for the real NASA/JPL Horizons API.
 *
 * https://ssd.jpl.nasa.gov/api/horizons.api
 * Docs: https://ssd-api.jpl.nasa.gov/doc/horizons.html
 *
 * This module NEVER fabricates a response. If the network call fails, it
 * returns { ok: false, error } and the caller must surface that failure —
 * see lib/ephemeris/jplProvider.ts and lib/ephemeris/mockProvider.ts for how
 * failures are handled without inventing data.
 *
 * Per JPL's fair-use policy (documented in the uploaded technical doc,
 * section 13): only one request in flight at a time, no simultaneous bursts.
 * getHorizonsPositionsSequential() below enforces this for multi-target
 * requests instead of firing them all in parallel.
 */

const HORIZONS_BASE_URL =
  process.env.JPL_HORIZONS_BASE_URL ?? "https://ssd.jpl.nasa.gov/api/horizons.api";

/**
 * "1985-12-31T22:36:07Z" -> "1985-12-31 22:36:07"
 *
 * Per the integration spec (§6/§14): the exact birth second must reach
 * Horizons, never silently truncated to the minute. Previously this dropped
 * seconds entirely, which for a birth time with non-zero seconds could shift
 * the requested instant by up to 59s — for the Moon (~13 deg/day) that's
 * enough to be a real, measurable longitude error, not just cosmetic.
 */
function isoToHorizonsTime(isoUtc: string): string {
  const d = new Date(isoUtc);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(
    d.getUTCHours()
  )}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

function addSecondsIso(isoUtc: string, seconds: number): string {
  const d = new Date(new Date(isoUtc).getTime() + seconds * 1_000);
  return d.toISOString();
}

/** COMMAND value: small bodies use DES=; major bodies/nodes use their numeric JPL body ID directly. */
function buildCommand(designation: string, isSmallBody: boolean): string {
  return isSmallBody ? `DES=${designation};` : designation;
}

export function buildObserverUrl(params: HorizonsRequestParams): string {
  const start = isoToHorizonsTime(params.utcDateTime);
  const stop = isoToHorizonsTime(addSecondsIso(params.utcDateTime, 60));
  const command = buildCommand(params.designation, params.isSmallBody);

  const qs = new URLSearchParams({
    format: "text",
    COMMAND: `'${command}'`,
    OBJ_DATA: "'NO'",
    MAKE_EPHEM: "'YES'",
    EPHEM_TYPE: "'OBSERVER'",
    CENTER: `'${params.center}'`,
    START_TIME: `'${start}'`,
    STOP_TIME: `'${stop}'`,
    STEP_SIZE: "'1m'",
    // 31 = ObsEcLon, ObsEcLat (apparent, ecliptic-of-date, light-time +
    // gravitational deflection + stellar aberration corrected)
    QUANTITIES: "'31'",
  });
  if (params.siteCoord) {
    qs.set("SITE_COORD", `'${params.siteCoord}'`);
  }

  return `${HORIZONS_BASE_URL}?${qs.toString()}`;
}

export function buildVectorsUrl(params: HorizonsRequestParams): string {
  const start = isoToHorizonsTime(params.utcDateTime);
  const stop = isoToHorizonsTime(addSecondsIso(params.utcDateTime, 60));
  const command = buildCommand(params.designation, params.isSmallBody);

  const qs = new URLSearchParams({
    format: "text",
    COMMAND: `'${command}'`,
    OBJ_DATA: "'NO'",
    MAKE_EPHEM: "'YES'",
    EPHEM_TYPE: "'VECTORS'",
    CENTER: `'${params.center}'`,
    START_TIME: `'${start}'`,
    STOP_TIME: `'${stop}'`,
    STEP_SIZE: "'1m'",
    REF_PLANE: `'${params.refPlane ?? "ECLIPTIC"}'`,
    VEC_TABLE: "'2'", // position + velocity
  });

  return `${HORIZONS_BASE_URL}?${qs.toString()}`;
}

export function buildHorizonsUrl(params: HorizonsRequestParams): string {
  switch (params.ephemType) {
    case "VECTORS":
      return buildVectorsUrl(params);
    case "OBSERVER":
    default:
      return buildObserverUrl(params);
  }
}

/**
 * Performs the actual HTTPS GET against Horizons. Real, unmodified request —
 * no mock branch lives in this function. Timeout + one retry on network
 * failure (not on a valid-but-erroring Horizons response).
 */
export async function fetchHorizons(
  params: HorizonsRequestParams,
  opts: { timeoutMs?: number; retries?: number } = {}
): Promise<HorizonsRawResult> {
  const url = buildHorizonsUrl(params);
  const timeoutMs = opts.timeoutMs ?? 15_000;
  const maxRetries = opts.retries ?? 1;

  let lastError: string | undefined;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
      clearTimeout(timer);
      if (!res.ok) {
        lastError = `Horizons responded with HTTP ${res.status}`;
        continue;
      }
      const text = await res.text();
      if (!text.includes("$$SOE") && params.ephemType !== "ELEMENTS") {
        lastError =
          "Horizons response did not contain an ephemeris data block ($$SOE/$$EOE) — the target designation may be unrecognized or ambiguous.";
        return { requestUrl: url, rawText: text, fetchedAt: new Date().toISOString(), ok: false, error: lastError };
      }
      return { requestUrl: url, rawText: text, fetchedAt: new Date().toISOString(), ok: true };
    } catch (e) {
      clearTimeout(timer);
      lastError = e instanceof Error ? e.message : String(e);
    }
  }

  return {
    requestUrl: url,
    rawText: "",
    fetchedAt: new Date().toISOString(),
    ok: false,
    error: lastError ?? "Unknown Horizons fetch failure",
  };
}

/** Parses the OBSERVER $$SOE/$$EOE block for ObsEcLon/ObsEcLat (QUANTITIES=31). */
export function parseObserverEcliptic(rawText: string): { obsEcLon: number; obsEcLat: number; utcTime: string } | null {
  const lines = rawText.split("\n");
  const soe = lines.indexOf("$$SOE");
  const eoe = lines.indexOf("$$EOE");
  if (soe === -1 || eoe === -1 || eoe <= soe + 1) return null;
  const dataLine = lines[soe + 1].trim();
  const parts = dataLine.split(/\s+/);
  // Format: "1985-Dec-31 22:36 193.1517213 -21.1514326". With an observer site
  // a Sun/Moon marker column may sit before the two numbers: read from the end.
  if (parts.length < 4) return null;
  const utcTime = `${parts[0]} ${parts[1]}`;
  const obsEcLon = parseFloat(parts[parts.length - 2]);
  const obsEcLat = parseFloat(parts[parts.length - 1]);
  if (Number.isNaN(obsEcLon) || Number.isNaN(obsEcLat)) return null;
  return { obsEcLon, obsEcLat, utcTime };
}

/**
 * Fetches multiple targets SEQUENTIALLY (never in parallel), per Horizons
 * fair-use policy §13 in the technical doc. Small delay between requests.
 */
export async function fetchHorizonsSequential(
  paramsList: HorizonsRequestParams[],
  opts: { delayMs?: number } = {}
): Promise<HorizonsRawResult[]> {
  const results: HorizonsRawResult[] = [];
  for (const params of paramsList) {
    const result = await fetchHorizons(params);
    results.push(result);
    if (opts.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs));
  }
  return results;
}
