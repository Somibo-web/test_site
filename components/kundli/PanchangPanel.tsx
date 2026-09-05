"use client";
import * as React from "react";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { isoToDisplayDate } from "@/lib/format/date";
import type { PanchangResult } from "@/types/astrology";

/**
 * Panchang for the birth moment. Everything shown is server-computed (see
 * lib/astrology/panchangTimes.ts) — this component formats, it never
 * derives an anga or a time of its own.
 */
export function PanchangPanel({ panchang }: { panchang: PanchangResult }) {
  const angas: Array<{ limb: string; value: string; detail: string; span: { startLocal: string | null; endLocal: string | null } }> = [
    {
      limb: "Vara (weekday)",
      value: `${panchang.vara.sanskrit} — ${panchang.vara.name}`,
      detail: `Lord: ${panchang.vara.lord}. The Vedic day runs sunrise to sunrise.`,
      span: { startLocal: null, endLocal: null },
    },
    {
      limb: "Tithi",
      value: panchang.tithi.value.name,
      detail: `#${panchang.tithi.value.index} of 30 · ${panchang.tithi.value.percentComplete.toFixed(1)}% elapsed · elongation ${panchang.tithi.value.elongation.toFixed(4)}°`,
      span: panchang.tithi,
    },
    {
      limb: "Nakshatra",
      value: `${panchang.nakshatra.value.name} — pada ${panchang.nakshatra.value.pada}`,
      detail: `#${panchang.nakshatra.value.index} of 27 · ${panchang.nakshatra.value.degreeInNakshatra.toFixed(4)}° into it`,
      span: panchang.nakshatra,
    },
    {
      limb: "Yoga",
      value: panchang.yoga.value.name,
      detail: `#${panchang.yoga.value.index} of 27 · Sun+Moon = ${panchang.yoga.value.sum.toFixed(4)}°`,
      span: panchang.yoga,
    },
    {
      limb: "Karana",
      value: panchang.karana.value.name,
      detail: `#${panchang.karana.value.index} of 60 · ${panchang.karana.value.type} · ${panchang.karana.value.percentComplete.toFixed(1)}% elapsed`,
      span: panchang.karana,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-600">
        <Badge>{isoToDisplayDate(panchang.localDate)}</Badge>
        <Badge variant="muted">{panchang.timezone}</Badge>
        <Badge variant="muted">{panchang.paksha} Paksha</Badge>
        <Badge variant="muted">{panchang.solarMonth}</Badge>
        <Badge variant="muted">{panchang.ritu}</Badge>
        <Badge variant="muted">{panchang.ayana}</Badge>
        <Badge variant="muted">Moon in {panchang.moonRashi}</Badge>
      </div>

      {panchang.beforeSunrise && (
        <Alert variant="warn" className="text-xs">
          This moment falls before the day&apos;s sunrise, so the vara shown is the <b>previous</b> weekday&apos;s —
          the Vedic day begins at sunrise, not midnight.
        </Alert>
      )}

      <Table>
        <THead>
          <TR>
            <TH>Anga</TH>
            <TH>Value</TH>
            <TH>Began (local)</TH>
            <TH>Ends (local)</TH>
            <TH>Detail</TH>
          </TR>
        </THead>
        <TBody>
          {angas.map((a) => (
            <TR key={a.limb}>
              <TD className="font-medium text-neutral-900">{a.limb}</TD>
              <TD className="font-semibold text-primary-900">{a.value}</TD>
              <TD className="whitespace-nowrap text-xs">{a.span.startLocal ?? "—"}</TD>
              <TD className="whitespace-nowrap text-xs">{a.span.endLocal ?? "—"}</TD>
              <TD className="text-xs text-neutral-500">{a.detail}</TD>
            </TR>
          ))}
        </TBody>
      </Table>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Fact label="Sunrise" value={panchang.sunriseLocal} />
        <Fact label="Sunset" value={panchang.sunsetLocal} />
        <Fact label="Day length" value={panchang.dayLengthHours != null ? `${panchang.dayLengthHours.toFixed(2)} h` : null} />
        <Fact label="Moonrise" value={panchang.moonriseLocal} />
        <Fact label="Moonset" value={panchang.moonsetLocal} />
      </div>

      {panchang.windows.length > 0 && (
        <Table>
          <THead>
            <TR>
              <TH>Period</TH>
              <TH>From (local)</TH>
              <TH>To (local)</TH>
              <TH>Basis</TH>
            </TR>
          </THead>
          <TBody>
            {panchang.windows.map((w) => (
              <TR key={w.name}>
                <TD className="font-medium text-neutral-900">
                  {w.name}{" "}
                  <Badge variant={w.name === "Abhijit Muhurta" ? "ok" : "warn"}>
                    {w.name === "Abhijit Muhurta" ? "auspicious" : "avoid"}
                  </Badge>
                </TD>
                <TD className="whitespace-nowrap">{w.startLocal}</TD>
                <TD className="whitespace-nowrap">{w.endLocal}</TD>
                <TD className="text-xs text-neutral-500">{w.note}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}

      <details className="rounded-lg border border-neutral-200 bg-white p-3 text-xs text-neutral-600">
        <summary className="cursor-pointer font-medium text-neutral-800">Method &amp; source longitudes</summary>
        <p className="mt-2">{panchang.method}</p>
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
          <Pair k="Sun (tropical)" v={`${panchang.sourceLongitudes.sunTropical.toFixed(6)}°`} />
          <Pair k="Sun (sidereal)" v={`${panchang.sourceLongitudes.sunSidereal.toFixed(6)}°`} />
          <Pair k="Moon (tropical)" v={`${panchang.sourceLongitudes.moonTropical.toFixed(6)}°`} />
          <Pair k="Moon (sidereal)" v={`${panchang.sourceLongitudes.moonSidereal.toFixed(6)}°`} />
          <Pair k="Ayanamsa" v={`${panchang.sourceLongitudes.ayanamsa.toFixed(6)}°`} />
        </dl>
        <p className="mt-2">{panchang.sourceLongitudes.source}</p>
        <ul className="mt-2 list-disc space-y-1 pl-4">
          {panchang.notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-3">
      <div className="text-[11px] uppercase tracking-wide text-neutral-400">{label}</div>
      <div className="mt-0.5 text-sm font-semibold text-neutral-900">{value ?? "—"}</div>
    </div>
  );
}

function Pair({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-neutral-400">{k}</dt>
      <dd className="font-mono text-neutral-800">{v}</dd>
    </div>
  );
}
