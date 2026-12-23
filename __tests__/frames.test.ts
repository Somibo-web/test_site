import { describe, expect, it } from "vitest";
import {
  eqeq94,
  gast,
  gmst82,
  meanObliquity,
  nutation,
  precessionMatrix,
} from "@/lib/astronomy/frames";

// Check values are from ERFA's t_erfa_c.c (https://github.com/liberfa/erfa, BSD-3),
// with each of its two-part Julian Dates added into one.

const ARCSEC = Math.PI / 648000;
const MJD_ZERO = 2400000.5;

const expectNear = (actual: number, expected: number, tolerance: number) =>
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance);

describe("nutation (IAU 1980)", () => {
  it("matches ERFA's eraNut80 check values", () => {
    const { dpsi, deps } = nutation(MJD_ZERO + 53736.0);
    expectNear(dpsi, -0.9643658353226563966e-5, 1e-13);
    expectNear(deps, 0.4060051006879713322e-4, 1e-13);
  });

  it("gives dpsi of -13.93″ at J2000", () => {
    expectNear(nutation(2451545.0).dpsi / ARCSEC, -13.93, 0.02);
  });
});

describe("precessionMatrix (IAU 1976)", () => {
  it("matches ERFA's eraPmat76 check values", () => {
    const m = precessionMatrix(MJD_ZERO + 50123.9999);
    expectNear(m[0][0], 0.9999995504328350733, 1e-12);
    expectNear(m[0][1], 0.8696632209480960785e-3, 1e-14);
    expectNear(m[0][2], 0.3779153474959888345e-3, 1e-14);
    expectNear(m[1][0], -0.8696632209485112192e-3, 1e-14);
    expectNear(m[1][1], 0.9999996218428560614, 1e-12);
    expectNear(m[1][2], -0.1643284776111886407e-6, 1e-14);
    expectNear(m[2][0], -0.3779153474950335077e-3, 1e-14);
    expectNear(m[2][1], -0.1643306746147366896e-6, 1e-14);
    expectNear(m[2][2], 0.9999999285899790119, 1e-12);
  });

  it("is the identity at J2000", () => {
    precessionMatrix(2451545.0).forEach((row, i) =>
      row.forEach((value, j) => expectNear(value, i === j ? 1 : 0, 1e-15)),
    );
  });
});

describe("meanObliquity (IAU 1980)", () => {
  it("matches ERFA's eraObl80 check value", () => {
    expectNear(meanObliquity(MJD_ZERO + 54388.0), 0.4090751347643816218, 1e-14);
  });
});

describe("sidereal time", () => {
  it("matches ERFA's eraGmst82 check value", () => {
    expectNear(gmst82(MJD_ZERO + 53736.0), 1.754174981860675096, 1e-12);
  });

  it("matches ERFA's eraEqeq94 check value", () => {
    expectNear(eqeq94(MJD_ZERO + 41234.0), 0.5357758254609256894e-4, 1e-17);
  });

  // eraGst94 is eraGmst82 + eraEqeq94 with one date used as both UT1 and TT.
  it("gast matches ERFA's eraGst94 check value", () => {
    const jd = MJD_ZERO + 53736.0;
    expectNear(gast(jd, jd), 1.754166136020645203, 1e-12);
  });

  it("gast takes sidereal time from UT and the equinox correction from TT", () => {
    const jdUt = MJD_ZERO + 53736.0;
    const jdTt = jdUt + 65 / 86400;
    expectNear(gast(jdUt, jdTt), gmst82(jdUt) + eqeq94(jdTt), 1e-12);
  });
});
