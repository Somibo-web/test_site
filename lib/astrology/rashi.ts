export interface RashiInfo {
  name: string;
  sanskrit: string;
}

export const RASHIS: RashiInfo[] = [
  { name: "Aries", sanskrit: "Mesha" },
  { name: "Taurus", sanskrit: "Vrishabha" },
  { name: "Gemini", sanskrit: "Mithuna" },
  { name: "Cancer", sanskrit: "Karka" },
  { name: "Leo", sanskrit: "Simha" },
  { name: "Virgo", sanskrit: "Kanya" },
  { name: "Libra", sanskrit: "Tula" },
  { name: "Scorpio", sanskrit: "Vrishchika" },
  { name: "Sagittarius", sanskrit: "Dhanu" },
  { name: "Capricorn", sanskrit: "Makara" },
  { name: "Aquarius", sanskrit: "Kumbha" },
  { name: "Pisces", sanskrit: "Meena" },
];

export interface RashiPosition {
  rashi: RashiInfo;
  rashiIndex: number; // 0-11
  degreeInSign: number; // 0-30, full precision
  degree: number;
  minute: number;
  second: number;
}

/**
 * sign_index = floor(sidereal_longitude / 30)
 * degree_in_sign = sidereal_longitude % 30
 * Raw longitude is kept at full precision; DMS is derived FROM it, not the
 * other way around (never round before deriving DMS).
 */
export function rashiFromSiderealLongitude(siderealLongitude: number): RashiPosition {
  const lon = ((siderealLongitude % 360) + 360) % 360;
  const rashiIndex = Math.floor(lon / 30);
  const degreeInSign = lon - rashiIndex * 30;

  const degree = Math.floor(degreeInSign);
  const minutesFull = (degreeInSign - degree) * 60;
  const minute = Math.floor(minutesFull);
  const second = Math.round((minutesFull - minute) * 60 * 100) / 100;

  return {
    rashi: RASHIS[rashiIndex],
    rashiIndex,
    degreeInSign,
    degree,
    minute,
    second,
  };
}

export function formatDms(degree: number, minute: number, second: number): string {
  return `${String(degree).padStart(2, "0")}°${String(minute).padStart(2, "0")}'${second
    .toFixed(2)
    .padStart(5, "0")}"`;
}
