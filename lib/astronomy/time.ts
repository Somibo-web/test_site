// UT to TT. ΔT = TT − UT, in seconds.
//
// Sources:
//   Leap seconds: NAIF leap-second kernel naif0012.tls (DELTET/DELTA_AT).
//   Polynomials: F. Espenak and J. Meeus, "Polynomial Expressions for Delta T",
//   https://eclipse.gsfc.nasa.gov/SEhelp/deltatpoly2004.html
//
// Input times are civil (UTC) from 1972, so the leap-second table gives TT
// minus the input directly.

/** TT − TAI, seconds. */
const TT_MINUS_TAI = 32.184;

/** TAI − UTC in seconds from 0h on the 1st of the given month. */
const LEAP_SECONDS: ReadonlyArray<readonly [year: number, month: number, taiMinusUtc: number]> = [
  [1972, 1, 10], [1972, 7, 11], [1973, 1, 12], [1974, 1, 13], [1975, 1, 14],
  [1976, 1, 15], [1977, 1, 16], [1978, 1, 17], [1979, 1, 18], [1980, 1, 19],
  [1981, 7, 20], [1982, 7, 21], [1983, 7, 22], [1985, 7, 23], [1988, 1, 24],
  [1990, 1, 25], [1991, 1, 26], [1992, 7, 27], [1993, 7, 28], [1994, 7, 29],
  [1996, 1, 30], [1997, 7, 31], [1999, 1, 32], [2006, 1, 33], [2009, 1, 34],
  [2012, 7, 35], [2015, 7, 36], [2017, 1, 37],
];

const julianDay = (year: number, month: number) =>
  Date.UTC(year, month - 1, 1) / 86_400_000 + 2440587.5;

const LEAP_TABLE = LEAP_SECONDS.map(([year, month, seconds]) => ({
  from: julianDay(year, month),
  seconds,
}));

const TABLE_START = LEAP_TABLE[0].from;
const LAST_LEAP_SECOND = LEAP_TABLE[LEAP_TABLE.length - 1].from;

/** After the last leap second, ΔT is held at this value until 2030. */
const HELD_DELTA_T = 69.2;
const HELD_UNTIL = julianDay(2030, 1);

/** c0 + c1·t + c2·t² + … */
const polynomial = (t: number, ...coefficients: number[]) =>
  coefficients.reduceRight((sum, c) => sum * t + c, 0);

/** Long-term parabola, `year` as a decimal year. */
const parabola = (year: number) => -20 + 32 * ((year - 1820) / 100) ** 2;

/**
 * Espenak–Meeus ΔT for a decimal year. NASA's expressions for years before
 * 1800 are left out: DE440s starts in 1849.
 */
function polynomialDeltaT(y: number): number {
  if (y < 1800 || y >= 2150) return parabola(y);
  if (y < 1860)
    return polynomial(y - 1800, 13.72, -0.332447, 0.0068612, 0.0041116,
      -0.00037436, 0.0000121272, -0.0000001699, 0.000000000875);
  if (y < 1900)
    return polynomial(y - 1860, 7.62, 0.5737, -0.251754, 0.01680668,
      -0.0004473624, 1 / 233174);
  if (y < 1920)
    return polynomial(y - 1900, -2.79, 1.494119, -0.0598939, 0.0061966, -0.000197);
  if (y < 1941) return polynomial(y - 1920, 21.2, 0.84493, -0.0761, 0.0020936);
  if (y < 1961) return polynomial(y - 1950, 29.07, 0.407, -1 / 233, 1 / 2547);
  if (y < 1986) return polynomial(y - 1975, 45.45, 1.067, -1 / 260, -1 / 718);
  if (y < 2005)
    return polynomial(y - 2000, 63.86, 0.3345, -0.060374, 0.0017275,
      0.000651814, 0.00002373599);
  if (y < 2050) return polynomial(y - 2000, 62.92, 0.32217, 0.005589);
  return parabola(y) - 0.5628 * (2150 - y);
}

export function deltaTSeconds(jdUt: number): number {
  if (jdUt >= TABLE_START && jdUt < HELD_UNTIL) {
    if (jdUt >= LAST_LEAP_SECOND) return HELD_DELTA_T;
    const entry = LEAP_TABLE.findLast(({ from }) => jdUt >= from)!;
    return TT_MINUS_TAI + entry.seconds;
  }
  return polynomialDeltaT(2000 + (jdUt - 2451544.5) / 365.2425);
}

export function jdTtFromUt(jdUt: number): number {
  return jdUt + deltaTSeconds(jdUt) / 86400;
}

/** Seconds past J2000 for the ephemeris. TDB − TT (under 2 ms) is ignored. */
export function etSeconds(jdTt: number): number {
  return (jdTt - 2451545) * 86400;
}
