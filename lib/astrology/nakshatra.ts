export const NAKSHATRAS: string[] = [
  "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra",
  "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni",
  "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha",
  "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta",
  "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati",
];

export const NAKSHATRA_SPAN_DEG = 360 / 27; // 13°20'
export const PADA_SPAN_DEG = NAKSHATRA_SPAN_DEG / 4; // 3°20'

export interface NakshatraPosition {
  nakshatra: string;
  nakshatraIndex: number; // 0-26
  pada: number; // 1-4
  degreeInNakshatra: number;
}

export function nakshatraFromSiderealLongitude(siderealLongitude: number): NakshatraPosition {
  const lon = ((siderealLongitude % 360) + 360) % 360;
  let nakshatraIndex = Math.floor(lon / NAKSHATRA_SPAN_DEG);
  if (nakshatraIndex > 26) nakshatraIndex = 26;
  const degreeInNakshatra = lon - nakshatraIndex * NAKSHATRA_SPAN_DEG;
  let pada = Math.floor(degreeInNakshatra / PADA_SPAN_DEG) + 1;
  if (pada > 4) pada = 4;

  return {
    nakshatra: NAKSHATRAS[nakshatraIndex],
    nakshatraIndex,
    pada,
    degreeInNakshatra,
  };
}
