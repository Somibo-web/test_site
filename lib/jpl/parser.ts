import { parseObserverEcliptic } from "./horizons";
import type { HorizonsRawResult } from "@/types/jpl";

export interface NormalizedHorizonsPosition {
  targetName: string;
  obsEcLon: number;
  obsEcLat: number;
  utcTime: string;
}

export class HorizonsParseError extends Error {}

/** Extracts Target/Center body names from the header of a Horizons text response. */
function extractHeaderField(rawText: string, label: string): string {
  const line = rawText.split("\n").find((l) => l.startsWith(label));
  if (!line) return "";
  return line.split(":", 2)[1]?.trim() ?? "";
}

export function normalizeHorizonsObserverResult(
  result: HorizonsRawResult,
  requestedDesignation: string
): NormalizedHorizonsPosition {
  if (!result.ok) {
    throw new HorizonsParseError(result.error ?? "Horizons request failed");
  }
  const parsed = parseObserverEcliptic(result.rawText);
  if (!parsed) {
    throw new HorizonsParseError(
      `Could not parse an ephemeris block from the Horizons response for "${requestedDesignation}".`
    );
  }
  const targetName = extractHeaderField(result.rawText, "Target body name:") || requestedDesignation;
  return {
    targetName,
    obsEcLon: parsed.obsEcLon,
    obsEcLat: parsed.obsEcLat,
    utcTime: parsed.utcTime,
  };
}
