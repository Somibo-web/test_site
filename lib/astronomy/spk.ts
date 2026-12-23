// Reader for NASA JPL SPK ephemeris files (DE440s): a DAF container holding
// type 2 segments, which are Chebyshev series for position.
// Format: NAIF "DAF Required Reading" and "SPK Required Reading".
import { readFileSync } from "node:fs";

type Vector = [number, number, number];

export interface Spk {
  /**
   * State of a body relative to the solar system barycentre, ICRF.
   * `etSeconds` is TDB seconds past J2000; position in km, velocity in km/s.
   */
  state(target: number, etSeconds: number): { position: Vector; velocity: Vector };
}

interface Segment {
  start: number;
  end: number;
  center: number;
  /** Byte offset of the first record. */
  offset: number;
  init: number;
  intervalLength: number;
  recordSize: number;
  recordCount: number;
}

const RECORD_BYTES = 1024;
const SUMMARY_BYTES = 40; // 2 doubles and 6 int32
const BARYCENTRE = 0;
const SECONDS_PER_YEAR = 365.25 * 86400;

export function openSpk(path: string): Spk {
  let file: Buffer;
  let segments: Map<number, Segment[]>;
  try {
    file = readFileSync(path);
    segments = readSegments(file);
  } catch (error) {
    throw new Error(
      `Cannot open the JPL ephemeris ${path}: ${(error as Error).message}. ` +
        "Run: node scripts/fetch-de440s.mjs",
      { cause: error },
    );
  }

  function findSegment(target: number, et: number): Segment {
    const candidates = segments.get(target);
    if (!candidates) throw new Error(`Target ${target} is not in ${path}`);
    // Later segments take precedence.
    for (let i = candidates.length - 1; i >= 0; i--) {
      const segment = candidates[i];
      if (et >= segment.start && et <= segment.end) return segment;
    }
    const year = (seconds: number) => Math.round(2000 + seconds / SECONDS_PER_YEAR);
    throw new Error(
      `Date not supported: the ephemeris covers ${year(candidates[0].start)} to ` +
        `${year(candidates[0].end)}`,
    );
  }

  return {
    state(target, etSeconds) {
      const position: Vector = [0, 0, 0];
      const velocity: Vector = [0, 0, 0];
      // Each segment is relative to a centre; add up the chain to the barycentre.
      let body = target;
      do {
        const segment = findSegment(body, etSeconds);
        addSegmentState(file, segment, etSeconds, position, velocity);
        body = segment.center;
      } while (body !== BARYCENTRE);
      return { position, velocity };
    },
  };
}

/** Segments by target, after checking that the file is complete and readable. */
function readSegments(file: Buffer): Map<number, Segment[]> {
  if (file.length < RECORD_BYTES || file.toString("latin1", 0, 8) !== "DAF/SPK ") {
    throw new Error("not an SPK file");
  }
  if (
    file.toString("latin1", 88, 96) !== "LTL-IEEE" ||
    file.readInt32LE(8) !== 2 ||
    file.readInt32LE(12) !== 6
  ) {
    throw new Error("unsupported SPK layout");
  }

  const segments = new Map<number, Segment[]>();
  let record = file.readInt32LE(76);
  while (record !== 0) {
    const base = (record - 1) * RECORD_BYTES;
    if (base + RECORD_BYTES > file.length) throw new Error("the file is incomplete");
    const count = file.readDoubleLE(base + 16);
    for (let i = 0; i < count; i++) {
      const at = base + 24 + i * SUMMARY_BYTES;
      const target = file.readInt32LE(at + 16);
      const frame = file.readInt32LE(at + 24);
      const type = file.readInt32LE(at + 28);
      if (frame !== 1 || type !== 2) {
        throw new Error(`unsupported segment (frame ${frame}, type ${type})`);
      }
      // Addresses count 8-byte words from 1; the last one is inclusive.
      const firstAddress = file.readInt32LE(at + 32);
      const lastAddress = file.readInt32LE(at + 36);
      const endByte = lastAddress * 8;
      if (endByte > file.length) throw new Error("the file is incomplete");

      const list = segments.get(target) ?? [];
      list.push({
        start: file.readDoubleLE(at),
        end: file.readDoubleLE(at + 8),
        center: file.readInt32LE(at + 20),
        offset: (firstAddress - 1) * 8,
        init: file.readDoubleLE(endByte - 32),
        intervalLength: file.readDoubleLE(endByte - 24),
        recordSize: file.readDoubleLE(endByte - 16),
        recordCount: file.readDoubleLE(endByte - 8),
      });
      segments.set(target, list);
    }
    record = file.readDoubleLE(base);
  }
  return segments;
}

/** Evaluates one segment at `et` and adds the result to position and velocity. */
function addSegmentState(
  file: Buffer,
  segment: Segment,
  et: number,
  position: Vector,
  velocity: Vector,
): void {
  const { offset, init, intervalLength, recordSize, recordCount } = segment;
  // The segment's final instant belongs to the last record.
  const index = Math.min(Math.floor((et - init) / intervalLength), recordCount - 1);
  // A record is MID, RADIUS, then the X, Y and Z coefficients.
  const record = offset + index * recordSize * 8;
  const mid = file.readDoubleLE(record);
  const radius = file.readDoubleLE(record + 8);
  const terms = (recordSize - 2) / 3;
  const s = (et - mid) / radius;

  for (let axis = 0; axis < 3; axis++) {
    const coefficients = record + (2 + axis * terms) * 8;
    // Chebyshev polynomials T(k) and their derivatives, built up from k = 0, 1.
    let previous = 1, current = s;
    let previousSlope = 0, currentSlope = 1;
    let value = file.readDoubleLE(coefficients);
    let slope = 0;
    for (let k = 1; k < terms; k++) {
      const c = file.readDoubleLE(coefficients + k * 8);
      value += c * current;
      slope += c * currentSlope;
      const next = 2 * s * current - previous;
      const nextSlope = 2 * current + 2 * s * currentSlope - previousSlope;
      previous = current;
      current = next;
      previousSlope = currentSlope;
      currentSlope = nextSlope;
    }
    position[axis] += value;
    velocity[axis] += slope / radius;
  }
}
