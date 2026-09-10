"use client";
import * as React from "react";
import { TooltipProvider, Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import type { AscendantResult, KundliChart as KundliChartData, PlanetResult } from "@/types/astrology";
import { formatDms } from "@/lib/astrology/rashi";

/**
 * North Indian chart: houses have FIXED screen positions (1-12 below). This
 * component is deliberately generic over WHICH house system fills those
 * fixed positions — it only ever reads the `chart` object handed to it
 * (built by lib/astrology/houses.ts, bhava.ts, or navamsa.ts depending on
 * which of the four views the caller wants) and never recomputes a house
 * independently, per the single-canonical-structure requirement. The same
 * component renders the Rashi (Whole Sign), Cuspal (Placidus), Bhava Chalit
 * and Navamsa (D9) charts — see app/page.tsx's tabs.
 */

/**
 * Correct North Indian geometry. Construction points on the 400x400 board:
 *   corners  A(0,0) B(400,0) C(400,400) D(0,400)
 *   side mid T(200,0) R(400,200) M(200,400) L(0,200)   centre O(200,200)
 *   the four points where the corner diagonals meet the inner diamond's
 *   edges: P1(100,100) P2(300,100) P3(300,300) P4(100,300)
 *
 * The inner diamond's edges are PARALLEL to the corner diagonals, so the
 * diagonals never cross those edges at the centre - they cross them at
 * P1..P4. Houses 1/4/7/10 are therefore the four small rhombi inside the
 * diamond (each meeting at O), and the remaining eight are corner triangles
 * hinged on P1..P4, NOT on O.
 *
 * House numbers run ANTICLOCKWISE from the top-centre rhombus (house 1),
 * which is the standard North Indian convention.
 *
 * These twelve polygons tile the board exactly: their areas sum to 160000
 * (= 400x400) with no overlap. The cells are deliberately NOT equal-area -
 * that is what the real diagram looks like: each of the four rhombi is 20000
 * (1/8 of the board) and each of the eight corner triangles is 10000 (1/16),
 * giving 4*20000 + 8*10000 = 160000.
 */
const HOUSE_POLYGONS: Record<number, [number, number][]> = {
  1: [[200, 0], [100, 100], [200, 200], [300, 100]],
  2: [[0, 0], [200, 0], [100, 100]],
  3: [[0, 0], [100, 100], [0, 200]],
  4: [[0, 200], [100, 100], [200, 200], [100, 300]],
  5: [[0, 200], [100, 300], [0, 400]],
  6: [[0, 400], [100, 300], [200, 400]],
  7: [[200, 400], [100, 300], [200, 200], [300, 300]],
  8: [[200, 400], [300, 300], [400, 400]],
  9: [[400, 400], [300, 300], [400, 200]],
  10: [[400, 200], [300, 300], [200, 200], [300, 100]],
  11: [[400, 200], [300, 100], [400, 0]],
  12: [[400, 0], [300, 100], [200, 0]],
};

/**
 * Standard chart convention: the number written in each cell is the RASHI
 * (sign) number, 1 = Aries .. 12 = Pisces — NOT the house number. House
 * numbers are never written, because the house positions are fixed on screen
 * (house 1 is always the top-centre rhombus); it is the signs that rotate
 * into those fixed positions according to the Ascendant. The house number is
 * still available per object in the tooltip and as a column in the
 * Planetary Positions table.
 */
const RASHI_NUMBER: Record<string, number> = {
  Aries: 1, Taurus: 2, Gemini: 3, Cancer: 4, Leo: 5, Virgo: 6,
  Libra: 7, Scorpio: 8, Sagittarius: 9, Capricorn: 10, Aquarius: 11, Pisces: 12,
};

const OBJ_ABBR: Record<string, string> = {
  Sun: "Su", Moon: "Mo", Mercury: "Me", Venus: "Ve", Mars: "Ma", Jupiter: "Ju",
  Saturn: "Sa", Uranus: "Ur", Neptune: "Ne", Pluto: "Pl", Rahu: "Ra", Ketu: "Ke",
  Chiron: "Ch",
  // Keyed by the small body's technical designation (its `name`), not its
  // display `label` — the label is the full name (e.g. "Kuber"), which is
  // too long to fit in a chart cell, so the on-chart glyph uses a 2-letter
  // abbreviation while tables/tooltips show the full label.
  "2007 RH283": "Ku", "1999 JV127": "Vi", "2008 FC76": "Mm",
};

function centroid(poly: [number, number][]): [number, number] {
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length;
  const cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
  return [cx, cy];
}

export function KundliChart({
  chart,
  planets,
  ascendant,
  systemLabel = "Whole Sign house",
}: {
  chart: KundliChartData;
  planets: PlanetResult[];
  ascendant: AscendantResult;
  /** How to describe the house number in the tooltip, e.g. "Cuspal (Placidus) house". */
  systemLabel?: string;
}) {
  // chart.houses[i].objects already holds the correct identifiers (label ??
  // name) for THIS chart's house system — built by whichever of
  // buildChart / buildCuspalChart / buildBhavaChalitChart / buildNavamsaChart
  // produced `chart`. Look each one up by that identifier for tooltip detail.
  const byIdentifier: Record<string, PlanetResult> = {};
  for (const p of planets) byIdentifier[p.label ?? p.name] = p;

  return (
    <TooltipProvider delayDuration={150}>
      <div className="mx-auto w-full max-w-xl">
        <svg viewBox="0 0 400 400" className="w-full h-auto">
          <rect x="0" y="0" width="400" height="400" fill="#fffdf7" stroke="#2e2a5c" strokeWidth="3" />
          <line x1="0" y1="0" x2="400" y2="400" stroke="#2e2a5c" strokeWidth="1.5" />
          <line x1="400" y1="0" x2="0" y2="400" stroke="#2e2a5c" strokeWidth="1.5" />
          <polygon points="200,0 400,200 200,400 0,200" fill="none" stroke="#2e2a5c" strokeWidth="1.5" />

          {chart.houses.map((h) => {
            const poly = HOUSE_POLYGONS[h.house];
            const [cx, cy] = centroid(poly);
            const objs = h.objects.map((id) => byIdentifier[id]).filter((o): o is PlanetResult => o != null);
            const pts = poly.map((p) => p.join(",")).join(" ");
            const isAsc = h.house === 1;

            return (
              <g key={h.house}>
                <polygon points={pts} fill="none" stroke="#2e2a5c" strokeWidth="0.75" />
                <text
                  x={cx}
                  y={cy - 20}
                  fontSize="14"
                  fill="#b06a2c"
                  textAnchor="middle"
                  fontFamily="Georgia, serif"
                  fontWeight={700}
                >
                  {RASHI_NUMBER[h.rashi]}
                </text>
                {isAsc && (
                  <text
                    x={cx}
                    y={cy - 6}
                    fontSize="11"
                    fill="#2e2a5c"
                    textAnchor="middle"
                    fontFamily="Verdana, sans-serif"
                    fontWeight={700}
                  >
                    Asc
                  </text>
                )}
                {objs.map((o, i) => (
                  <Tooltip key={o.name}>
                    <TooltipTrigger asChild>
                      <text
                        x={cx}
                        y={cy + (isAsc ? 8 : 0) + i * 14}
                        fontSize="12"
                        fill="#1a1a2e"
                        textAnchor="middle"
                        fontFamily="Verdana, sans-serif"
                        fontWeight={700}
                        style={{ cursor: "default" }}
                      >
                        {OBJ_ABBR[o.name] ?? o.label ?? o.name.slice(0, 2)}
                      </text>
                    </TooltipTrigger>
                    <TooltipContent>
                      <div className="space-y-0.5">
                        <div className="font-semibold">{o.name}</div>
                        <div>
                          {systemLabel}: {h.house} · Sign {RASHI_NUMBER[h.rashi]} ({h.rashi})
                        </div>
                        <div>Longitude: {o.siderealLongitude.toFixed(4)}°</div>
                        <div>
                          Rashi: {o.rashi} {formatDms(o.degree, o.minute, o.second)}
                        </div>
                        <div>
                          Nakshatra: {o.nakshatra} · Pada {o.pada}
                        </div>
                        <div>Source: {o.source}</div>
                      </div>
                    </TooltipContent>
                  </Tooltip>
                ))}
              </g>
            );
          })}
        </svg>
        <p className="mt-2 text-center text-xs text-neutral-500">
          Ascendant: {ascendant.rashi} {formatDms(ascendant.degree, ascendant.minute, ascendant.second)} sidereal ·
          KP: {ascendant.kpStarLord} / {ascendant.kpSubLord} / {ascendant.kpSubSubLord}
        </p>
      </div>
    </TooltipProvider>
  );
}
