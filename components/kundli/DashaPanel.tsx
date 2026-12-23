"use client";
import * as React from "react";
import { formatInTimeZone } from "date-fns-tz";
import { Badge } from "@/components/ui/badge";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { periodKey, subPeriods, type DashaPeriod } from "@/lib/astrology/dasha";
import { DISPLAY_DATE_PATTERN } from "@/lib/format/date";
import type { VimshottariDashaResult } from "@/types/astrology";

/**
 * Vimshottari Dasha browser.
 *
 * The API ships two levels (Mahadasha, each with its Antardashas). Deeper
 * levels — Pratyantardasha, Sookshma, Praana — are expanded here in the
 * browser by calling the SAME pure `subPeriods` function the server used
 * (lib/astrology/dasha.ts), so a deeper level is never a second, subtly
 * different implementation of the proportional rule, and never costs
 * another request.
 */
export function DashaPanel({ dasha, timezone }: { dasha: VimshottariDashaResult; timezone: string }) {
  const [openMaha, setOpenMaha] = React.useState<string | null>(
    dasha.currentChain[0] ? periodKey("", dasha.currentChain[0]) : null
  );
  const [openAntar, setOpenAntar] = React.useState<string | null>(null);
  const [openPratyantar, setOpenPratyantar] = React.useState<string | null>(null);

  const fmt = (iso: string) => formatInTimeZone(new Date(iso), timezone, `${DISPLAY_DATE_PATTERN} HH:mm`);
  const runningKeys = new Set(dasha.currentChain.map((p) => p.startUtc + p.lord));
  const isRunning = (p: DashaPeriod) => runningKeys.has(p.startUtc + p.lord);

  const balance = dasha.balanceAtBirth;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Badge>Birth nakshatra: {dasha.moonNakshatra} (pada {dasha.moonPada})</Badge>
        <Badge variant="muted">Starting lord: {dasha.birthDashaLord}</Badge>
        <Badge variant="muted">
          Balance at birth: {balance.years}y {balance.months}m {balance.days.toFixed(0)}d
        </Badge>
        <Badge variant="muted">Year = {dasha.yearLengthDays} days</Badge>
      </div>

      {dasha.currentChain.length > 0 && (
        <div className="rounded-lg border border-primary-200 bg-primary-50 p-3">
          <div className="text-[11px] uppercase tracking-wide text-primary-500">
            Running at {formatInTimeZone(new Date(dasha.asOfUtc), timezone, `${DISPLAY_DATE_PATTERN} HH:mm`)}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {dasha.currentChain.map((p, i) => (
              <React.Fragment key={p.levelName}>
                {i > 0 && <span className="text-primary-300">›</span>}
                <span className="text-sm font-semibold text-primary-900">
                  {p.lord}
                  <span className="ml-1 text-[11px] font-normal text-primary-500">{p.levelName}</span>
                </span>
              </React.Fragment>
            ))}
          </div>
          <div className="mt-1 text-xs text-primary-700">
            {dasha.currentChain.map((p) => `${p.levelName}: ${fmt(p.startUtc)} → ${fmt(p.endUtc)}`).join(" · ")}
          </div>
        </div>
      )}

      <Table>
        <THead>
          <TR>
            <TH>Level</TH>
            <TH>Lord</TH>
            <TH>From</TH>
            <TH>To</TH>
            <TH>Duration</TH>
          </TR>
        </THead>
        <TBody>
          {dasha.mahadashas.map((maha) => {
            const mahaKey = periodKey("", maha);
            const mahaOpen = openMaha === mahaKey;
            return (
              <React.Fragment key={mahaKey}>
                <PeriodRow
                  period={maha}
                  indent={0}
                  open={mahaOpen}
                  running={isRunning(maha)}
                  fmt={fmt}
                  onToggle={() => {
                    setOpenMaha(mahaOpen ? null : mahaKey);
                    setOpenAntar(null);
                    setOpenPratyantar(null);
                  }}
                />
                {mahaOpen &&
                  (maha.children ?? []).map((antar) => {
                    const antarKey = periodKey(mahaKey, antar);
                    const antarOpen = openAntar === antarKey;
                    return (
                      <React.Fragment key={antarKey}>
                        <PeriodRow
                          period={antar}
                          indent={1}
                          open={antarOpen}
                          running={isRunning(antar)}
                          fmt={fmt}
                          onToggle={() => {
                            setOpenAntar(antarOpen ? null : antarKey);
                            setOpenPratyantar(null);
                          }}
                        />
                        {antarOpen &&
                          subPeriods(antar).map((pratyantar) => {
                            const pKey = periodKey(antarKey, pratyantar);
                            const pOpen = openPratyantar === pKey;
                            return (
                              <React.Fragment key={pKey}>
                                <PeriodRow
                                  period={pratyantar}
                                  indent={2}
                                  open={pOpen}
                                  running={isRunning(pratyantar)}
                                  fmt={fmt}
                                  onToggle={() => setOpenPratyantar(pOpen ? null : pKey)}
                                />
                                {pOpen &&
                                  subPeriods(pratyantar).map((sookshma) => (
                                    <PeriodRow
                                      key={periodKey(pKey, sookshma)}
                                      period={sookshma}
                                      indent={3}
                                      running={isRunning(sookshma)}
                                      fmt={fmt}
                                    />
                                  ))}
                              </React.Fragment>
                            );
                          })}
                      </React.Fragment>
                    );
                  })}
              </React.Fragment>
            );
          })}
        </TBody>
      </Table>

      <details className="rounded-lg border border-neutral-200 bg-white p-3 text-xs text-neutral-600">
        <summary className="cursor-pointer font-medium text-neutral-800">Method</summary>
        <p className="mt-2">{dasha.system}</p>
        <ul className="mt-2 list-disc space-y-1 pl-4">
          {dasha.notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}

function PeriodRow({
  period,
  indent,
  open,
  running,
  fmt,
  onToggle,
}: {
  period: DashaPeriod;
  indent: number;
  open?: boolean;
  running: boolean;
  fmt: (iso: string) => string;
  onToggle?: () => void;
}) {
  const years = period.durationDays / 365.25;
  return (
    <TR
      className={`${onToggle ? "cursor-pointer" : ""} ${running ? "bg-primary-50/60" : indent > 0 ? "bg-neutral-50/50" : ""}`}
      onClick={onToggle}
    >
      <TD className="text-xs text-neutral-500">
        <span style={{ paddingLeft: indent * 14 }}>
          {onToggle && <span className="mr-1 inline-block w-3 text-neutral-400">{open ? "▾" : "▸"}</span>}
          {period.levelName}
        </span>
      </TD>
      <TD className={`font-medium ${running ? "text-primary-900" : "text-neutral-900"}`}>
        {period.lord}
        {running && (
          <Badge variant="ok" className="ml-2">
            running
          </Badge>
        )}
      </TD>
      <TD className="whitespace-nowrap text-xs">{fmt(period.startUtc)}</TD>
      <TD className="whitespace-nowrap text-xs">{fmt(period.endUtc)}</TD>
      <TD className="text-xs text-neutral-500">
        {years >= 1 ? `${years.toFixed(2)} y` : `${period.durationDays.toFixed(1)} d`}
      </TD>
    </TR>
  );
}
