"use client";
import * as React from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { formatDms } from "@/lib/astrology/rashi";
import type { KundliCalculationResult, PlanetResult } from "@/types/astrology";

/** "How was this calculated?" — every stage of the pipeline, per object. */
export function CalculationDetails({
  result,
  selected,
}: {
  result: KundliCalculationResult;
  selected: PlanetResult | null;
}) {
  const p = selected ?? result.planets[0];
  if (!p) return null;

  return (
    <div>
      <div className="mb-2 text-sm font-semibold text-neutral-900">
        {p.label ? `${p.label} · ${p.name}` : p.name}
      </div>
      <Tabs defaultValue="jpl">
        <TabsList>
          <TabsTrigger value="jpl">JPL Data</TabsTrigger>
          <TabsTrigger value="tropical">Tropical</TabsTrigger>
          <TabsTrigger value="sidereal">Lahiri Sidereal</TabsTrigger>
          <TabsTrigger value="rashi">Rashi</TabsTrigger>
          <TabsTrigger value="nakshatra">Nakshatra</TabsTrigger>
          <TabsTrigger value="pada">Pada</TabsTrigger>
          <TabsTrigger value="kp">KP Lords</TabsTrigger>
        </TabsList>

        <TabsContent value="jpl" className="space-y-1 text-sm text-neutral-700">
          <Row k="Source" v={p.source} />
          <Row k="Calculated for (UTC)" v={p.calculatedAt} />
          <Row k="Latitude (ecliptic)" v={p.rawLatitude != null ? `${p.rawLatitude.toFixed(6)}°` : "n/a"} />
          {p.jplRequestUrl && <Row k="Request URL" v={p.jplRequestUrl} mono />}
          {p.notes?.map((n, i) => (
            <p key={i} className="text-xs text-amber-700">
              {n}
            </p>
          ))}
        </TabsContent>

        <TabsContent value="tropical" className="space-y-1 text-sm text-neutral-700">
          <Row k="Tropical / ecliptic-of-date longitude" v={`${p.rawLongitude.toFixed(6)}°`} />
        </TabsContent>

        <TabsContent value="sidereal" className="space-y-1 text-sm text-neutral-700">
          <Row k="Lahiri ayanamsa used" v={`${p.ayanamsa.toFixed(6)}°`} />
          <Row k="Sidereal longitude" v={`${p.siderealLongitude.toFixed(6)}°`} />
          <Row k="Method" v={result.ayanamsa.method} />
        </TabsContent>

        <TabsContent value="rashi" className="space-y-1 text-sm text-neutral-700">
          <Row k="Rashi" v={`${p.rashi} (${p.rashiSanskrit})`} />
          <Row k="Degree in sign" v={formatDms(p.degree, p.minute, p.second)} />
          <Row k="House (Whole Sign)" v={p.house != null ? String(p.house) : "n/a"} />
        </TabsContent>

        <TabsContent value="nakshatra" className="space-y-1 text-sm text-neutral-700">
          <Row k="Nakshatra" v={p.nakshatra} />
          <Row k="Degree in Nakshatra" v={`${p.degreeInNakshatra.toFixed(4)}°`} />
        </TabsContent>

        <TabsContent value="pada" className="space-y-1 text-sm text-neutral-700">
          <Row k="Pada" v={String(p.pada)} />
          <Row k="Motion" v={`${p.motion}${p.speedDegPerDay != null ? ` (${p.speedDegPerDay.toFixed(5)} deg/day)` : ""}`} />
        </TabsContent>

        <TabsContent value="kp" className="space-y-1 text-sm text-neutral-700">
          <Row k="Star Lord (Nakshatra Lord)" v={p.kpStarLord} />
          <Row k="Sub Lord" v={p.kpSubLord} />
          <Row k="Sub-Sub Lord" v={p.kpSubSubLord} />
          <p className="pt-2 text-xs text-neutral-500">
            Krishnamurti Paddhati subdivision, computed from sidereal longitude using the Vimshottari Dasha&apos;s
            120-year proportions applied recursively — the sub-lord cycle restarts from the star lord, and the
            sub-sub-lord cycle restarts from the sub lord (see lib/astrology/kp.ts).
          </p>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Row({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-4 border-b border-neutral-100 py-1">
      <span className="text-neutral-500">{k}</span>
      <span className={mono ? "font-mono text-xs break-all text-right" : "text-right"}>{v}</span>
    </div>
  );
}
