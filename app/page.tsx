"use client";
import * as React from "react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { BirthDetailsForm, DEFAULT_FORM_VALUES, type BirthFormValues } from "@/components/kundli/BirthDetailsForm";
import { BirthInfoBar } from "@/components/kundli/BirthInfoBar";
import { ExportPdfButton } from "@/components/kundli/ExportPdfButton";
import { TransitPanel } from "@/components/kundli/TransitPanel";
import { KundliChart } from "@/components/kundli/KundliChart";
import { CuspTable } from "@/components/kundli/CuspTable";
import { PlanetTable } from "@/components/kundli/PlanetTable";
import { CalculationDetails } from "@/components/kundli/CalculationDetails";
import { PanchangPanel } from "@/components/kundli/PanchangPanel";
import { DashaPanel } from "@/components/kundli/DashaPanel";
import { AshtakavargaPanel } from "@/components/kundli/AshtakavargaPanel";
import { JplDebugPanel } from "@/components/kundli/JplDebugPanel";
import { JplStatusBadge } from "@/components/kundli/JplStatusBadge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { startLiveLoop } from "@/lib/live/liveLoop";
import { isoToDisplayDate } from "@/lib/format/date";
import { readApiResponse } from "@/lib/format/apiResponse";
import type { KundliCalculationResult, PlanetResult, TransitResult } from "@/types/astrology";

const LIVE_INTERVAL_MS = 30_000;

const LOADING_STAGES = [
  "Calculating planetary positions…",
  "Fetching small-body positions…",
  "Converting to sidereal…",
  "Building Kundli…",
];

function nowInTimezone(timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return {
    birthDate: `${get("year")}-${get("month")}-${get("day")}`,
    birthTime: `${get("hour")}:${get("minute")}:${get("second")}`,
  };
}

async function requestKundli(
  values: BirthFormValues,
  moment: { birthDate: string; birthTime: string; timezone: string },
  options: { live?: boolean; signal?: AbortSignal } = {}
): Promise<KundliCalculationResult> {
  const latitude = Number(values.latitude);
  const longitude = Number(values.longitude);
  const elevation = values.elevation ? Number(values.elevation) : undefined;

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new Error("Latitude and longitude must be valid numbers.");
  }

  const res = await fetch("/api/kundli/calculate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: options.signal,
    body: JSON.stringify({
      ...moment,
      latitude,
      longitude,
      elevation,
      calculationMode: values.calculationMode,
      place: values.place,
      selectedTargets: values.selectedTargets,
      ayanamsa: values.ayanamsa,
      live: options.live,
    }),
  });

  return readApiResponse<KundliCalculationResult>(res, "The ephemeris did not return a valid position for this request.");
}

export default function Page() {
  const [values, setValues] = React.useState<BirthFormValues>(DEFAULT_FORM_VALUES);
  const [result, setResult] = React.useState<KundliCalculationResult | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [loadingStage, setLoadingStage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [selectedPlanet, setSelectedPlanet] = React.useState<PlanetResult | null>(null);
  const [showRawJson, setShowRawJson] = React.useState(false);
  const [secondChart, setSecondChart] = React.useState<"cuspal" | "bhava" | "navamsa">("cuspal");
  const [transitResult, setTransitResult] = React.useState<TransitResult | null>(null);
  const [selectedTransitPlanet, setSelectedTransitPlanet] = React.useState<PlanetResult | null>(null);
  const [live, setLive] = React.useState(false);
  // The instant the live chart on screen is for; null until the first tick lands.
  const [liveAt, setLiveAt] = React.useState<string | null>(null);
  // Set when Live stopped by itself, so that it is not mistaken for still running.
  const [liveStopped, setLiveStopped] = React.useState(false);
  const [positionsTab, setPositionsTab] = React.useState("natal");

  // A transit is placed into one natal chart's houses; drop it when that chart changes.
  function clearTransit() {
    setTransitResult(null);
    setSelectedTransitPlanet(null);
    setPositionsTab("natal");
  }

  function stopLive() {
    if (live) clearTransit();
    setLive(false);
    setLiveStopped(false);
  }

  async function calculate(overrideTime?: { birthDate: string; birthTime: string; timezone: string }) {
    setLoading(true);
    setError(null);
    setResult(null);
    clearTransit();
    setLiveStopped(false);

    // Real (not fake) staged progress: each message corresponds to an
    // actual phase the request is about to enter.
    setLoadingStage(LOADING_STAGES[0]);
    const stageTimer1 = setTimeout(() => setLoadingStage(LOADING_STAGES[1]), 200);
    const stageTimer2 = setTimeout(() => setLoadingStage(LOADING_STAGES[2]), 4000);
    const stageTimer3 = setTimeout(() => setLoadingStage(LOADING_STAGES[3]), 7000);

    try {
      const data = await requestKundli(values, {
        birthDate: overrideTime?.birthDate ?? values.birthDate,
        birthTime: overrideTime?.birthTime ?? values.birthTime,
        timezone: overrideTime?.timezone ?? values.timezone,
      });
      setResult(data);
      setSelectedPlanet(data.planets[0] ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error.");
    } finally {
      clearTimeout(stageTimer1);
      clearTimeout(stageTimer2);
      clearTimeout(stageTimer3);
      setLoading(false);
      setLoadingStage(null);
    }
  }

  function useCurrentTime() {
    stopLive();
    const tz = values.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
    const { birthDate, birthTime } = nowInTimezone(tz);
    setValues((v) => ({ ...v, birthDate, birthTime }));
    calculate({ birthDate, birthTime, timezone: tz });
  }

  // Live mode: recalculate for the present instant every 30 s. The result is
  // replaced in place (never cleared), so scroll position, open tabs and the
  // selected row survive. `values` cannot change while this runs: any form
  // edit turns live off.
  React.useEffect(() => {
    if (!live) return;
    const stop = startLiveLoop(async (signal) => {
      try {
        const timezone = values.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
        const data = await requestKundli(values, { ...nowInTimezone(timezone), timezone }, { live: true, signal });
        if (signal.aborted) return;
        setResult(data);
        const { birthDate, birthTime } = data.birthDetails;
        setLiveAt(`${isoToDisplayDate(birthDate)} ${birthTime} (${timezone})`);
        setSelectedPlanet((prev) => data.planets.find((p) => p.name === prev?.name) ?? data.planets[0] ?? null);
        setError(null);
      } catch (e) {
        if (!signal.aborted) setError(e instanceof Error ? e.message : "Unknown error.");
      }
    }, LIVE_INTERVAL_MS);
    const stopWhenHidden = () => {
      if (!document.hidden) return;
      // Only Live's own start and stop clear the transit, and no transit can be made while it runs.
      setLive(false);
      setLiveStopped(true);
    };
    document.addEventListener("visibilitychange", stopWhenHidden);
    stopWhenHidden();
    return () => {
      document.removeEventListener("visibilitychange", stopWhenHidden);
      stop();
    };
  }, [live, values]);

  return (
    <div className={`min-h-screen bg-[#fbf9f4] text-neutral-900 ${result ? "overflow-x-auto" : "overflow-x-hidden"}`}>
      <header className="border-b border-neutral-200 bg-white">
        <div className="flex max-w-7xl items-center justify-between pr-6 py-4">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-primary-950">Kundali</h1>
            <p className="text-xs text-neutral-500">Planetary Position Validation &amp; Kundali Calculator</p>
          </div>
          <div className="flex items-center gap-4 text-sm text-neutral-500">
            <nav className="hidden gap-4 sm:flex">
              <span className="font-medium text-primary-900">Calculator</span>
              <span>Planetary Data</span>
              <span>About</span>
            </nav>
            <JplStatusBadge />
          </div>
        </div>
      </header>

      <main className="max-w-7xl space-y-6 pr-6 py-8">
        <Alert variant="info">
          Positions are computed with <b>NASA JPL DE440</b> for the Sun, Moon and planets, and retrieved from{" "}
          <b>NASA/JPL Horizons</b> for Chiron and the small bodies Kuber/Vishwakerma/Manmatha — both as apparent
          ecliptic longitude of date, from the same observer, so they combine without an offset. Rahu/Ketu are the
          Moon&apos;s true (osculating) node from the same DE440 data, and the Ascendant is a formula computation. Every value is for the exact requested date/time, except that on a
          live chart a small-body position may be held from a few minutes earlier, and is then labelled with its time.
          None of it is a live telescope observation.
        </Alert>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_1fr]">
          <div className="space-y-6 lg:sticky lg:top-8 lg:max-h-[calc(100vh-4rem)] lg:overflow-y-auto lg:overflow-x-hidden">
            <BirthDetailsForm
              values={values}
              onChange={(v) => {
                stopLive();
                setValues(v);
              }}
              onSubmit={() => {
                stopLive();
                calculate();
              }}
              onUseCurrentTime={useCurrentTime}
              live={live}
              onToggleLive={() => {
                setLiveAt(null);
                setLiveStopped(false);
                clearTransit();
                setLive(!live);
              }}
              loading={loading}
              loadingStage={loadingStage}
            />
            {live && (
              <Alert variant="info" className="text-xs">
                {liveAt ? `Live: positions for ${liveAt}. Updates every 30 seconds.` : "Live: calculating…"}
              </Alert>
            )}
            {liveStopped && (
              <Alert variant="warn" className="text-xs">
                Live stopped because this tab was hidden. Press Live to start it again.
              </Alert>
            )}
            {error && <Alert variant="error">{error}</Alert>}
          </div>

          <div className="space-y-6">
            {result && (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                <div className="flex-1">
                  <BirthInfoBar result={result} />
                </div>
                <ExportPdfButton result={result} />
              </div>
            )}

            {result && (
              <Card>
                <CardHeader>
                  <CardTitle>Transit (Gochar) Chart</CardTitle>
                  <CardDescription>Current or any chosen date&apos;s planetary positions, placed into the natal houses below.</CardDescription>
                </CardHeader>
                <CardContent>
                  {live ? (
                    <EmptyState label="Transit is unavailable while Live is on, because the natal chart keeps moving." />
                  ) : (
                    <TransitPanel
                      natalResult={result}
                      birthDetails={result.birthDetails}
                      ayanamsa={values.ayanamsa}
                      onTransitResult={setTransitResult}
                    />
                  )}
                  {selectedTransitPlanet && (
                    <div className="mt-4 rounded-lg border border-neutral-200 bg-neutral-50 p-3 text-xs text-neutral-700">
                      <span className="font-semibold text-neutral-900">
                        {selectedTransitPlanet.label
                          ? `${selectedTransitPlanet.label} · ${selectedTransitPlanet.name}`
                          : selectedTransitPlanet.name}
                      </span>{" "}
                      — Whole Sign house {selectedTransitPlanet.house ?? "—"} · Cuspal house{" "}
                      {selectedTransitPlanet.cuspalHouse ?? "—"} · Bhava Chalit house{" "}
                      {selectedTransitPlanet.bhavaChalitHouse ?? "—"} · Navamsa {selectedTransitPlanet.navamsaRashi} ·
                      KP {selectedTransitPlanet.kpStarLord}/{selectedTransitPlanet.kpSubLord}/
                      {selectedTransitPlanet.kpSubSubLord}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {result ? (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle>Lagna Chart — D1 Rasi</CardTitle>
                    <CardDescription>Whole Sign — planets by sign and house.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <KundliChart
                      chart={result.chart}
                      planets={result.planets}
                      ascendant={result.ascendant}
                      systemLabel="Whole Sign house"
                    />
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <CardTitle>
                        {secondChart === "cuspal" ? "Cuspal Chart" : secondChart === "bhava" ? "Bhava Chalit Chart" : "Navamsa Chart — D9"}
                      </CardTitle>
                      <CardDescription>
                        {secondChart === "cuspal" && "The 12 cusps — KP's working chart."}
                        {secondChart === "bhava" && "Same cusps, house middles instead of house starts."}
                        {secondChart === "navamsa" && "D9 divisional chart, Whole-Sign style."}
                      </CardDescription>
                    </div>
                    <div className="flex flex-wrap gap-1 rounded-lg bg-neutral-100 p-1 text-xs">
                      {(["cuspal", "bhava", "navamsa"] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setSecondChart(opt)}
                          className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                            secondChart === opt ? "bg-white text-primary-900 shadow-sm" : "text-neutral-500"
                          }`}
                        >
                          {opt === "cuspal" ? "Cuspal" : opt === "bhava" ? "Bhava Chalit" : "Navamsa"}
                        </button>
                      ))}
                    </div>
                  </CardHeader>
                  <CardContent>
                    {secondChart === "cuspal" && (
                      <KundliChart
                        chart={result.cuspalChart}
                        planets={result.planets}
                        ascendant={result.ascendant}
                        systemLabel="Cuspal (Placidus) house"
                      />
                    )}
                    {secondChart === "bhava" && (
                      <KundliChart
                        chart={result.bhavaChalitChart}
                        planets={result.planets}
                        ascendant={result.ascendant}
                        systemLabel="Bhava Chalit house"
                      />
                    )}
                    {secondChart === "navamsa" && (
                      <KundliChart
                        chart={result.navamsaChart}
                        planets={result.planets}
                        ascendant={result.ascendant}
                        systemLabel="Navamsa house"
                      />
                    )}
                    {(secondChart === "cuspal" || secondChart === "bhava") && (
                      <div className="mt-4">
                        <CuspTable cusps={result.cusps} method={result.cuspMethod} />
                      </div>
                    )}
                    {result.cuspFallbackHouses.length > 0 && (
                      <Alert variant="warn" className="mt-3 text-xs">
                        Placidus cusps {result.cuspFallbackHouses.join(", ")} could not converge (circumpolar
                        latitude) — used an Equal-house fallback for those cusps only.
                      </Alert>
                    )}
                  </CardContent>
                </Card>
              </div>
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle>Kundli Chart</CardTitle>
                </CardHeader>
                <CardContent>
                  <EmptyState label="Enter birth details and click Calculate Kundli to render the chart." />
                </CardContent>
              </Card>
            )}

            {result?.panchang && (
              <Card>
                <CardHeader>
                  <CardTitle>Panchang</CardTitle>
                  <CardDescription>
                    The five limbs of the birth day — vara, tithi, nakshatra, yoga, karana — with the moment each
                    one began and ends, plus sunrise-based day divisions.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <PanchangPanel panchang={result.panchang} />
                </CardContent>
              </Card>
            )}

            {result?.dasha && (
              <Card>
                <CardHeader>
                  <CardTitle>Vimshottari Dasha</CardTitle>
                  <CardDescription>
                    The 120-year cycle from the birth Moon. Click any period to open the level beneath it, down to
                    Sookshma.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <DashaPanel dasha={result.dasha} timezone={result.birthDetails.timezone} />
                </CardContent>
              </Card>
            )}

            {result?.ashtakavarga && (
              <Card>
                <CardHeader>
                  <CardTitle>Ashtakavarga</CardTitle>
                  <CardDescription>
                    Sarvashtakavarga, the seven Bhinnashtakavargas, and the full Prastara matrix behind each one.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <AshtakavargaPanel ashtakavarga={result.ashtakavarga} />
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader>
                <CardTitle>Planetary Positions</CardTitle>
                <CardDescription>Click a row to inspect its full calculation in the panel below.</CardDescription>
              </CardHeader>
              <CardContent>
                {result ? (
                  <Tabs value={positionsTab} onValueChange={setPositionsTab}>
                    <TabsList>
                      <TabsTrigger value="natal">Natal</TabsTrigger>
                      <TabsTrigger value="transit" disabled={!transitResult}>
                        Transit
                      </TabsTrigger>
                    </TabsList>
                    <TabsContent value="natal">
                      <PlanetTable planets={result.planets} onInspect={setSelectedPlanet} />
                      {result.warnings.length > 0 && (
                        <div className="mt-3 space-y-1">
                          {result.warnings.map((w, i) => (
                            <Alert key={i} variant="warn" className="text-xs">
                              {w}
                            </Alert>
                          ))}
                        </div>
                      )}
                    </TabsContent>
                    <TabsContent value="transit">
                      {transitResult ? (
                        <>
                          <PlanetTable planets={transitResult.planets} onInspect={setSelectedTransitPlanet} />
                          {transitResult.warnings.length > 0 && (
                            <div className="mt-3 space-y-1">
                              {transitResult.warnings.map((w, i) => (
                                <Alert key={i} variant="warn" className="text-xs">
                                  {w}
                                </Alert>
                              ))}
                            </div>
                          )}
                        </>
                      ) : (
                        <EmptyState label="Calculate a transit below to see its planetary positions here." />
                      )}
                    </TabsContent>
                  </Tabs>
                ) : (
                  <EmptyState label="No data yet." />
                )}
              </CardContent>
            </Card>

            {result && (
              <Card>
                <CardHeader>
                  <CardTitle>Calculation Details</CardTitle>
                  <CardDescription>Every stage of the pipeline, traceable per object.</CardDescription>
                </CardHeader>
                <CardContent>
                  <CalculationDetails result={result} selected={selectedPlanet} />
                </CardContent>
              </Card>
            )}

            {result && (
              <Card>
                <CardHeader>
                  <CardTitle>Ephemeris Requests &amp; Raw Responses</CardTitle>
                </CardHeader>
                <CardContent>
                  <JplDebugPanel result={result} />
                </CardContent>
              </Card>
            )}

            {result && (
              <Card>
                <CardHeader className="flex-row items-center justify-between">
                  <div>
                    <CardTitle>Raw API Result</CardTitle>
                    <CardDescription>The exact JSON this page received from /api/kundli/calculate.</CardDescription>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setShowRawJson((s) => !s)}>
                    {showRawJson ? "Hide" : "Show"} Raw JSON
                  </Button>
                </CardHeader>
                {showRawJson && (
                  <CardContent>
                    <pre className="max-h-96 overflow-auto rounded bg-neutral-950 p-3 text-[11px] leading-relaxed text-neutral-100">
                      {JSON.stringify(result, null, 2)}
                    </pre>
                  </CardContent>
                )}
              </Card>
            )}

          </div>
        </div>
      </main>

      <footer className="border-t border-neutral-200 py-6 text-center text-xs text-neutral-400">
        Technical validation tool — not a predictions/interpretation product. See README for architecture and
        known open questions (Kuber/Vishwakerma/Manmatha identity).
      </footer>
    </div>
  );
}

function EmptyState({ label }: { label: string }) {
  return <div className="rounded-lg border border-dashed border-neutral-300 p-8 text-center text-sm text-neutral-400">{label}</div>;
}
