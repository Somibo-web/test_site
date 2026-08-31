import { NextResponse } from "next/server";
import { fetchHorizons } from "@/lib/jpl/horizons";

export const dynamic = "force-dynamic";

/**
 * GET /api/jpl/test
 *
 * Sanity check: does a live request to NASA/JPL Horizons succeed from this
 * deployment? Requests the Sun's current position. Used by the header's
 * "JPL Connected / JPL Offline" indicator (spec section 35).
 */
export async function GET() {
  const start = Date.now();
  try {
    const result = await fetchHorizons({
      designation: "10", // Sun
      isSmallBody: false,
      utcDateTime: new Date().toISOString(),
      center: "500@399",
      ephemType: "OBSERVER",
    });

    if (!result.ok) {
      return NextResponse.json(
        { connected: false, error: result.error, requestUrl: result.requestUrl, latencyMs: Date.now() - start },
        { status: 200 }
      );
    }

    return NextResponse.json({
      connected: true,
      requestUrl: result.requestUrl,
      latencyMs: Date.now() - start,
      sample: result.rawText.split("\n").slice(0, 5).join("\n"),
    });
  } catch (e) {
    return NextResponse.json(
      {
        connected: false,
        error: e instanceof Error ? e.message : String(e),
        latencyMs: Date.now() - start,
      },
      { status: 200 }
    );
  }
}
