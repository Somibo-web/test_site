"use client";
import * as React from "react";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import type { PlanetResult, ValidationRow } from "@/types/astrology";
import { buildValidationRows, type GreenstoneInput } from "@/lib/validation/greenstone";

export function ValidationPanel({ planets }: { planets: PlanetResult[] }) {
  const [greenstone, setGreenstone] = React.useState<GreenstoneInput>({});

  const rows: ValidationRow[] = buildValidationRows(planets, greenstone);

  const setValue = (name: string, raw: string) => {
    const num = raw.trim() === "" ? null : Number(raw);
    setGreenstone((prev) => ({ ...prev, [name]: Number.isFinite(num) ? num : null }));
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-neutral-500">
        Enter Greenstone/Lobo sidereal longitudes (decimal degrees) to compare. Difference uses the minimum
        angular distance — it correctly handles the 0°/360° wraparound instead of a naive subtraction.
      </p>
      <Table>
        <THead>
          <TR>
            <TH>Object</TH>
            <TH>Greenstone (deg)</TH>
            <TH>Our Result (deg)</TH>
            <TH>Difference</TH>
            <TH>Verdict</TH>
          </TR>
        </THead>
        <TBody>
          {rows.map((r) => (
            <TR key={r.planet}>
              <TD className="font-medium text-neutral-900">{r.planet}</TD>
              <TD>
                <Input
                  className="h-8 w-28 text-xs"
                  placeholder="e.g. 256.545"
                  onChange={(e) => setValue(r.planet, e.target.value)}
                />
              </TD>
              <TD>{r.ourValue != null ? r.ourValue.toFixed(4) : "—"}</TD>
              <TD>{r.differenceDeg != null ? `${r.differenceDeg.toFixed(4)}°` : "—"}</TD>
              <TD>
                <Badge
                  variant={
                    r.verdict === "exact"
                      ? "ok"
                      : r.verdict === "small"
                      ? "warn"
                      : r.verdict === "large"
                      ? "bad"
                      : "muted"
                  }
                >
                  {r.verdict === "exact" && "Exact match"}
                  {r.verdict === "small" && "Small difference"}
                  {r.verdict === "large" && "Large difference"}
                  {r.verdict === "unavailable" && "No input"}
                </Badge>
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </div>
  );
}
