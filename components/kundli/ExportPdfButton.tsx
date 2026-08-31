"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { KundliChart } from "@/components/kundli/KundliChart";
import { formatDms } from "@/lib/astrology/rashi";
import type { KundliCalculationResult } from "@/types/astrology";

/**
 * PDF export — client-side only, no server round-trip. Renders all four
 * charts (Rashi/Cuspal/Bhava Chalit/Navamsa) off-screen so every chart is
 * captured regardless of which one the on-screen toggle currently shows,
 * rasterizes each with html2canvas, and lays out the rest (birth info,
 * cusp table, full planetary positions table — every degree/minute/second
 * value already on screen) as real PDF text via jspdf-autotable, not a
 * screenshot, so the numbers stay crisp and copyable.
 *
 * jsPDF/html2canvas are dynamically imported inside the click handler so
 * they never enter the initial page bundle for users who never export.
 */
export function ExportPdfButton({ result }: { result: KundliCalculationResult }) {
  const [exporting, setExporting] = React.useState(false);
  const rashiRef = React.useRef<HTMLDivElement>(null);
  const cuspalRef = React.useRef<HTMLDivElement>(null);
  const bhavaRef = React.useRef<HTMLDivElement>(null);
  const navamsaRef = React.useRef<HTMLDivElement>(null);

  async function handleExport() {
    setExporting(true);
    try {
      const [{ default: jsPDF }, html2canvas] = await Promise.all([
        import("jspdf"),
        import("html2canvas").then((m) => m.default),
      ]);
      await import("jspdf-autotable");

      const doc = new jsPDF({ unit: "pt", format: "a4" });
      const pageWidth = doc.internal.pageSize.getWidth();
      const margin = 36;
      let y = margin;

      doc.setFontSize(16);
      doc.setFont("helvetica", "bold");
      doc.text("JPL Kundli Lab — Kundli Report", margin, y);
      y += 20;
      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(120);
      doc.text(`Generated ${new Date().toLocaleString()}`, margin, y);
      doc.setTextColor(0);
      y += 20;

      // --- Birth details / ascendant summary ---
      const { birthDetails, ascendant } = result;
      const moon = result.planets.find((p) => p.name === "Moon");
      const summaryRows: Array<[string, string]> = [
        ["Born", `${birthDetails.birthDate}, ${birthDetails.birthTime} (${birthDetails.timezone})`],
        ["Place", birthDetails.place || "—"],
        [
          "Coordinates",
          `${birthDetails.latitude.toFixed(4)}°${birthDetails.latitude >= 0 ? "N" : "S"}, ${Math.abs(birthDetails.longitude).toFixed(4)}°${birthDetails.longitude >= 0 ? "E" : "W"}${birthDetails.elevation != null ? `, ${birthDetails.elevation}m` : ""}`,
        ],
        ["Calculation mode", birthDetails.calculationMode],
        ["Ayanamsa", `${result.ayanamsa.value.toFixed(4)}° — ${result.ayanamsa.method}`],
        ["Julian Day (UT)", result.julianDayUt != null ? result.julianDayUt.toFixed(6) : "—"],
        ["Lagna (Ascendant)", `${ascendant.rashi} ${formatDms(ascendant.degree, ascendant.minute, ascendant.second)} sidereal`],
        ["Lagna Nakshatra", `${ascendant.nakshatra} · Pada ${ascendant.pada}`],
        ["Lagna KP", `${ascendant.kpStarLord} / ${ascendant.kpSubLord} / ${ascendant.kpSubSubLord}`],
        ["Moon Nakshatra", moon ? `${moon.nakshatra} · Pada ${moon.pada}` : "—"],
        ["House system (cusps)", result.cuspMethod],
      ];

      autoTableSafe(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        theme: "plain",
        styles: { fontSize: 9, cellPadding: 2 },
        columnStyles: { 0: { fontStyle: "bold", cellWidth: 130 } },
        body: summaryRows,
      });
      y = lastAutoTableY(doc) + 16;

      // --- Charts, 2x2, captured from the off-screen staging refs ---
      const chartSpecs: Array<{ label: string; ref: React.RefObject<HTMLDivElement | null> }> = [
        { label: "Lagna Chart (D1 Rasi — Whole Sign)", ref: rashiRef },
        { label: "Cuspal Chart (Placidus)", ref: cuspalRef },
        { label: "Bhava Chalit Chart", ref: bhavaRef },
        { label: "Navamsa Chart (D9)", ref: navamsaRef },
      ];

      const cellW = (pageWidth - margin * 2 - 12) / 2;
      const cellImgSize = cellW - 8;
      let col = 0;
      let rowTopY = y;
      let rowMaxH = 0;

      for (const spec of chartSpecs) {
        const node = spec.ref.current;
        if (!node) continue;

        if (rowTopY + cellImgSize + 30 > doc.internal.pageSize.getHeight() - margin) {
          doc.addPage();
          rowTopY = margin;
          col = 0;
        }

        const canvas = await html2canvas(node, { scale: 2, backgroundColor: "#fffdf7" });
        const imgData = canvas.toDataURL("image/png");
        const x = margin + col * (cellW + 12);

        doc.setFontSize(9);
        doc.setFont("helvetica", "bold");
        doc.text(spec.label, x, rowTopY + 10);
        doc.addImage(imgData, "PNG", x, rowTopY + 16, cellImgSize, cellImgSize);

        rowMaxH = Math.max(rowMaxH, cellImgSize + 16);
        col++;
        if (col === 2) {
          col = 0;
          rowTopY += rowMaxH + 20;
          rowMaxH = 0;
        }
      }
      y = rowTopY + (col === 1 ? rowMaxH + 20 : 0);

      // --- Cusp table ---
      doc.addPage();
      y = margin;
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text("Placidus House Cusps", margin, y);
      y += 6;
      autoTableSafe(doc, {
        startY: y + 8,
        margin: { left: margin, right: margin },
        head: [["Cusp", "Sidereal Longitude", "Rashi", "Degree"]],
        body: result.cusps.map((c) => [
          String(c.house),
          `${c.siderealLongitude.toFixed(4)}°`,
          c.rashi,
          formatDms(c.degree, c.minute, c.second),
        ]),
        styles: { fontSize: 8 },
        headStyles: { fillColor: [46, 42, 92] },
      });
      y = lastAutoTableY(doc) + 20;

      // --- Full planetary positions table — every degree/minute/second value shown on screen ---
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text("Planetary Positions", margin, y);
      autoTableSafe(doc, {
        startY: y + 8,
        margin: { left: margin, right: margin },
        head: [
          [
            "Object",
            "Sidereal",
            "Rashi",
            "Degree",
            "WS House",
            "Cuspal",
            "Bhava",
            "Nakshatra (Pada)",
            "Star/Sub/SubSub",
            "Navamsa",
            "Motion",
            "Source",
          ],
        ],
        body: result.planets.map((p) => [
          p.label ? `${p.label} · ${p.name}` : p.name,
          `${p.siderealLongitude.toFixed(4)}°`,
          p.rashi,
          formatDms(p.degree, p.minute, p.second),
          p.house ?? "—",
          p.cuspalHouse ?? "—",
          p.bhavaChalitHouse ?? "—",
          `${p.nakshatra} (${p.pada})`,
          `${p.kpStarLord}/${p.kpSubLord}/${p.kpSubSubLord}`,
          p.navamsaRashi,
          p.motion,
          p.source,
        ]),
        styles: { fontSize: 6.5, cellPadding: 2 },
        headStyles: { fillColor: [46, 42, 92], fontSize: 6.5 },
        columnStyles: { 11: { cellWidth: 90 } },
      });
      y = lastAutoTableY(doc) + 16;

      if (result.warnings.length > 0) {
        if (y > doc.internal.pageSize.getHeight() - margin - 60) {
          doc.addPage();
          y = margin;
        }
        doc.setFontSize(11);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(150, 90, 0);
        doc.text("Warnings", margin, y);
        y += 14;
        doc.setFontSize(8);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(0);
        for (const w of result.warnings) {
          const lines = doc.splitTextToSize(`• ${w}`, pageWidth - margin * 2);
          doc.text(lines, margin, y);
          y += lines.length * 10 + 4;
        }
      }

      doc.setFontSize(7);
      doc.setTextColor(140);
      doc.text(
        "Technical validation tool — not a predictions/interpretation product. Generated by JPL Kundli Lab.",
        margin,
        doc.internal.pageSize.getHeight() - 18
      );

      doc.save(`kundli-${birthDetails.birthDate}-${(birthDetails.place || "chart").replace(/[^a-z0-9]+/gi, "-")}.pdf`);
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <Button variant="outline" onClick={handleExport} disabled={exporting}>
        {exporting ? "Building PDF…" : "Export PDF"}
      </Button>

      {/* Off-screen staging: renders all four charts regardless of which the
          on-screen toggle currently shows, so the PDF always has all four. */}
      <div style={{ position: "absolute", left: -99999, top: 0, width: 420, pointerEvents: "none" }} aria-hidden="true">
        <div ref={rashiRef} style={{ width: 400, background: "#fffdf7", padding: 8 }}>
          <KundliChart chart={result.chart} planets={result.planets} ascendant={result.ascendant} systemLabel="Whole Sign house" />
        </div>
        <div ref={cuspalRef} style={{ width: 400, background: "#fffdf7", padding: 8 }}>
          <KundliChart chart={result.cuspalChart} planets={result.planets} ascendant={result.ascendant} systemLabel="Cuspal (Placidus) house" />
        </div>
        <div ref={bhavaRef} style={{ width: 400, background: "#fffdf7", padding: 8 }}>
          <KundliChart chart={result.bhavaChalitChart} planets={result.planets} ascendant={result.ascendant} systemLabel="Bhava Chalit house" />
        </div>
        <div ref={navamsaRef} style={{ width: 400, background: "#fffdf7", padding: 8 }}>
          <KundliChart chart={result.navamsaChart} planets={result.planets} ascendant={result.ascendant} systemLabel="Navamsa house" />
        </div>
      </div>
    </>
  );
}

// jspdf-autotable augments the jsPDF prototype at import time rather than
// exporting clean types for the instance method — these two tiny helpers
// keep that untyped-plugin boundary in one place instead of scattering
// `as any` through the export logic above.
function autoTableSafe(doc: unknown, options: Record<string, unknown>): void {
  (doc as { autoTable: (o: Record<string, unknown>) => void }).autoTable(options);
}
function lastAutoTableY(doc: unknown): number {
  return (doc as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
}
