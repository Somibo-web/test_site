/**
 * Small-body identity verification via NASA/JPL Horizons' dedicated lookup
 * endpoint — kept separate from horizons.ts (which fetches positions) so a
 * failed/ambiguous lookup can be handled BEFORE a position request is even
 * attempted, per the integration spec's §5 requirement:
 *
 *   "Do not silently substitute a different object when an object lookup
 *   fails. If the object cannot be resolved: status = 'unsupported_object'
 *   and return a clear error."
 *
 * https://ssd.jpl.nasa.gov/api/horizons_lookup.api
 */

const LOOKUP_BASE_URL =
  process.env.JPL_HORIZONS_LOOKUP_URL ?? "https://ssd.jpl.nasa.gov/api/horizons_lookup.api";

export interface HorizonsLookupMatch {
  type: string;
  pdes: string;
  spkid: string;
  name: string;
  alias: string[];
}

export type HorizonsLookupResult =
  | { status: "resolved"; match: HorizonsLookupMatch; requestUrl: string }
  | { status: "ambiguous"; matches: HorizonsLookupMatch[]; requestUrl: string }
  | { status: "unsupported_object"; error: string; requestUrl: string };

/**
 * Verifies a small-body designation actually resolves to exactly one known
 * JPL object before any position is calculated for it. Never guesses: an
 * empty or multi-match result is reported as-is, not silently resolved.
 */
export async function verifySmallBodyDesignation(
  designation: string,
  opts: { timeoutMs?: number } = {}
): Promise<HorizonsLookupResult> {
  const url = `${LOOKUP_BASE_URL}?${new URLSearchParams({
    sstr: designation,
    format: "json",
  }).toString()}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 10_000);

  try {
    const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
    clearTimeout(timer);
    if (!res.ok) {
      return { status: "unsupported_object", error: `Horizons lookup responded with HTTP ${res.status}`, requestUrl: url };
    }
    const json = (await res.json()) as {
      count?: number;
      result?: Array<{ type: string; pdes: string; spkid: string; name: string; alias?: string[] }>;
      message?: string;
    };

    const matches: HorizonsLookupMatch[] = (json.result ?? []).map((r) => ({
      type: r.type,
      pdes: r.pdes,
      spkid: r.spkid,
      name: r.name,
      alias: r.alias ?? [],
    }));

    if (matches.length === 0) {
      return {
        status: "unsupported_object",
        error: json.message ?? `No JPL small-body match found for designation "${designation}".`,
        requestUrl: url,
      };
    }
    if (matches.length > 1) {
      return { status: "ambiguous", matches, requestUrl: url };
    }
    return { status: "resolved", match: matches[0], requestUrl: url };
  } catch (e) {
    clearTimeout(timer);
    return {
      status: "unsupported_object",
      error: e instanceof Error ? e.message : String(e),
      requestUrl: url,
    };
  }
}
