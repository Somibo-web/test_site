"use client";
import * as React from "react";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { formatDms } from "@/lib/astrology/rashi";
import type { PlanetResult } from "@/types/astrology";

export function PlanetTable({ planets, onInspect }: { planets: PlanetResult[]; onInspect: (p: PlanetResult) => void }) {
  return (
    <Table>
      <THead>
        <TR>
          <TH>Object</TH>
          <TH>Longitude</TH>
          <TH>Sidereal</TH>
          <TH>Rashi</TH>
          <TH>Degree</TH>
          <TH>House</TH>
          <TH>Nakshatra</TH>
          <TH>Pada</TH>
          <TH>Star Lord</TH>
          <TH>Sub Lord</TH>
          <TH>Sub-Sub Lord</TH>
          <TH>Latitude</TH>
          <TH>Motion</TH>
          <TH>Source</TH>
        </TR>
      </THead>
      <TBody>
        {planets.map((p) => (
          <TR key={p.name} className="cursor-pointer" onClick={() => onInspect(p)}>
            <TD className="font-medium text-neutral-900">
              {p.label ? `${p.label} · ${p.name}` : p.name}
            </TD>
            <TD>{p.rawLongitude.toFixed(4)}°</TD>
            <TD>{p.siderealLongitude.toFixed(4)}°</TD>
            <TD>{p.rashi}</TD>
            <TD>{formatDms(p.degree, p.minute, p.second)}</TD>
            <TD>{p.house ?? "—"}</TD>
            <TD>{p.nakshatra}</TD>
            <TD>{p.pada}</TD>
            <TD className="font-medium">{p.kpStarLord}</TD>
            <TD>{p.kpSubLord}</TD>
            <TD>{p.kpSubSubLord}</TD>
            <TD>{p.rawLatitude != null ? `${p.rawLatitude.toFixed(3)}°` : "—"}</TD>
            <TD>
              <Badge variant={p.motion === "Retrograde" ? "warn" : p.motion === "Direct" ? "ok" : "muted"}>
                {p.motion}
              </Badge>
            </TD>
            <TD className="text-xs text-neutral-500">{p.source}</TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}
