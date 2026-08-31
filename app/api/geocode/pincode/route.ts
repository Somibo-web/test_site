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
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const pincode = searchParams.get("pincode")?.trim();
  const country = searchParams.get("country")?.trim() || "India";

  if (!pincode) {
    return NextResponse.json({ error: "pincode query parameter is required." }, { status: 400 });
  }

  const url = `https://nominatim.openstreetmap.org/search?${new URLSearchParams({
    postalcode: pincode,
    country,
    format: "json",
    addressdetails: "1",
    limit: "1",
  }).toString()}`;

  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        "User-Agent": "jpl-kundli-lab/1.0 (technical validation tool; contact via project repository)",
      },
      cache: "no-store",
    });
  } catch (e) {
    return NextResponse.json(
      { error: `Could not reach the geocoding service (Nominatim/OpenStreetMap). (${e instanceof Error ? e.message : String(e)})` },
      { status: 502 }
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
  return NextResponse.json({
    latitude: Number(match.lat),
    longitude: Number(match.lon),
    displayName: match.display_name,
    source: "OpenStreetMap Nominatim (postalcode search)",
    requestUrl: url,
  });
}
