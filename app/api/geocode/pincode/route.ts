import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * GET /api/geocode/pincode?pincode=141001&country=India
 *
 * Resolves a postal code to latitude/longitude via OpenStreetMap's Nominatim
 * search API — a real, live geocoding lookup, not a hardcoded/approximated
 * table, consistent with this app's "never fabricate a value" policy. Server
 * route (not called from the client directly) so the required User-Agent
 * header and Nominatim's usage policy (nominatim.org/release-docs/latest/api/Usage-policy/)
 * are enforced in one place. Returns the resolved place name alongside the
 * coordinates so the caller can show what was actually matched rather than
 * silently trusting a pincode-to-coordinate guess.
 *
 * RATE LIMITING. Nominatim's public instance allows at most ONE request per
 * second per client and answers HTTP 429 when that is exceeded — which it
 * was, because nothing here paced the outbound calls. Three measures, in the
 * order they take effect:
 *
 *   1. CACHE. A resolved pincode is memoized for a day. Postal-code
 *      centroids do not move, so a repeated lookup — the common case when
 *      someone re-runs a chart — never leaves this process.
 *   2. THROTTLE. Outbound requests are serialized through one promise chain
 *      with a minimum gap between them, so this app cannot itself breach the
 *      one-per-second rule no matter how fast the button is clicked.
 *   3. RETRY, ONCE. A 429 that arrives anyway (the public instance is shared
 *      — a neighbouring client on the same egress IP can exhaust the budget)
 *      is retried a single time, honouring `Retry-After` when sent.
 *
 * If it still fails, the 429 is passed through as a 429 with an actionable
 * message rather than being flattened into a generic 502 — the user needs to
 * know this is "wait a moment", not "the service is broken".
 */

interface GeocodeHit {
  latitude: number;
  longitude: number;
  displayName: string;
  source: string;
  requestUrl: string;
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MIN_REQUEST_GAP_MS = 1100; // Nominatim allows 1 req/s; leave headroom.
const MAX_RETRY_WAIT_MS = 3000;

const cache = new Map<string, { value: GeocodeHit; expiresAt: number }>();

// One promise chain shared by every in-flight request to this route, so the
// outbound calls are strictly sequential and spaced. Awaiting the previous
// link before scheduling the next is what makes the gap hold under
// concurrency; a bare timestamp check would let simultaneous requests
// through together.
let throttleChain: Promise<void> = Promise.resolve();
let lastRequestAt = 0;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function throttled<T>(task: () => Promise<T>): Promise<T> {
  const run = throttleChain.then(async () => {
    const wait = lastRequestAt + MIN_REQUEST_GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequestAt = Date.now();
    return task();
  });
  // Keep the chain alive even if this task rejects, or one failure would
  // wedge every later lookup.
  throttleChain = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const pincode = searchParams.get("pincode")?.trim();
  const country = searchParams.get("country")?.trim() || "India";

  if (!pincode) {
    return NextResponse.json({ error: "pincode query parameter is required." }, { status: 400 });
  }

  const cacheKey = `${country.toLowerCase()}|${pincode}`;
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json({ ...cached.value, cached: true });
  }

  const url = `https://nominatim.openstreetmap.org/search?${new URLSearchParams({
    postalcode: pincode,
    country,
    format: "json",
    addressdetails: "1",
    limit: "1",
  }).toString()}`;

  const fetchOnce = () =>
    throttled(() =>
      fetch(url, {
        headers: {
          "User-Agent": "jpl-kundli-lab/1.0 (technical validation tool; contact via project repository)",
        },
        cache: "no-store",
      })
    );

  let res: Response;
  try {
    res = await fetchOnce();

    if (res.status === 429) {
      const retryAfterHeader = Number(res.headers.get("retry-after"));
      const retryWait = Number.isFinite(retryAfterHeader) && retryAfterHeader > 0
        ? Math.min(retryAfterHeader * 1000, MAX_RETRY_WAIT_MS)
        : MIN_REQUEST_GAP_MS;
      await sleep(retryWait);
      res = await fetchOnce();
    }
  } catch (e) {
    return NextResponse.json(
      { error: `Could not reach the geocoding service (Nominatim/OpenStreetMap). (${e instanceof Error ? e.message : String(e)})` },
      { status: 502 }
    );
  }

  if (res.status === 429) {
    return NextResponse.json(
      {
        error:
          "OpenStreetMap's geocoding service is rate-limiting this lookup (HTTP 429). It allows one request per second and is shared with other users. Wait a few seconds and try again, or type the latitude and longitude in directly.",
      },
      { status: 429 }
    );
  }

  if (!res.ok) {
    return NextResponse.json(
      { error: `Geocoding service returned HTTP ${res.status}.` },
      { status: 502 }
    );
  }

  const results = (await res.json()) as Array<{
    lat: string;
    lon: string;
    display_name: string;
    address?: Record<string, string>;
  }>;

  if (results.length === 0) {
    return NextResponse.json(
      { error: `No location found for pincode "${pincode}" in ${country}. Enter latitude/longitude manually.` },
      { status: 404 }
    );
  }

  const match = results[0];
  const hit: GeocodeHit = {
    latitude: Number(match.lat),
    longitude: Number(match.lon),
    displayName: match.display_name,
    source: "OpenStreetMap Nominatim (postalcode search)",
    requestUrl: url,
  };
  cache.set(cacheKey, { value: hit, expiresAt: Date.now() + CACHE_TTL_MS });

  return NextResponse.json(hit);
}
