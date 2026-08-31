import type {
  AscendantResult,
  BirthDetails,
  CuspInfo,
  KundliCalculationResult,
  PlanetResult,
} from "@/types/astrology";
import { STANDARD_PLANETS, MINOR_BODIES, CHIRON, findTarget } from "@/lib/jpl/targets";
import type { EphemerisProvider } from "@/lib/ephemeris/provider";
import { localToUtcIso, motionFromSpeed } from "@/lib/astrology/coordinates";
import { julianDayFromUtcIso, tropicalToSidereal, type AyanamsaMethod } from "@/lib/astrology/sidereal";
import { rashiFromSiderealLongitude } from "@/lib/astrology/rashi";
import { nakshatraFromSiderealLongitude } from "@/lib/astrology/nakshatra";
import { calculateTropicalAscendant } from "@/lib/astrology/ascendant";
import { buildChart, houseOfLongitude } from "@/lib/astrology/houses";
import { meanNodeLongitude, meanNodeSpeedDegPerDay, NODE_CHOICE_LABEL } from "@/lib/astrology/nodes";
import { kpLordsFromSiderealLongitude } from "@/lib/astrology/kp";
import { calculatePlacidusCusps } from "@/lib/astrology/cusps";
import { cuspalHouseOfLongitude, bhavaChalitHouseOfLongitude, buildCuspalChart, buildBhavaChalitChart } from "@/lib/astrology/bhava";
import { navamsaFromSiderealLongitude, buildNavamsaChart } from "@/lib/astrology/navamsa";

export interface RunKundliPipelineOptions {
  provider: EphemerisProvider;
  birthDetails: BirthDetails;
  selectedTargetNames?: string[]; // if omitted, uses all standard planets + minor bodies
  includeMinorBodies?: boolean;
  ayanamsaMethod?: AyanamsaMethod; // defaults to "lahiri" — see lib/astrology/sidereal.ts
}

export function planetResultFromRaw(
  name: string,
  label: string | undefined,
  type: PlanetResult["type"],
  source: string,
  tropicalLongitude: number,
  tropicalLatitude: number | null,
  distanceAu: number | null,
  speedDegPerDay: number | null,
  julianDayUt: number,
  ascendantSidereal: number,
  cuspsSidereal: number[],
  ayanamsaMethod: AyanamsaMethod,
  utcDateTime: string,
  extra: { jplRequestUrl?: string; jplRawResponse?: string; notes?: string[] }
): PlanetResult {
  const { tropicalLongitude: normTropical, ayanamsa, siderealLongitude } = tropicalToSidereal(
    tropicalLongitude,
    julianDayUt,
    ayanamsaMethod
  );
  const rashiPos = rashiFromSiderealLongitude(siderealLongitude);
  const nakPos = nakshatraFromSiderealLongitude(siderealLongitude);
  const kp = kpLordsFromSiderealLongitude(siderealLongitude);
  const house = houseOfLongitude(siderealLongitude, ascendantSidereal);
  const cuspalHouse = cuspalHouseOfLongitude(siderealLongitude, cuspsSidereal);
  const bhavaChalitHouse = bhavaChalitHouseOfLongitude(siderealLongitude, cuspsSidereal);
  const navamsaPos = navamsaFromSiderealLongitude(siderealLongitude);

  return {
    name,
    label,
    type,
    source,
    rawLongitude: normTropical,
    rawLatitude: tropicalLatitude,
    distanceAu,
    ayanamsa,
    siderealLongitude,
    rashi: rashiPos.rashi.name,
    rashiSanskrit: rashiPos.rashi.sanskrit,
    degreeInSign: rashiPos.degreeInSign,
    degree: rashiPos.degree,
    minute: rashiPos.minute,
    second: rashiPos.second,
    nakshatra: nakPos.nakshatra,
    pada: nakPos.pada,
    degreeInNakshatra: nakPos.degreeInNakshatra,
    kpStarLord: kp.starLord,
    kpSubLord: kp.subLord,
    kpSubSubLord: kp.subSubLord,
    house,
    cuspalHouse,
    bhavaChalitHouse,
    navamsaRashi: navamsaPos.rashi.name,
    navamsaRashiSanskrit: navamsaPos.rashi.sanskrit,
    navamsaDegreeInPart: navamsaPos.degreeInNavamsaPart,
    motion: motionFromSpeed(speedDegPerDay),
    speedDegPerDay,
    jplRequestUrl: extra.jplRequestUrl,
    jplRawResponse: extra.jplRawResponse,
    calculatedAt: utcDateTime,
    notes: extra.notes,
  };
}

export async function runKundliPipeline(opts: RunKundliPipelineOptions): Promise<KundliCalculationResult> {
  const { provider, birthDetails } = opts;
  const ayanamsaMethod: AyanamsaMethod = opts.ayanamsaMethod ?? "lahiri";
  const warnings: string[] = [];

  const utcDateTime = localToUtcIso(birthDetails.birthDate, birthDetails.birthTime, birthDetails.timezone);
  const julianDayUt = julianDayFromUtcIso(utcDateTime);

  // --- Ascendant (never from JPL — a formula computation from birth data) ---
  const ascCalc = calculateTropicalAscendant(utcDateTime, birthDetails.latitude, birthDetails.longitude);
  const ascSidereal = tropicalToSidereal(ascCalc.tropicalLongitude, julianDayUt, ayanamsaMethod);
  const ascRashi = rashiFromSiderealLongitude(ascSidereal.siderealLongitude);
  const ascNak = nakshatraFromSiderealLongitude(ascSidereal.siderealLongitude);
  const ascKp = kpLordsFromSiderealLongitude(ascSidereal.siderealLongitude);
  const ascNavamsa = navamsaFromSiderealLongitude(ascSidereal.siderealLongitude);
  const ascendant: AscendantResult = {
    siderealLongitude: ascSidereal.siderealLongitude,
    rashi: ascRashi.rashi.name,
    rashiSanskrit: ascRashi.rashi.sanskrit,
    degree: ascRashi.degree,
    minute: ascRashi.minute,
    second: ascRashi.second,
    nakshatra: ascNak.nakshatra,
    pada: ascNak.pada,
    kpStarLord: ascKp.starLord,
    kpSubLord: ascKp.subLord,
    kpSubSubLord: ascKp.subSubLord,
    source: "Formula (Meeus GMST + mean obliquity + spherical ascendant formula), see lib/astrology/ascendant.ts",
    navamsaRashi: ascNavamsa.rashi.name,
    navamsaRashiSanskrit: ascNavamsa.rashi.sanskrit,
    navamsaDegreeInPart: ascNavamsa.degreeInNavamsaPart,
  };

  // --- Placidus house cusps (for the Cuspal/KP chart and Bhava Chalit chart —
  // this app's default remains Whole Sign, see lib/astrology/houses.ts; these
  // are additional views, not a replacement). ---
  const placidus = calculatePlacidusCusps(julianDayUt, birthDetails.latitude, birthDetails.longitude);
  const cuspsSidereal = placidus.cuspsTropical.map(
    (trop) => tropicalToSidereal(trop, julianDayUt, ayanamsaMethod).siderealLongitude
  );
  const cusps: CuspInfo[] = cuspsSidereal.map((lon, i) => {
    const rashiPos = rashiFromSiderealLongitude(lon);
    return {
      house: i + 1,
      siderealLongitude: lon,
      rashi: rashiPos.rashi.name,
      rashiSanskrit: rashiPos.rashi.sanskrit,
      degree: rashiPos.degree,
      minute: rashiPos.minute,
      second: rashiPos.second,
    };
  });
  if (placidus.fallbackCusps.length > 0) {
    warnings.push(
      `Placidus cusps ${placidus.fallbackCusps.join(", ")}: could not converge (circumpolar latitude) — used Equal-house fallback for these cusps only.`
    );
  }

  // --- Which targets to fetch ---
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

  // Chiron is selected independently of `includeMinorBodies` — that flag gates
  // the three spec-mandated X/Y/Z test objects, and Chiron is not one of them.
  const chironTargets = requestedNames
    ? requestedNames.includes(CHIRON.name)
      ? [CHIRON]
      : []
    : [CHIRON];

  const observer = {
    latitude: birthDetails.latitude,
    longitude: birthDetails.longitude,
    elevation: birthDetails.elevation,
  };

  const jplRequests: KundliCalculationResult["jplRequests"] = [];
  const planets: PlanetResult[] = [];

  // Standard planets + minor bodies, sequential per-provider fair-use policy.
  for (const target of [...planetTargets, ...chironTargets, ...minorBodyTargets]) {
    try {
      const raw = await provider.getPosition(target, utcDateTime, birthDetails.calculationMode, observer);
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
          ascendant.siderealLongitude,
          cuspsSidereal,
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

  // Rahu / Ketu — formula-derived, not from the ephemeris provider.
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
        ascendant.siderealLongitude,
        cuspsSidereal,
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
        ascendant.siderealLongitude,
        cuspsSidereal,
        ayanamsaMethod,
        utcDateTime,
        { notes: [`Node choice: ${NODE_CHOICE_LABEL}.`] }
      )
    );
  }

  const chart = buildChart(ascendant, planets);
  const cuspalChart = buildCuspalChart(ascendant, planets, cuspsSidereal);
  const bhavaChalitChart = buildBhavaChalitChart(ascendant, planets, cuspsSidereal);
  const navamsaChart = buildNavamsaChart(ascendant, ascNavamsa, planets);

  return {
    birthDetails,
    utcDateTime,
    julianDayUt,
    ayanamsa: {
      value: ascSidereal.ayanamsa,
      method: ascSidereal.ayanamsaMethod,
    },
    ascendant,
    planets,
    chart,
    cusps,
    cuspMethod: placidus.method,
    cuspFallbackHouses: placidus.fallbackCusps,
    cuspalChart,
    bhavaChalitChart,
    navamsaChart,
    jplRequests,
    warnings,
  };
}

export { findTarget };
