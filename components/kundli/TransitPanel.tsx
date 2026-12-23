"use client";
import * as React from "react";
import { Input, Label } from "@/components/ui/input";
import { DateField } from "@/components/kundli/DateField";
import { TimeField } from "@/components/kundli/TimeField";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { KundliChart } from "@/components/kundli/KundliChart";
import { CuspTable } from "@/components/kundli/CuspTable";
import { readApiResponse } from "@/lib/format/apiResponse";
import type { BirthDetails, KundliCalculationResult, TransitResult } from "@/types/astrology";

type TransitChartView = "whole" | "cuspal" | "bhava" | "navamsa";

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
  ayanamsa,
  onTransitResult,
}: {
  natalResult: KundliCalculationResult;
  birthDetails: BirthDetails;
  ayanamsa: "lahiri" | "krishnamurti";
  /** Reports the latest transit calculation up so it can also be surfaced
   * in the main Planetary Positions tabs, next to the natal table. */
  onTransitResult?: (transit: TransitResult | null) => void;
}) {
  const [dateTime, setDateTime] = React.useState(() => nowPartsInTimezone(birthDetails.timezone));
  // Independent from the natal birth timezone — a transit is often wanted
  // for the querent's CURRENT location, not their birthplace. Defaults to
  // the natal timezone (most common case) but is separately editable.
  const [timezone, setTimezone] = React.useState(birthDetails.timezone);
  // Also independent from the natal birthplace — the querent may want the
  // transit read for wherever they are NOW, not where they were born.
  // Defaults to the natal place/coordinates but every field is editable.
  const [place, setPlace] = React.useState(birthDetails.place ?? "");
  const [latitude, setLatitude] = React.useState(String(birthDetails.latitude));
  const [longitude, setLongitude] = React.useState(String(birthDetails.longitude));
  const [transit, setTransit] = React.useState<TransitResult | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [chartView, setChartView] = React.useState<TransitChartView>("whole");

  // A reply that arrives after this panel is gone belongs to a natal chart that
  // no longer is on screen, so it must not be reported up.
  const mounted = React.useRef(true);
  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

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
    const lat = Number(latitude);
    const lon = Number(longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      setError("Latitude and longitude must be valid numbers.");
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
          latitude: lat,
          longitude: lon,
          elevation: birthDetails.elevation,
          calculationMode: birthDetails.calculationMode,
          natalAscendant: natalResult.ascendant,
          natalCuspsSidereal: natalResult.cusps.map((c) => c.siderealLongitude),
          ayanamsa,
        }),
      });
      const data = await readApiResponse<TransitResult>(res, "Transit calculation failed.");
      if (!mounted.current) return;
      setTransit(data);
      onTransitResult?.(data);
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

  const activeChart =
    transit &&
    (chartView === "whole"
      ? transit.chart
      : chartView === "cuspal"
        ? transit.cuspalChart
        : chartView === "bhava"
          ? transit.bhavaChalitChart
          : transit.navamsaChart);

  return (
    <div className="space-y-4">
      <p className="text-xs text-neutral-500">
        Gochar / transit — planetary positions for the date/time and location below, placed into the SAME houses as
        the natal chart above (natal Ascendant, natal cusps — never a second Ascendant for the transit moment).
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label>Transit Date (dd-mm-yyyy)</Label>
          <DateField value={dateTime.date} onChange={(iso) => setDateTime((d) => ({ ...d, date: iso }))} />
        </div>
        <div className="space-y-1">
          <Label>Transit Time (24-hour)</Label>
          <TimeField value={dateTime.time} onChange={(time) => setDateTime((d) => ({ ...d, time }))} />
        </div>
        <div className="space-y-1">
          <Label>Timezone (IANA)</Label>
          <Input value={timezone} onChange={(e) => setTimezone(e.target.value)} placeholder="Asia/Kolkata" className="w-40" />
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label>Place</Label>
          <Input value={place} onChange={(e) => setPlace(e.target.value)} placeholder="City, Country" className="w-48" />
        </div>
        <div className="space-y-1">
          <Label>Latitude</Label>
          <Input
            value={latitude}
            onChange={(e) => setLatitude(e.target.value)}
            placeholder="28.6139"
            inputMode="decimal"
            className="w-32"
          />
        </div>
        <div className="space-y-1">
          <Label>Longitude</Label>
          <Input
            value={longitude}
            onChange={(e) => setLongitude(e.target.value)}
            placeholder="77.2090"
            inputMode="decimal"
            className="w-32"
          />
        </div>
        <Button onClick={() => calculateTransit()} disabled={loading}>
          {loading ? "Calculating…" : "Calculate Transit"}
        </Button>
        <Button variant="outline" onClick={useNow} disabled={loading}>
          Now
        </Button>
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      {transit && activeChart && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1 rounded-lg bg-neutral-100 p-1 text-xs">
            {(
              [
                ["whole", "Whole Sign"],
                ["cuspal", "Cuspal"],
                ["bhava", "Bhava Chalit"],
                ["navamsa", "Navamsa"],
              ] as const
            ).map(([opt, label]) => (
              <button
                key={opt}
                type="button"
                onClick={() => setChartView(opt)}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  chartView === opt ? "bg-white text-primary-900 shadow-sm" : "text-neutral-500"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <KundliChart
            chart={activeChart}
            planets={transit.planets}
            ascendant={natalResult.ascendant}
            systemLabel={
              chartView === "whole"
                ? "Whole Sign house (natal)"
                : chartView === "cuspal"
                  ? "Cuspal (Placidus) house (natal)"
                  : chartView === "bhava"
                    ? "Bhava Chalit house (natal)"
                    : "Navamsa house (natal)"
            }
          />
          {(chartView === "cuspal" || chartView === "bhava") && (
            <CuspTable cusps={natalResult.cusps} method={natalResult.cuspMethod} />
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
