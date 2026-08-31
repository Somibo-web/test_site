/**
 * Types describing NASA/JPL Horizons requests and (normalized) responses.
 *
 * IMPORTANT: OBSERVER and VECTORS are not the same kind of data.
 * - OBSERVER: apparent RA/DEC, azimuth/elevation, ecliptic-of-date lon/lat,
 *   distances, angular rates — as seen from a given observer location.
 * - VECTORS: Cartesian state vectors (position + velocity) in a chosen
 *   reference frame/plane, relative to a chosen center.
 * This app defaults to OBSERVER with QUANTITIES=31 (ObsEcLon/ObsEcLat) for
 * ecliptic-of-date longitude/latitude, because that is the most direct route
 * to a tropical ecliptic longitude for sidereal conversion. VECTORS is kept
 * as a documented, supported alternative (see lib/jpl/horizons.ts) for a
 * future geometric-longitude pipeline, but is not the default.
 */

export type HorizonsEphemType = "OBSERVER" | "VECTORS" | "ELEMENTS";

export interface HorizonsRequestParams {
  designation: string;
  isSmallBody: boolean;
  utcDateTime: string; // ISO, e.g. "1985-12-31T22:36:00Z"
  center: string; // e.g. "500@399" (Earth geocenter) or "coord@399" (topocentric)
  ephemType: HorizonsEphemType;
  refPlane?: "ECLIPTIC" | "FRAME" | "BODY EQUATOR";
  /** Required when center is "coord@399": "{lon E+},{lat N+},{elevation km}" */
  siteCoord?: string;
}

export interface HorizonsRawResult {
  requestUrl: string;
  rawText: string;
  fetchedAt: string;
  ok: boolean;
  error?: string;
}

export interface HorizonsParsedObserver {
  targetName: string;
  centerName: string;
  utcTime: string;
  obsEcLon: number; // degrees, tropical ecliptic-of-date, apparent
  obsEcLat: number; // degrees
}
