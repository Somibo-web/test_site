// Apparent positions on the true ecliptic and equinox of date, from JPL DE440s.
//
// The order of the corrections matters: light-time, gravitational deflection by
// the Sun, aberration, then precession and nutation. Deflection and aberration
// follow ERFA's ld.c and ab.c (https://github.com/liberfa/erfa, BSD-3, licence
// reproduced in ./nutationTable.ts).

import path from "node:path";
import { gast, meanObliquity, nutation, precessionMatrix } from "./frames";
import { openSpk, type Spk } from "./spk";
import { etSeconds, jdTtFromUt } from "./time";
import type { ObserverLocation } from "@/lib/ephemeris/provider";

export type BodyName =
  | "Sun"
  | "Moon"
  | "Mercury"
  | "Venus"
  | "Mars"
  | "Jupiter"
  | "Saturn"
  | "Uranus"
  | "Neptune"
  | "Pluto";

export interface ApparentPosition {
  /** Degrees, [0, 360). */
  longitude: number;
  /** Degrees. */
  latitude: number;
  distanceAu: number;
  speedDegPerDay: number;
}

/** NAIF IDs. Mars to Pluto are system barycentres: DE440s has no body centres. */
export const NAIF_TARGETS: Readonly<Record<BodyName, number>> = {
  Sun: 10,
  Moon: 301,
  Mercury: 199,
  Venus: 299,
  Mars: 4,
  Jupiter: 5,
  Saturn: 6,
  Uranus: 7,
  Neptune: 8,
  Pluto: 9,
};

const SUN = 10;
const EARTH = 399;

const AU_KM = 149597870.7;
const LIGHT_KM_PER_S = 299792.458;
/** Schwarzschild radius of the Sun, 2GM/c², in au. */
const SUN_SCHWARZSCHILD_AU = 1.97412574336e-8;
/** IAU 2015 nominal solar radius. */
const SUN_RADIUS_KM = 695700;
const DEG = Math.PI / 180;

// WGS84 and the Earth's rotation rate.
const EARTH_RADIUS_KM = 6378.137;
const EARTH_FLATTENING = 1 / 298.257223563;
const EARTH_ROTATION_RAD_PER_S = 7.292115e-5;

/** Half the interval the speed is measured over, days. */
const SPEED_STEP = 0.01;

type Vector = [number, number, number];
type Matrix = number[][];
interface State {
  position: Vector;
  velocity: Vector;
}

const add = (a: Vector, b: Vector): Vector => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const subtract = (a: Vector, b: Vector): Vector => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vector, k: number): Vector => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vector, b: Vector): Vector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const length = (a: Vector) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vector) => scale(a, 1 / length(a));

const apply = (m: Matrix, v: Vector): Vector => [
  m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
  m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
  m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
];

/** Coordinates of `v` in axes turned by `angle` about the x axis. */
const turnAboutX = ([x, y, z]: Vector, angle: number): Vector => [
  x,
  Math.cos(angle) * y + Math.sin(angle) * z,
  -Math.sin(angle) * y + Math.cos(angle) * z,
];

/** Coordinates of `v` in axes turned by `angle` about the z axis. */
const turnAboutZ = ([x, y, z]: Vector, angle: number): Vector => [
  Math.cos(angle) * x + Math.sin(angle) * y,
  -Math.sin(angle) * x + Math.cos(angle) * y,
  z,
];

let ephemeris: Spk | undefined;
const spk = () => (ephemeris ??= openSpk(path.join(process.cwd(), "data", "de440s.bsp")));

/** Opens the ephemeris now, so a missing or damaged file fails the whole request. */
export function loadEphemeris(): void {
  spk();
}

/**
 * Geocentric position and velocity of a place on the Earth, km and km/s, in the
 * J2000 equatorial frame. UT is used as UT1 and polar motion is ignored.
 */
function siteState(observer: ObserverLocation, jdUt: number, jdTt: number): State {
  const latitude = observer.latitude * DEG;
  const height = (observer.elevation ?? 0) / 1000;
  const e2 = EARTH_FLATTENING * (2 - EARTH_FLATTENING);
  const normal = EARTH_RADIUS_KM / Math.sqrt(1 - e2 * Math.sin(latitude) ** 2);
  const fromAxis = (normal + height) * Math.cos(latitude);
  const angle = gast(jdUt, jdTt) + observer.longitude * DEG;

  // True equator and equinox of date.
  const position: Vector = [
    fromAxis * Math.cos(angle),
    fromAxis * Math.sin(angle),
    (normal * (1 - e2) + height) * Math.sin(latitude),
  ];
  const velocity: Vector = [
    -EARTH_ROTATION_RAD_PER_S * position[1],
    EARTH_ROTATION_RAD_PER_S * position[0],
    0,
  ];

  // Undo nutation, then precession.
  const { dpsi, deps } = nutation(jdTt);
  const obliquity = meanObliquity(jdTt);
  const precession = precessionMatrix(jdTt);
  const transpose = precession.map((_, i) => precession.map((row) => row[i]));
  const toJ2000 = (v: Vector) => {
    const trueEcliptic = turnAboutX(v, obliquity + deps);
    const meanEcliptic = turnAboutZ(trueEcliptic, dpsi);
    return apply(transpose, turnAboutX(meanEcliptic, -obliquity));
  };
  return { position: toJ2000(position), velocity: toJ2000(velocity) };
}

/** Bends the direction `p` of a body for the Sun's gravity. */
function deflect(p: Vector, sunToBody: Vector, sunToObserver: Vector): Vector {
  const q = unit(sunToBody);
  const e = unit(sunToObserver);
  const distanceAu = length(sunToObserver) / AU_KM;
  // The limit keeps a body behind the Sun's centre from diverging.
  const limit = 1e-6 / Math.max(distanceAu * distanceAu, 1);
  const w = SUN_SCHWARZSCHILD_AU / distanceAu / Math.max(dot(q, add(q, e)), limit);
  return add(p, scale(cross(p, cross(e, q)), w));
}

/**
 * Whether the body is behind the Sun's disk. Its light cannot reach the observer
 * through the Sun, so no deflection is applied there, as JPL Horizons does.
 */
function isBehindSun(toBody: Vector, toSun: Vector): boolean {
  const sunDistance = length(toSun);
  const cosine = dot(toBody, toSun) / (length(toBody) * sunDistance);
  return (
    length(toBody) > sunDistance && cosine > Math.cos(Math.asin(SUN_RADIUS_KM / sunDistance))
  );
}

/** Relativistic aberration of the direction `p` for an observer moving at `velocity` km/s. */
function aberrate(p: Vector, velocity: Vector): Vector {
  const v = scale(velocity, 1 / LIGHT_KM_PER_S);
  const inverseGamma = Math.sqrt(1 - dot(v, v));
  const along = 1 + dot(p, v) / (1 + inverseGamma);
  return unit(add(scale(p, inverseGamma), scale(v, along)));
}

/**
 * Ecliptic longitude, latitude (degrees) and distance at one instant.
 * `deflected` defaults to whether the body is clear of the Sun's disk; the
 * speed samples pass the middle instant's value, so that the step in position at
 * the limb does not show up as motion.
 */
function place(
  body: BodyName,
  jdUt: number,
  jdTt: number,
  observer: ObserverLocation | undefined,
  deflected?: boolean,
): { longitude: number; latitude: number; distanceAu: number; deflected: boolean } {
  const et = etSeconds(jdTt);
  const target = NAIF_TARGETS[body];
  let { position, velocity } = spk().state(EARTH, et);
  if (observer) {
    const site = siteState(observer, jdUt, jdTt);
    position = add(position, site.position);
    velocity = add(velocity, site.velocity);
  }

  // Light-time: where the body was when the light now arriving left it.
  let lightTime = 0;
  let previous: number;
  let bodyPosition: Vector;
  do {
    previous = lightTime;
    bodyPosition = spk().state(target, et - lightTime).position;
    lightTime = length(subtract(bodyPosition, position)) / LIGHT_KM_PER_S;
  } while (Math.abs(lightTime - previous) > 1e-8 * 86400);

  const toBody = subtract(bodyPosition, position);
  let direction = unit(toBody);
  const sun = spk().state(SUN, et).position;
  deflected ??= body !== "Sun" && !isBehindSun(toBody, subtract(sun, position));
  if (deflected) {
    const sunAtEmission = spk().state(SUN, et - lightTime).position;
    direction = deflect(
      direction,
      subtract(bodyPosition, sunAtEmission),
      subtract(position, sun),
    );
  }
  direction = aberrate(direction, velocity);

  const ofDate = apply(precessionMatrix(jdTt), direction);
  const [x, y, z] = turnAboutX(ofDate, meanObliquity(jdTt));
  const longitude = (Math.atan2(y, x) + nutation(jdTt).dpsi) / DEG;
  return {
    longitude: ((longitude % 360) + 360) % 360,
    latitude: Math.asin(z) / DEG,
    distanceAu: length(toBody) / AU_KM,
    deflected,
  };
}

/**
 * Longitude of the Moon's osculating ascending node (the "true node"), degrees,
 * from the true equinox of date: where the plane holding the Moon's geocentric
 * position and velocity at this instant crosses the ecliptic of date.
 */
export function moonNodeLongitude(jdUt: number): number {
  const jdTt = jdTtFromUt(jdUt);
  const et = etSeconds(jdTt);
  const moon = spk().state(NAIF_TARGETS.Moon, et);
  const earth = spk().state(EARTH, et);
  const precession = precessionMatrix(jdTt);
  const obliquity = meanObliquity(jdTt);
  const ofDate = (v: Vector) => turnAboutX(apply(precession, v), obliquity);
  const [x, y] = cross(
    ofDate(subtract(moon.position, earth.position)),
    ofDate(subtract(moon.velocity, earth.velocity)),
  );
  // The node lies along z × (orbit normal) = (−y, x).
  const longitude = (Math.atan2(x, -y) + nutation(jdTt).dpsi) / DEG;
  return ((longitude % 360) + 360) % 360;
}

/** `apparentEcliptic` without the speed, for searches that sample many instants. */
export function apparentPlace(
  body: BodyName,
  jdUt: number,
  observer?: ObserverLocation,
  jdTt: number = jdTtFromUt(jdUt),
): Omit<ApparentPosition, "speedDegPerDay"> {
  const { longitude, latitude, distanceAu } = place(body, jdUt, jdTt, observer);
  return { longitude, latitude, distanceAu };
}

/**
 * Apparent position of a body, geocentric unless an observer is given.
 * `jdTt` overrides the date's own ΔT.
 */
export function apparentEcliptic(
  body: BodyName,
  jdUt: number,
  observer?: ObserverLocation,
  jdTt: number = jdTtFromUt(jdUt),
): ApparentPosition {
  const { deflected, ...position } = place(body, jdUt, jdTt, observer);
  const at = (offset: number) =>
    place(body, jdUt + offset, jdTt + offset, observer, deflected).longitude;
  const change = at(SPEED_STEP) - at(-SPEED_STEP);
  return {
    ...position,
    speedDegPerDay: (((change + 540) % 360) - 180) / (2 * SPEED_STEP),
  };
}
