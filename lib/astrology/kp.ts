/**
 * KP (Krishnamurti Paddhati) Star Lord / Sub Lord / Sub-Sub Lord.
 *
 * Purely geometric: derived from a sidereal longitude alone, using the
 * Vimshottari Dasha's 120-year proportions applied recursively within each
 * Nakshatra (13°20') and then within each Sub Lord's own span. This is the
 * standard, published KP subdivision methodology — not specific to this
 * project — so it applies identically to any object (planet, Ascendant,
 * house cusp, or a minor body like X/Y/Z), independent of what that object
 * physically is.
 *
 * At every level the 9-lord cycle restarts from the ruling lord one level
 * up (the Sub sequence starts from the Star Lord; the Sub-Sub sequence
 * starts from the Sub Lord) rather than from a fixed Ketu-first order every
 * time — that's the detail that makes this different from a plain modulo
 * split.
 */

export const VIMSHOTTARI_LORDS = [
  "Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury",
] as const;

export type VimshottariLord = (typeof VIMSHOTTARI_LORDS)[number];

export const VIMSHOTTARI_YEARS: Record<VimshottariLord, number> = {
  Ketu: 7, Venus: 20, Sun: 6, Moon: 10, Mars: 7, Rahu: 18, Jupiter: 16, Saturn: 19, Mercury: 17,
};

const TOTAL_YEARS = 120;
const NAKSHATRA_SPAN_DEG = 360 / 27;

export interface KpResult {
  starLord: VimshottariLord;
  subLord: VimshottariLord;
  subSubLord: VimshottariLord;
  positionInNakshatraDeg: number;
  subLordSpanDeg: number;
}

function rotateFrom(start: VimshottariLord): VimshottariLord[] {
  const i = VIMSHOTTARI_LORDS.indexOf(start);
  return [...VIMSHOTTARI_LORDS.slice(i), ...VIMSHOTTARI_LORDS.slice(0, i)];
}

/** Walks a lord sequence, accumulating proportional spans of `totalSpanDeg`, until `posDeg` falls inside one. */
function walkProportional(
  sequence: VimshottariLord[],
  posDeg: number,
  totalSpanDeg: number
): { lord: VimshottariLord; start: number; span: number } {
  let cumulative = 0;
  for (let idx = 0; idx < sequence.length; idx++) {
    const lord = sequence[idx];
    const span = (VIMSHOTTARI_YEARS[lord] / TOTAL_YEARS) * totalSpanDeg;
    const isLast = idx === sequence.length - 1;
    if (posDeg < cumulative + span || isLast) {
      return { lord, start: cumulative, span };
    }
    cumulative += span;
  }
  // Unreachable given the isLast fallback above, but keeps TypeScript happy.
  const last = sequence[sequence.length - 1];
  return { lord: last, start: cumulative, span: (VIMSHOTTARI_YEARS[last] / TOTAL_YEARS) * totalSpanDeg };
}

export function kpLordsFromSiderealLongitude(siderealLongitude: number): KpResult {
  const lon = ((siderealLongitude % 360) + 360) % 360;
  let nakIndex = Math.floor(lon / NAKSHATRA_SPAN_DEG);
  if (nakIndex > 26) nakIndex = 26;
  const starLord = VIMSHOTTARI_LORDS[nakIndex % 9];
  const posInNak = lon - nakIndex * NAKSHATRA_SPAN_DEG;

  const subResult = walkProportional(rotateFrom(starLord), posInNak, NAKSHATRA_SPAN_DEG);
  const posInSub = posInNak - subResult.start;

  const subSubResult = walkProportional(rotateFrom(subResult.lord), posInSub, subResult.span);

  return {
    starLord,
    subLord: subResult.lord,
    subSubLord: subSubResult.lord,
    positionInNakshatraDeg: posInNak,
    subLordSpanDeg: subResult.span,
  };
}
