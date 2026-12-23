import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { transitRequestSchema } from "@/lib/kundli/schema";
import { runTransitPipeline } from "@/lib/kundli/transitPipeline";
import { getEphemerisProvider } from "@/lib/ephemeris";
import { dateProblem } from "@/lib/kundli/dateRange";

export const dynamic = "force-dynamic";

/**
 * POST /api/kundli/transit
 *
 * Body: { transitDate, transitTime, timezone, latitude, longitude,
 *         elevation?, calculationMode, natalAscendant, natalCuspsSidereal,
 *         selectedTargets?, includeMinorBodies?, provider? }
 *
 * natalAscendant/natalCuspsSidereal come from a prior /api/kundli/calculate
 * response — this route never derives a second Ascendant for the transit
 * moment (see lib/kundli/transitPipeline.ts).
 */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body was not valid JSON." }, { status: 400 });
  }

  let input;
  try {
    input = transitRequestSchema.parse(body);
  } catch (e) {
    if (e instanceof ZodError) {
      return NextResponse.json({ error: "Invalid request.", details: e.issues }, { status: 400 });
    }
    throw e;
  }

  const problem = dateProblem(input.transitDate);
  if (problem) {
    return NextResponse.json({ error: problem }, { status: 400 });
  }

  try {
    Intl.DateTimeFormat(undefined, { timeZone: input.timezone });
  } catch {
    return NextResponse.json(
      { error: `"${input.timezone}" is not a recognized IANA timezone name.` },
      { status: 400 }
    );
  }

  try {
    // Inside the try: it throws if the ephemeris file cannot be opened.
    const provider = getEphemerisProvider(input.provider);
    const result = await runTransitPipeline({
      provider,
      transitDate: input.transitDate,
      transitTime: input.transitTime,
      timezone: input.timezone,
      latitude: input.latitude,
      longitude: input.longitude,
      elevation: input.elevation,
      calculationMode: input.calculationMode,
      natalAscendant: input.natalAscendant,
      natalCuspsSidereal: input.natalCuspsSidereal,
      selectedTargetNames: input.selectedTargets,
      includeMinorBodies: input.includeMinorBodies,
      ayanamsaMethod: input.ayanamsa,
    });
    return NextResponse.json(result);
  } catch (e) {
    console.error("[kundli/transit] pipeline error:", e);
    const message = e instanceof Error ? e.message : "Unknown calculation error.";
    return NextResponse.json({ error: `Transit calculation failed: ${message}` }, { status: 502 });
  }
}
