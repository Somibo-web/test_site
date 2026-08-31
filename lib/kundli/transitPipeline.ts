import type { AscendantResult, CalculationMode, TransitResult, PlanetResult } from "@/types/astrology";
import { STANDARD_PLANETS, MINOR_BODIES, CHIRON } from "@/lib/jpl/targets";
import type { EphemerisProvider } from "@/lib/ephemeris/provider";
import { localToUtcIso } from "@/lib/astrology/coordinates";
import { julianDayFromUtcIso, ayanamsaForMethod, type AyanamsaMethod } from "@/lib/astrology/sidereal";
import { meanNodeLongitude, meanNodeSpeedDegPerDay, NODE_CHOICE_LABEL } from "@/lib/astrology/nodes";
import { buildChart } from "@/lib/astrology/houses";
import { buildCuspalChart, buildBhavaChalitChart } from "@/lib/astrology/bhava";
import { navamsaFromSiderealLongitude, buildNavamsaChart } from "@/lib/astrology/navamsa";
import { planetResultFromRaw } from "@/lib/kundli/pipeline";

export interface RunTransitPipelineOptions {
  provider: EphemerisProvider;
  transitDate: string;
  transitTime: string;
  timezone: string;
  latitude: number;
  longitude: number;
  elevation?: number;
  calculationMode: CalculationMode;
  natalAscendant: AscendantResult;
  natalCuspsSidereal: number[];
  selectedTargetNames?: string[];
  includeMinorBodies?: boolean;
  /** Must match the ayanamsa method the natal chart (natalAscendant/natalCuspsSidereal) was computed with. */
  ayanamsaMethod?: AyanamsaMethod;
}

/**
 * Transit (Gochar) chart: planetary positions for `transitDate`/`transitTime`
 * placed into houses relative to the NATAL Ascendant and NATAL cusps passed
 * in — never a freshly-computed Ascendant for the transit moment, which
 * would answer a different question ("what's rising right now" rather than
 * "where are the planets moving through this person's houses today").
 * Otherwise identical machinery to runKundliPipeline (lib/kundli/pipeline.ts):
 * same provider interface, same warnings-not-fabrication policy on a
 * per-object fetch failure.
 */
export async function runTransitPipeline(opts: RunTransitPipelineOptions): Promise<TransitResult> {
  const { provider, natalAscendant, natalCuspsSidereal } = opts;
  const ayanamsaMethod: AyanamsaMethod = opts.ayanamsaMethod ?? "lahiri";
  const warnings: string[] = [];

  const utcDateTime = localToUtcIso(opts.transitDate, opts.transitTime, opts.timezone);
  const julianDayUt = julianDayFromUtcIso(utcDateTime);

  const requestedNames = opts.selectedTargetNames;
  const planetTargets = requestedNames
    ? STANDARD_PLANETS.filter((p) => requestedNames.includes(p.name))
    : STANDARD_PLANETS;
  const minorBodyTargets =
    opts.includeMinorBodies === false
      ? []
      : requestedNames
      ? MINOR_BODIES.filter((p) => requestedNames.includes(p.name) || requestedNames.includes(p.label ?? ""))
      : MINOR_BODIES;
  const chironTargets = requestedNames ? (requestedNames.includes(CHIRON.name) ? [CHIRON] : []) : [CHIRON];

  const observer = { latitude: opts.latitude, longitude: opts.longitude, elevation: opts.elevation };

  const jplRequests: TransitResult["jplRequests"] = [];
  const planets: PlanetResult[] = [];

  for (const target of [...planetTargets, ...chironTargets, ...minorBodyTargets]) {
    try {
      const raw = await provider.getPosition(target, utcDateTime, opts.calculationMode, observer);
      if (raw.requestUrl) {
        jplRequests.push({ target: target.name, url: raw.requestUrl, ephemType: "OBSERVER" });
      }
      planets.push(
        planetResultFromRaw(
          target.name,
          target.label,
          target.type,
          raw.source,
          raw.tropicalLongitude,
          raw.tropicalLatitude,
          raw.distanceAu,
          raw.speedDegPerDay,
          julianDayUt,
          natalAscendant.siderealLongitude,
          natalCuspsSidereal,
          ayanamsaMethod,
          utcDateTime,
          { jplRequestUrl: raw.requestUrl, jplRawResponse: raw.rawResponse, notes: raw.notes }
        )
      );
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      warnings.push(`${target.name}: ${message}`);
    }
  }

  const shouldIncludeNodes = !requestedNames || requestedNames.includes("Rahu") || requestedNames.includes("Ketu");
  if (shouldIncludeNodes) {
    const rahuTropical = meanNodeLongitude(julianDayUt);
    const rahuSpeed = meanNodeSpeedDegPerDay();
    planets.push(
      planetResultFromRaw(
        "Rahu",
        undefined,
        "node",
        `Formula (${NODE_CHOICE_LABEL})`,
        rahuTropical,
        null,
        null,
        rahuSpeed,
        julianDayUt,
        natalAscendant.siderealLongitude,
        natalCuspsSidereal,
        ayanamsaMethod,
        utcDateTime,
        { notes: [`Node choice: ${NODE_CHOICE_LABEL}.`] }
      )
    );
    const ketuTropical = (rahuTropical + 180) % 360;
    planets.push(
      planetResultFromRaw(
        "Ketu",
        undefined,
        "node",
        `Formula (derived: Rahu + 180°, ${NODE_CHOICE_LABEL})`,
        ketuTropical,
        null,
        null,
        rahuSpeed,
        julianDayUt,
        natalAscendant.siderealLongitude,
        natalCuspsSidereal,
        ayanamsaMethod,
        utcDateTime,
        { notes: [`Node choice: ${NODE_CHOICE_LABEL}.`] }
      )
    );
  }

  const chart = buildChart(natalAscendant, planets);
  const cuspalChart = buildCuspalChart(natalAscendant, planets, natalCuspsSidereal);
  const bhavaChalitChart = buildBhavaChalitChart(natalAscendant, planets, natalCuspsSidereal);
  const ascNavamsa = navamsaFromSiderealLongitude(natalAscendant.siderealLongitude);
  const navamsaChart = buildNavamsaChart(natalAscendant, ascNavamsa, planets);

  const transitAyanamsa = ayanamsaForMethod(ayanamsaMethod, julianDayUt);

  return {
    utcDateTime,
    julianDayUt,
    ayanamsa: {
      value: transitAyanamsa.value,
      method: `${transitAyanamsa.label} (evaluated at the transit Julian Day — same method as the natal calculation)`,
    },
    planets,
    chart,
    cuspalChart,
    bhavaChalitChart,
    navamsaChart,
    jplRequests,
    warnings,
  };
}
