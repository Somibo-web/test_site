"use client";
import * as React from "react";
import { Input, Label } from "@/components/ui/input";
import { DateField } from "@/components/kundli/DateField";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { KundliChart } from "@/components/kundli/KundliChart";
import { PlanetTable } from "@/components/kundli/PlanetTable";
import type { BirthDetails, KundliCalculationResult, PlanetResult, TransitResult } from "@/types/astrology";

function nowPartsInTimezone(timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${get("hour")}:${get("minute")}:${get("second")}`,
  };
}

/**
 * Transit (Gochar) chart: current (or any chosen) planetary positions
 * placed into houses relative to the NATAL Ascendant — never a second,
 * independently-computed Ascendant for the transit moment. Uses the
 * natal chart's already-computed Ascendant and Placidus cusps, which this
 * component receives from the natal `result` rather than re-deriving.
 */
export function TransitPanel({
  natalResult,
  birthDetails,
  provider,
  ayanamsa,
}: {
  natalResult: KundliCalculationResult;
  birthDetails: BirthDetails;
  provider: "jpl" | "swiss";
  ayanamsa: "lahiri" | "krishnamurti";
}) {
  const [dateTime, setDateTime] = React.useState(() => nowPartsInTimezone(birthDetails.timezone));
  // Independent from the natal birth timezone — a transit is often wanted
  // for the querent's CURRENT location, not their birthplace. Defaults to
  // the natal timezone (most common case) but is separately editable.
  const [timezone, setTimezone] = React.useState(birthDetails.timezone);
  const [transit, setTransit] = React.useState<TransitResult | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [selectedPlanet, setSelectedPlanet] = React.useState<PlanetResult | null>(null);

  async function calculateTransit(dt = dateTime, tz = timezone) {
    setLoading(true);
    setError(null);
    try {
      Intl.DateTimeFormat(undefined, { timeZone: tz });
    } catch {
      setError(`"${tz}" is not a recognized IANA timezone name.`);
      setLoading(false);
      return;
    }
    try {
      const res = await fetch("/api/kundli/transit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transitDate: dt.date,
          transitTime: dt.time,
          timezone: tz,
          latitude: birthDetails.latitude,
          longitude: birthDetails.longitude,
          elevation: birthDetails.elevation,
          calculationMode: birthDetails.calculationMode,
          natalAscendant: natalResult.ascendant,
          natalCuspsSidereal: natalResult.cusps.map((c) => c.siderealLongitude),
          provider,
          ayanamsa,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Transit calculation failed.");
      setTransit(data as TransitResult);
      setSelectedPlanet((data as TransitResult).planets[0] ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error.");
    } finally {
      setLoading(false);
    }
  }

  function useNow() {
    const dt = nowPartsInTimezone(timezone);
    setDateTime(dt);
    calculateTransit(dt, timezone);
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-neutral-500">
        Gochar / transit — planetary positions for the date/time below, placed into the SAME houses as the natal
        chart above (natal Ascendant, natal cusps — never a second Ascendant for the transit moment).
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label>Transit Date (dd-mm-yyyy)</Label>
          <DateField value={dateTime.date} onChange={(iso) => setDateTime((d) => ({ ...d, date: iso }))} />
        </div>
        <div className="space-y-1">
          <Label>Transit Time</Label>
          <Input type="time" step={1} value={dateTime.time} onChange={(e) => setDateTime((d) => ({ ...d, time: e.target.value }))} />
        </div>
        <div className="space-y-1">
          <Label>Timezone (IANA)</Label>
          <Input value={timezone} onChange={(e) => setTimezone(e.target.value)} placeholder="Asia/Kolkata" className="w-40" />
        </div>
        <Button onClick={() => calculateTransit()} disabled={loading}>
          {loading ? "Calculating…" : "Calculate Transit"}
        </Button>
        <Button variant="outline" onClick={useNow} disabled={loading}>
          Now
        </Button>
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      {transit && (
        <div className="space-y-4">
          <KundliChart
            chart={transit.chart}
            planets={transit.planets}
            ascendant={natalResult.ascendant}
            systemLabel="Whole Sign house (natal)"
          />
          <PlanetTable planets={transit.planets} onInspect={setSelectedPlanet} />
          {selectedPlanet && (
            <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 text-xs text-neutral-700">
              <span className="font-semibold text-neutral-900">{selectedPlanet.name}</span> — Whole Sign house{" "}
              {selectedPlanet.house ?? "—"} · Cuspal house {selectedPlanet.cuspalHouse ?? "—"} · Bhava Chalit house{" "}
              {selectedPlanet.bhavaChalitHouse ?? "—"} · Navamsa {selectedPlanet.navamsaRashi} · KP{" "}
              {selectedPlanet.kpStarLord}/{selectedPlanet.kpSubLord}/{selectedPlanet.kpSubSubLord}
            </div>
          )}
          {transit.warnings.length > 0 && (
            <div className="space-y-1">
              {transit.warnings.map((w, i) => (
                <Alert key={i} variant="warn" className="text-xs">
                  {w}
                </Alert>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
