import type { PlanetTarget } from "@/types/astrology";

/**
 * Configuration of requestable objects. Only identifiers are hardcoded here —
 * never positions. Additional objects can be added by appending to these
 * arrays; nothing else in the codebase needs to change.
 */

export const STANDARD_PLANETS: PlanetTarget[] = [
  { name: "Sun", designation: "10", type: "planet" },
  { name: "Moon", designation: "301", type: "planet" },
  { name: "Mercury", designation: "199", type: "planet" },
  { name: "Venus", designation: "299", type: "planet" },
  { name: "Mars", designation: "499", type: "planet" },
  { name: "Jupiter", designation: "599", type: "planet" },
  { name: "Saturn", designation: "699", type: "planet" },
  { name: "Uranus", designation: "799", type: "planet" },
  { name: "Neptune", designation: "899", type: "planet" },
  { name: "Pluto", designation: "999", type: "planet" },
];

export const NODES: PlanetTarget[] = [
  // Rahu/Ketu are not JPL targets — they are derived from the Moon's mean
  // orbital node, computed in lib/astrology (swiss-ephemeris-style formula
  // or via VECTORS on the Moon). Kept here only for chart/table iteration.
  { name: "Rahu", designation: "MEAN_NODE", type: "node" },
  { name: "Ketu", designation: "MEAN_NODE+180", type: "node" },
];

/**
 * The three test small bodies from the technical spec. Their designations
 * are the ONLY thing hardcoded — positions are always fetched dynamically.
 *
 * NOTE (surfaced deliberately, not hidden): this project has an unresolved,
 * documented conflict about what "X/Y/Z" are actually supposed to represent
 * — see README.md "Known open question: X/Y/Z identity". These three JPL
 * small-body designations are what the technical spec for this app
 * explicitly names, so they are what this app requests. That does not by
 * itself confirm they are the correct bodies for matching a specific
 * reference chart.
 */
export const MINOR_BODIES: PlanetTarget[] = [
  { name: "2007 RH283", label: "Kuber", designation: "2007 RH283", type: "small-body" },
  { name: "1999 JV127", label: "Vishwakerma", designation: "1999 JV127", type: "small-body" },
  { name: "2008 FC76", label: "Manmatha", designation: "2008 FC76", type: "small-body" },
];

/**
 * Chiron (2060 Chiron, provisional designation 1977 UB) — a real, permanently
 * numbered JPL small body. Listed separately from MINOR_BODIES because it is NOT
 * one of the three spec-mandated X/Y/Z test objects and carries none of their
 * unresolved identity question (see README §8): Chiron is a named body with an
 * unambiguous identity, and is a standard object in astrological charts.
 *
 * The designation is Chiron's SPK-ID (20002060), NOT the bare number "2060",
 * and this is deliberate — verified live against Horizons:
 *   - `DES=2060;`      -> "No matches found." (`DES=` expects a *designation*
 *                          such as 1977 UB; 2060 is a record number, not one)
 *   - `DES=20002060;`  -> resolves to exactly one record, "2060 Chiron
 *                          (1977 UB)", and returns a valid ephemeris block.
 * The SPK-ID form also disambiguates Chiron's dual identity — it is catalogued
 * both as asteroid 2060 and as comet 95P (see the lookup `alias` list) — by
 * pinning the asteroid record explicitly rather than letting Horizons choose.
 * It resolves to a single match through `verifySmallBodyDesignation()`, so the
 * existing `DES=${designation};` builder in horizons.ts needs no special case.
 */
export const CHIRON: PlanetTarget = {
  name: "Chiron",
  designation: "20002060",
  type: "small-body",
};

export const ALL_DEFAULT_TARGETS: PlanetTarget[] = [
  ...STANDARD_PLANETS,
  ...NODES,
  CHIRON,
  ...MINOR_BODIES,
];

export function findTarget(name: string): PlanetTarget | undefined {
  return ALL_DEFAULT_TARGETS.find(
    (t) => t.name.toLowerCase() === name.toLowerCase() || t.label === name
  );
}

/** Allows a user to add an arbitrary small-body designation at runtime. */
export function customSmallBodyTarget(designation: string): PlanetTarget {
  return { name: designation, designation, type: "small-body" };
}
