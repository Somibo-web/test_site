import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { formatDms } from "@/lib/astrology/rashi";
import type { CuspInfo } from "@/types/astrology";

/** The 12 Placidus cusp longitudes — shared reference table for the Cuspal and Bhava Chalit tabs. */
export function CuspTable({ cusps, method }: { cusps: CuspInfo[]; method: string }) {
  return (
    <div className="space-y-2">
      <p className="text-xs text-neutral-500">{method}</p>
      <Table>
        <THead>
          <TR>
            <TH>Cusp</TH>
            <TH>Sidereal Longitude</TH>
            <TH>Rashi</TH>
            <TH>Degree</TH>
          </TR>
        </THead>
        <TBody>
          {cusps.map((c) => (
            <TR key={c.house}>
              <TD className="font-medium text-neutral-900">{c.house}</TD>
              <TD>{c.siderealLongitude.toFixed(4)}°</TD>
              <TD>{c.rashi}</TD>
              <TD>{formatDms(c.degree, c.minute, c.second)}</TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </div>
  );
}
