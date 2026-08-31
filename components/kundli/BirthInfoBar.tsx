import { formatDms } from "@/lib/astrology/rashi";
import { isoToDisplayDate } from "@/lib/format/date";
import type { KundliCalculationResult } from "@/types/astrology";

/** Compact horizontal summary strip — the values this app actually computes, nothing invented. */
export function BirthInfoBar({ result }: { result: KundliCalculationResult }) {
  const { birthDetails, ascendant } = result;
  const moon = result.planets.find((p) => p.name === "Moon");

  const stats: Array<{ label: string; value: string }> = [
    { label: "Born", value: `${isoToDisplayDate(birthDetails.birthDate)}, ${birthDetails.birthTime}` },
    { label: "Place", value: birthDetails.place || "—" },
    {
      label: "Coordinates",
      value: `${birthDetails.latitude.toFixed(2)}°${birthDetails.latitude >= 0 ? "N" : "S"} ${Math.abs(birthDetails.longitude).toFixed(2)}°${birthDetails.longitude >= 0 ? "E" : "W"}`,
    },
    {
      label: "Ayanamsa",
      value: `${result.ayanamsa.method.startsWith("Krishnamurti") ? "Krishnamurti (KP)" : "Lahiri"} (${result.ayanamsa.value.toFixed(4)}°)`,
    },
    { label: "Houses", value: "Placidus (Cuspal / Bhava Chalit)" },
    { label: "Lagna", value: `${ascendant.rashi} ${formatDms(ascendant.degree, ascendant.minute, ascendant.second)}` },
    { label: "Moon", value: moon ? `${moon.nakshatra} · Pada ${moon.pada}` : "—" },
  ];

  return (
    <div className="flex flex-wrap gap-x-8 gap-y-3 rounded-lg border border-neutral-200 bg-white px-5 py-4">
      {stats.map((s) => (
        <div key={s.label}>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400">{s.label}</div>
          <div className="text-sm font-medium text-neutral-900">{s.value}</div>
        </div>
      ))}
    </div>
  );
}
