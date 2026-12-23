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
import { calculateTropicalAscendant, geocentricLatitudeDeg } from "@/lib/astrology/ascendant";
import { buildChart, houseOfLongitude } from "@/lib/astrology/houses";
import { lunarNode, type NodeType } from "@/lib/astrology/nodes";
import { kpLordsFromSiderealLongitude } from "@/lib/astrology/kp";
import { calculatePlacidusCusps } from "@/lib/astrology/cusps";
import { cuspalHouseOfLongitude, bhavaChalitHouseOfLongitude, buildCuspalChart, buildBhavaChalitChart } from "@/lib/astrology/bhava";
import { navamsaFromSiderealLongitude, buildNavamsaChart } from "@/lib/astrology/navamsa";
import { calculateAshtakavarga } from "@/lib/astrology/ashtakavarga";
import { calculateVimshottariDasha } from "@/lib/astrology/dasha";
import { calculatePanchang } from "@/lib/astrology/panchangTimes";

export interface RunKundliPipelineOptions {
  provider: EphemerisProvider;
  birthDetails: BirthDetails;
  selectedTargetNames?: string[]; // if omitted, uses all standard planets + minor bodies
  includeMinorBodies?: boolean;
  ayanamsaMethod?: AyanamsaMethod; // defaults to "krishnamurti" — see lib/astrology/sidereal.ts
  /** Defaults to "true". "mean" is for comparison with the old Swiss baseline. */
  nodeType?: NodeType;
  /**
   * How the Ascendant and cusps are worked out. "bizpandit" (the default) uses
   * geocentric latitude, apparent sidereal time and true obliquity.
   * "swissBaseline" uses geodetic latitude and leaves nutation out, for
   * comparison with the old Swiss baseline. Rise/set and topocentric positions
   * always use the geodetic latitude.
   */
  houses?: "bizpandit" | "swissBaseline";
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
  const ayanamsaMethod: AyanamsaMethod = opts.ayanamsaMethod ?? "krishnamurti";
  const warnings: string[] = [];

  const utcDateTime = localToUtcIso(birthDetails.birthDate, birthDetails.birthTime, birthDetails.timezone);
  const julianDayUt = julianDayFromUtcIso(utcDateTime);

  // --- Ascendant (never from JPL — a formula computation from birth data) ---
  const bizpanditHouses = opts.houses !== "swissBaseline";
  const houseLatitude = bizpanditHouses ? geocentricLatitudeDeg(birthDetails.latitude) : birthDetails.latitude;
  const siderealFrame = bizpanditHouses ? "apparent" : "mean";
  const ascCalc = calculateTropicalAscendant(utcDateTime, houseLatitude, birthDetails.longitude, siderealFrame);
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
    source: `Formula (${bizpanditHouses ? "apparent sidereal time + true obliquity" : "mean sidereal time + mean obliquity"} + spherical ascendant formula, ${bizpanditHouses ? "geocentric" : "geodetic"} latitude), see lib/astrology/ascendant.ts`,
    navamsaRashi: ascNavamsa.rashi.name,
    navamsaRashiSanskrit: ascNavamsa.rashi.sanskrit,
    navamsaDegreeInPart: ascNavamsa.degreeInNavamsaPart,
  };

  // --- Placidus house cusps (for the Cuspal/KP chart and Bhava Chalit chart —
  // this app's default remains Whole Sign, see lib/astrology/houses.ts; these
  // are additional views, not a replacement). ---
  const placidus = calculatePlacidusCusps(julianDayUt, houseLatitude, birthDetails.longitude, siderealFrame);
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
    const node = lunarNode(julianDayUt, opts.nodeType);
    const rahuTropical = node.longitude;
    const rahuSpeed = node.speedDegPerDay;
    planets.push(
      planetResultFromRaw(
        "Rahu",
        undefined,
        "node",
        `Formula (${node.label})`,
        rahuTropical,
        null,
        null,
        rahuSpeed,
        julianDayUt,
        ascendant.siderealLongitude,
        cuspsSidereal,
        ayanamsaMethod,
        utcDateTime,
        { notes: [`Node choice: ${node.label}.`] }
      )
    );
    const ketuTropical = (rahuTropical + 180) % 360;
    planets.push(
      planetResultFromRaw(
        "Ketu",
        undefined,
        "node",
        `Formula (derived: Rahu + 180°, ${node.label})`,
        ketuTropical,
        null,
        null,
        rahuSpeed,
        julianDayUt,
        ascendant.siderealLongitude,
        cuspsSidereal,
        ayanamsaMethod,
        utcDateTime,
        { notes: [`Node choice: ${node.label}.`] }
      )
    );
  }

  // --- Ashtakavarga, Vimshottari Dasha, Panchang ---
  // All three are DERIVED: nothing here queries an ephemeris provider a
  // second time. Ashtakavarga and Dasha read the sidereal longitudes
  // already computed above; Panchang recomputes the Sun and Moon from
  // JPL DE440 because it needs them at dozens of trial instants to
  // find anga boundaries (see lib/astrology/panchangTimes.ts) — and is
  // then cross-checked against this chart's own Sun/Moon below.
  const siderealByName: Record<string, number> = {};
  for (const p of planets) siderealByName[p.name] = p.siderealLongitude;

  const av = calculateAshtakavarga(siderealByName, ascendant.siderealLongitude);
  if (!av.result) {
    warnings.push(
      `Ashtakavarga not computed: it needs all seven of Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn — missing ${av.missing.join(", ")}.`
    );
  }

  let dasha: KundliCalculationResult["dasha"] = null;
  const moon = planets.find((p) => p.name === "Moon");
  if (moon) {
    dasha = calculateVimshottariDasha(moon.siderealLongitude, utcDateTime);
  } else {
    warnings.push("Vimshottari Dasha not computed: it is derived from the Moon's sidereal longitude, and the Moon was not part of this calculation.");
  }

  let panchang: KundliCalculationResult["panchang"] = null;
  try {
    panchang = calculatePanchang({
      utcDateTime,
      timezone: birthDetails.timezone,
      latitude: birthDetails.latitude,
      longitude: birthDetails.longitude,
      elevation: birthDetails.elevation,
      ayanamsaMethod,
    });
    warnings.push(...panchang.warnings);

    // Honesty check on the Panchang's independent Sun/Moon: if the
    // chart's provider disagrees with DE440 by more than
    // 0.01 deg, say so rather than presenting two silently different
    // sets of numbers on the same page.
    const sun = planets.find((p) => p.name === "Sun");
    const compare = (label: string, chartValue: number | undefined, panchangValue: number) => {
      if (chartValue == null) return;
      const diff = Math.abs(((chartValue - panchangValue + 540) % 360) - 180);
      if (diff > 0.01) {
        warnings.push(
          `Panchang uses its own JPL DE440 ${label} (${panchangValue.toFixed(4)}°), which differs from this chart's ${label} (${chartValue.toFixed(4)}°) by ${diff.toFixed(4)}° — see lib/astrology/panchangTimes.ts for why the two are computed separately.`
        );
      }
    };
    compare("Sun", sun?.siderealLongitude, panchang.sourceLongitudes.sunSidereal);
    compare("Moon", moon?.siderealLongitude, panchang.sourceLongitudes.moonSidereal);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    warnings.push(`Panchang not computed: ${message}`);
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
    cuspMethod: `${placidus.method}, latitude = ${bizpanditHouses ? "geocentric" : "geodetic"}`,
    cuspFallbackHouses: placidus.fallbackCusps,
    cuspalChart,
    bhavaChalitChart,
    navamsaChart,
    ashtakavarga: av.result,
    dasha,
    panchang,
    jplRequests,
    warnings,
  };
}

export { findTarget };
