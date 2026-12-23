// Precession (IAU 1976), nutation (IAU 1980), mean obliquity (IAU 1980) and
// sidereal time (IAU 1982 GMST, 1994 equation of the equinoxes).
//
// Ported to TypeScript from ERFA (https://github.com/liberfa/erfa): pmat76.c,
// prec76.c, nut80.c, obl80.c, gmst82.c and eqeq94.c. ERFA's BSD-3 licence is
// reproduced in ./nutationTable.ts.
//
// All angles are in radians. Dates are single Julian Dates.

import { NUTATION_1980 } from "./nutationTable";

const J2000 = 2451545;
const DAYS_PER_CENTURY = 36525;
const TWO_PI = 2 * Math.PI;
const ARCSEC = Math.PI / 648000;
/** One second of time. */
const TIME_SECOND = TWO_PI / 86400;

const centuries = (jd: number) => (jd - J2000) / DAYS_PER_CENTURY;

/** Normalize to [0, 2π). */
const positiveAngle = (a: number) => ((a % TWO_PI) + TWO_PI) % TWO_PI;

/** Normalize to (−π, π). */
function signedAngle(a: number): number {
  const w = a % TWO_PI;
  return Math.abs(w) >= Math.PI ? w - Math.sign(a) * TWO_PI : w;
}

/**
 * A Delaunay argument: a polynomial in arcseconds plus whole revolutions per
 * century, which are kept apart to preserve precision.
 */
const fundamentalArgument = (
  t: number,
  c0: number,
  c1: number,
  c2: number,
  c3: number,
  revolutions: number,
) =>
  signedAngle((c0 + (c1 + (c2 + c3 * t) * t) * t) * ARCSEC + ((revolutions * t) % 1) * TWO_PI);

/** Mean longitude of the Moon's ascending node, from the mean equinox of date. */
const lunarNode = (t: number) =>
  fundamentalArgument(t, 450160.28, -482890.539, 7.455, 0.008, -5);

/**
 * Matrix taking an equatorial vector from the mean equator and equinox of J2000
 * to those of the date: `ofDate = matrix · j2000`.
 */
export function precessionMatrix(jdTt: number): number[][] {
  const t = centuries(jdTt);
  const rate = 2306.2181;
  const zeta = (rate + (0.30188 + 0.017998 * t) * t) * t * ARCSEC;
  const z = (rate + (1.09468 + 0.018203 * t) * t) * t * ARCSEC;
  const theta = (2004.3109 + (-0.42665 - 0.041833 * t) * t) * t * ARCSEC;

  const cosZeta = Math.cos(zeta);
  const sinZeta = Math.sin(zeta);
  const cosZ = Math.cos(z);
  const sinZ = Math.sin(z);
  const cosTheta = Math.cos(theta);
  const sinTheta = Math.sin(theta);

  // R3(−z) · R2(θ) · R3(−ζ), multiplied out.
  return [
    [
      cosZ * cosTheta * cosZeta - sinZ * sinZeta,
      -cosZ * cosTheta * sinZeta - sinZ * cosZeta,
      -cosZ * sinTheta,
    ],
    [
      sinZ * cosTheta * cosZeta + cosZ * sinZeta,
      -sinZ * cosTheta * sinZeta + cosZ * cosZeta,
      -sinZ * sinTheta,
    ],
    [sinTheta * cosZeta, -sinTheta * sinZeta, cosTheta],
  ];
}

/** Nutation in longitude and obliquity, referred to the ecliptic of date. */
export function nutation(jdTt: number): { dpsi: number; deps: number } {
  const t = centuries(jdTt);
  const l = fundamentalArgument(t, 485866.733, 715922.633, 31.31, 0.064, 1325);
  const lp = fundamentalArgument(t, 1287099.804, 1292581.224, -0.577, -0.012, 99);
  const f = fundamentalArgument(t, 335778.877, 295263.137, -13.257, 0.011, 1342);
  const d = fundamentalArgument(t, 1072261.307, 1105601.328, -6.891, 0.019, 1236);
  const om = lunarNode(t);

  let dpsi = 0;
  let deps = 0;
  // Smallest terms first, to limit rounding error.
  for (let i = NUTATION_1980.length - 1; i >= 0; i--) {
    const [nl, nlp, nf, nd, nom, sp, spt, ce, cet] = NUTATION_1980[i];
    const argument = nl * l + nlp * lp + nf * f + nd * d + nom * om;
    dpsi += (sp + spt * t) * Math.sin(argument);
    deps += (ce + cet * t) * Math.cos(argument);
  }

  const unit = ARCSEC / 1e4;
  return { dpsi: dpsi * unit, deps: deps * unit };
}

/** Angle between the ecliptic and the mean equator of date. */
export function meanObliquity(jdTt: number): number {
  const t = centuries(jdTt);
  return (84381.448 + (-46.815 + (-0.00059 + 0.001813 * t) * t) * t) * ARCSEC;
}

/** Greenwich mean sidereal time, from UT1. */
export function gmst82(jdUt: number): number {
  const t = centuries(jdUt);
  // The constant is shifted by 12 h because Julian Dates begin at noon.
  const seconds =
    24110.54841 - 43200 + (8640184.812866 + (0.093104 - 6.2e-6 * t) * t) * t + 86400 * (jdUt % 1);
  return positiveAngle(seconds * TIME_SECOND);
}

/** Equation of the equinoxes: apparent minus mean sidereal time. */
export function eqeq94(jdTt: number): number {
  const om = lunarNode(centuries(jdTt));
  return (
    nutation(jdTt).dpsi * Math.cos(meanObliquity(jdTt)) +
    (0.00264 * Math.sin(om) + 0.000063 * Math.sin(2 * om)) * ARCSEC
  );
}

/** Greenwich apparent sidereal time. */
export function gast(jdUt: number, jdTt: number): number {
  return positiveAngle(gmst82(jdUt) + eqeq94(jdTt));
}
