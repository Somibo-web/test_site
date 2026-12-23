import { NextRequest, NextResponse, after } from "next/server";
import { ZodError } from "zod";
import { kundliRequestSchema } from "@/lib/kundli/schema";
import { runKundliPipeline } from "@/lib/kundli/pipeline";
import { getEphemerisProvider } from "@/lib/ephemeris";
import { dateProblem } from "@/lib/kundli/dateRange";
import { HeldSmallBodyProvider } from "@/lib/ephemeris/heldSmallBodyProvider";
import type { BirthDetails } from "@/types/astrology";

export const dynamic = "force-dynamic";

/**
 * POST /api/kundli/calculate
 *
 * Body: { birthDate, birthTime, timezone, latitude, longitude, elevation?,
 *         calculationMode, place?, selectedTargets?, includeMinorBodies?,
 *         provider? }
 *
 * The frontend NEVER calls JPL Horizons directly (spec section 3) — this
 * route is the only place that talks to lib/ephemeris.
 */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body was not valid JSON." },
      { status: 400 }
    );
  }

  let input;
  try {
    input = kundliRequestSchema.parse(body);
  } catch (e) {
    if (e instanceof ZodError) {
      return NextResponse.json(
        { error: "Invalid request.", details: e.issues },
        { status: 400 }
      );
    }
    throw e;
  }

  const problem = dateProblem(input.birthDate);
  if (problem) {
    return NextResponse.json({ error: problem }, { status: 400 });
  }

  const birthDetails: BirthDetails = {
    birthDate: input.birthDate,
    birthTime: input.birthTime,
    timezone: input.timezone,
    latitude: input.latitude,
    longitude: input.longitude,
    elevation: input.elevation,
    calculationMode: input.calculationMode,
    place: input.place,
  };

  // Validate timezone is a real IANA name before we get to formula code.
  try {
    Intl.DateTimeFormat(undefined, { timeZone: birthDetails.timezone });
  } catch {
    return NextResponse.json(
      { error: `"${birthDetails.timezone}" is not a recognized IANA timezone name.` },
      { status: 400 }
    );
  }

  try {
    // Inside the try: it throws if the ephemeris file cannot be opened.
    const base = getEphemerisProvider(input.provider);
    let provider = base;
    if (input.live) {
      const held = new HeldSmallBodyProvider(base);
      // Lets background small-body fetches finish after the reply is sent.
      after(() => held.settled());
      provider = held;
    }
    const result = await runKundliPipeline({
      provider,
      birthDetails,
      selectedTargetNames: input.selectedTargets,
      includeMinorBodies: input.includeMinorBodies,
      ayanamsaMethod: input.ayanamsa,
    });
    return NextResponse.json(result);
  } catch (e) {
    console.error("[kundli/calculate] pipeline error:", e);
    const message = e instanceof Error ? e.message : "Unknown calculation error.";
    return NextResponse.json(
      { error: `Calculation failed: ${message}` },
      { status: 502 }
    );
  }
}
