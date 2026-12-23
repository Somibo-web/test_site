import { z } from "zod";

export const kundliRequestSchema = z.object({
  birthDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "birthDate must be in YYYY-MM-DD format"),
  birthTime: z
    .string()
    .regex(/^\d{2}:\d{2}(:\d{2})?$/, "birthTime must be in HH:mm or HH:mm:ss format"),
  timezone: z.string().min(1, "timezone is required (IANA name, e.g. Asia/Kolkata)"),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  elevation: z.number().optional(),
  calculationMode: z.enum(["geocentric", "topocentric"]).default("geocentric"),
  place: z.string().optional(),
  selectedTargets: z.array(z.string()).optional(),
  includeMinorBodies: z.boolean().optional(),
  provider: z.enum(["hybrid", "jpl", "de", "mock"]).optional(),
  ayanamsa: z.enum(["lahiri", "krishnamurti"]).optional(),
  /** A live-chart tick: small-body positions are held for 10 minutes. */
  live: z.boolean().optional(),
});

export type KundliRequestInput = z.infer<typeof kundliRequestSchema>;

/**
 * Transit (Gochar) request — planetary positions for a chosen "transit"
 * date/time, placed into houses relative to an ALREADY-COMPUTED natal
 * Ascendant (and, for the Cuspal/Bhava Chalit views, the natal cusps too).
 * The client passes those back verbatim from its last /calculate response
 * rather than this endpoint re-deriving a second Ascendant — this app's
 * single-canonical-Ascendant rule (see lib/astrology/houses.ts) applies
 * across endpoints, not just within one.
 */
const ascendantResultSchema = z.object({
  siderealLongitude: z.number(),
  rashi: z.string(),
  rashiSanskrit: z.string(),
  degree: z.number(),
  minute: z.number(),
  second: z.number(),
  nakshatra: z.string(),
  pada: z.number(),
  kpStarLord: z.string(),
  kpSubLord: z.string(),
  kpSubSubLord: z.string(),
  source: z.string(),
  navamsaRashi: z.string(),
  navamsaRashiSanskrit: z.string(),
  navamsaDegreeInPart: z.number(),
});

export const transitRequestSchema = z.object({
  transitDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "transitDate must be in YYYY-MM-DD format"),
  transitTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "transitTime must be in HH:mm or HH:mm:ss format"),
  timezone: z.string().min(1),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  elevation: z.number().optional(),
  calculationMode: z.enum(["geocentric", "topocentric"]).default("geocentric"),
  natalAscendant: ascendantResultSchema,
  natalCuspsSidereal: z.array(z.number()).length(12, "natalCuspsSidereal must have exactly 12 values"),
  selectedTargets: z.array(z.string()).optional(),
  includeMinorBodies: z.boolean().optional(),
  provider: z.enum(["hybrid", "jpl", "de", "mock"]).optional(),
  ayanamsa: z.enum(["lahiri", "krishnamurti"]).optional(),
});

export type TransitRequestInput = z.infer<typeof transitRequestSchema>;
