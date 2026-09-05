"use client";
import * as React from "react";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { AV_PLANETS, BINDU_TOTALS, type AvPlanet } from "@/lib/astrology/ashtakavarga";
import { RASHIS } from "@/lib/astrology/rashi";
import type { AshtakavargaResult } from "@/types/astrology";

/**
 * Ashtakavarga: Sarvashtakavarga totals, and the full Prastara matrix for
 * one planet at a time — the 8 contributor rows x 12 signs, with every
 * individual bindu visible and the rule that produced the row shown beside
 * it. Collapsing straight to the column totals would hide exactly the
 * intermediate step this app exists to expose.
 */
export function AshtakavargaPanel({ ashtakavarga }: { ashtakavarga: AshtakavargaResult }) {
  const [planet, setPlanet] = React.useState<AvPlanet>("Sun");
  const bav = ashtakavarga.bhinnashtakavarga.find((b) => b.planet === planet)!;
  const savMax = Math.max(...ashtakavarga.sarvashtakavarga.map((c) => c.bindus));

  return (
    <div className="space-y-5">
      {/* --- Sarvashtakavarga --- */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold text-neutral-900">Sarvashtakavarga</h4>
          <Badge variant={ashtakavarga.sarvaTotal === 337 ? "ok" : "bad"}>
            Total {ashtakavarga.sarvaTotal} / 337
          </Badge>
        </div>
        <Table>
          <THead>
            <TR>
              <TH>House</TH>
              <TH>Rashi</TH>
              <TH>Bindus</TH>
              <TH className="w-1/2">Relative strength</TH>
            </TR>
          </THead>
          <TBody>
            {[...ashtakavarga.sarvashtakavarga]
              .sort((a, b) => a.house - b.house)
              .map((cell) => (
                <TR key={cell.signIndex}>
                  <TD className="font-medium text-neutral-900">{cell.house}</TD>
                  <TD>
                    {cell.rashi} <span className="text-xs text-neutral-400">({cell.rashiSanskrit})</span>
                  </TD>
                  <TD className="font-semibold text-primary-900">{cell.bindus}</TD>
                  <TD>
                    <div className="h-2 w-full rounded-full bg-neutral-100">
                      <div
                        className={`h-2 rounded-full ${cell.bindus >= 28 ? "bg-benefic" : cell.bindus >= 25 ? "bg-primary-500" : "bg-accent-500"}`}
                        style={{ width: `${(cell.bindus / savMax) * 100}%` }}
                      />
                    </div>
                  </TD>
                </TR>
              ))}
          </TBody>
        </Table>
      </div>

      {/* --- Bhinnashtakavarga summary, all seven planets --- */}
      <div className="space-y-2">
        <h4 className="text-sm font-semibold text-neutral-900">Bhinnashtakavarga — bindus per sign</h4>
        <Table>
          <THead>
            <TR>
              <TH>Planet</TH>
              {RASHIS.map((r) => (
                <TH key={r.name} className="text-center">
                  {r.name.slice(0, 3)}
                </TH>
              ))}
              <TH className="text-center">Total</TH>
            </TR>
          </THead>
          <TBody>
            {ashtakavarga.bhinnashtakavarga.map((b) => (
              <TR
                key={b.planet}
                className={`cursor-pointer ${b.planet === planet ? "bg-primary-50" : ""}`}
                onClick={() => setPlanet(b.planet)}
              >
                <TD className="font-medium text-neutral-900">{b.planet}</TD>
                {b.bindusBySign.map((n, i) => (
                  <TD
                    key={i}
                    className={`text-center ${i === b.planetSignIndex ? "font-bold text-primary-900" : ""}`}
                    title={i === b.planetSignIndex ? `${b.planet} itself occupies ${RASHIS[i].name}` : undefined}
                  >
                    {n}
                  </TD>
                ))}
                <TD className="text-center font-semibold">
                  {b.total}
                  {b.total !== BINDU_TOTALS[b.planet] && (
                    <Badge variant="bad" className="ml-1">
                      ≠ {BINDU_TOTALS[b.planet]}
                    </Badge>
                  )}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
        <p className="text-xs text-neutral-500">
          Click a row to open its Prastara below. A bold cell is the sign the planet itself occupies.
        </p>
      </div>

      {/* --- Prastarashtakavarga for the selected planet --- */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-sm font-semibold text-neutral-900">Prastarashtakavarga — {planet}</h4>
          <div className="flex flex-wrap gap-1 rounded-lg bg-neutral-100 p-1 text-xs">
            {AV_PLANETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPlanet(p)}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  p === planet ? "bg-white text-primary-900 shadow-sm" : "text-neutral-500"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
        <Table>
          <THead>
            <TR>
              <TH>From</TH>
              <TH>Sign</TH>
              {RASHIS.map((r) => (
                <TH key={r.name} className="text-center">
                  {r.name.slice(0, 3)}
                </TH>
              ))}
              <TH className="text-center">n</TH>
              <TH>Benefic houses</TH>
            </TR>
          </THead>
          <TBody>
            {bav.prastara.map((row) => (
              <TR key={row.contributor}>
                <TD className="font-medium text-neutral-900">{row.contributor}</TD>
                <TD className="text-xs text-neutral-500">{row.contributorRashi}</TD>
                {row.bindus.map((b, i) => (
                  <TD key={i} className={`text-center ${b ? "text-primary-900" : "text-neutral-200"}`}>
                    {b ? "●" : "·"}
                  </TD>
                ))}
                <TD className="text-center text-xs text-neutral-500">{row.count}</TD>
                <TD className="text-xs text-neutral-500">{row.beneficHouses.join(", ")}</TD>
              </TR>
            ))}
            <TR className="bg-neutral-50 font-semibold">
              <TD className="text-neutral-900">Total</TD>
              <TD />
              {bav.bindusBySign.map((n, i) => (
                <TD key={i} className="text-center text-primary-900">
                  {n}
                </TD>
              ))}
              <TD className="text-center">{bav.total}</TD>
              <TD />
            </TR>
          </TBody>
        </Table>
      </div>

      <details className="rounded-lg border border-neutral-200 bg-white p-3 text-xs text-neutral-600">
        <summary className="cursor-pointer font-medium text-neutral-800">Method</summary>
        <p className="mt-2">{ashtakavarga.method}</p>
        <ul className="mt-2 list-disc space-y-1 pl-4">
          {ashtakavarga.notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}
