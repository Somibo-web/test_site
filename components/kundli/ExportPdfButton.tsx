"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { KundliChart } from "@/components/kundli/KundliChart";
import { formatDms } from "@/lib/astrology/rashi";
import { isoToDisplayDate, DISPLAY_DATE_PATTERN } from "@/lib/format/date";
import type { KundliCalculationResult } from "@/types/astrology";

/**
 * PDF export — client-side only, no server round-trip. Renders all four
 * charts (Rashi/Cuspal/Bhava Chalit/Navamsa) off-screen so every chart is
 * captured regardless of which one the on-screen toggle currently shows,
 * rasterizes each from its own SVG, and lays out the rest (birth info,
 * cusp table, full planetary positions table, Panchang, Vimshottari Dasha
 * and the complete Ashtakavarga including every Prastara matrix — every
 * degree/minute/second value already on screen) as real PDF text via
 * jspdf-autotable, not a screenshot, so the numbers stay crisp and
 * copyable.
 *
 * jsPDF is dynamically imported inside the click handler so it never enters
 * the initial page bundle for users who never export.
 *
 * TWO THINGS THAT MUST NOT REGRESS, both of which silently produced no file
 * at all before:
 *
 *  1. `applyPlugin(jsPDF)`. jspdf-autotable v5 installs its `doc.autoTable`
 *     method on import ONLY when it finds jsPDF on `window` — i.e. only for
 *     the UMD script build. Under a bundled ES import (this app) `window.jspdf`
 *     is never set, so importing the plugin for its side effect is not
 *     enough and every `doc.autoTable(...)` call throws. Applying the plugin
 *     explicitly to the imported class is the supported way to do this.
 *
 *  2. The charts are rasterized from their SVG, NOT with html2canvas.
 *     html2canvas 1.4.x parses computed CSS itself and throws on modern
 *     color functions; Tailwind 4's default palette is authored in oklch(),
 *     so any element with a Tailwind color class inside the captured node
 *     aborts the whole export. The chart is a self-contained SVG with
 *     hard-coded hex colors (see components/kundli/KundliChart.tsx), so
 *     serializing it and drawing it to a canvas is both immune to that and
 *     sharper — no CSS re-implementation in the middle.
 */

/** Viewbox size of the chart SVG — see KundliChart.tsx. */
const CHART_SIZE = 400;

/**
 * Rasterize the chart SVG inside `node` to a PNG data URL. Returns null if
 * the node holds no SVG, rather than an empty or fabricated image.
 */
async function rasterizeChartSvg(node: HTMLElement, scale = 3): Promise<string | null> {
  const svg = node.querySelector("svg");
  if (!svg) return null;

  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(CHART_SIZE));
  clone.setAttribute("height", String(CHART_SIZE));
  const serialized = new XMLSerializer().serializeToString(clone);
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialized)}`;

  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("The chart SVG could not be rendered to an image."));
    img.src = url;
  });

  const canvas = document.createElement("canvas");
  canvas.width = CHART_SIZE * scale;
  canvas.height = CHART_SIZE * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#fffdf7";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}

export function ExportPdfButton({ result }: { result: KundliCalculationResult }) {
  const [exporting, setExporting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const rashiRef = React.useRef<HTMLDivElement>(null);
  const cuspalRef = React.useRef<HTMLDivElement>(null);
  const bhavaRef = React.useRef<HTMLDivElement>(null);
  const navamsaRef = React.useRef<HTMLDivElement>(null);

  async function handleExport() {
    setExporting(true);
    setError(null);
    try {
      const [{ default: jsPDF }, { applyPlugin }, { format }] = await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
        import("date-fns"),
      ]);
      applyPlugin(jsPDF as unknown as Parameters<typeof applyPlugin>[0]);

      // No `encryption` option is ever passed here, deliberately: this PDF
      // is never password-protected. Setting real document metadata (rather
      // than leaving jsPDF's defaults) is what keeps stricter PDF viewers
      // from guessing at a missing Producer/Creator — unrelated to security,
      // just standards hygiene.
      const doc = new jsPDF({ unit: "pt", format: "a4" });
      doc.setProperties({
        title: `Kundali — ${result.birthDetails.place || result.birthDetails.birthDate}`,
        subject: "Kundali chart report",
        creator: "Kundali",
        author: "Kundali",
      });
      const pageWidth = doc.internal.pageSize.getWidth();
      const margin = 36;
      let y = margin;

      doc.setFontSize(16);
      doc.setFont("helvetica", "bold");
      doc.text("Kundali — Chart Report", margin, y);
      y += 20;
      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(120);
      doc.text(`Generated ${format(new Date(), `${DISPLAY_DATE_PATTERN} HH:mm:ss`)}`, margin, y);
      doc.setTextColor(0);
      y += 20;

      // --- Birth details / ascendant summary ---
      const { birthDetails, ascendant } = result;
      const moon = result.planets.find((p) => p.name === "Moon");
      const summaryRows: Array<[string, string]> = [
        ["Born", `${isoToDisplayDate(birthDetails.birthDate)}, ${birthDetails.birthTime} (${birthDetails.timezone})`],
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

        const imgData = await rasterizeChartSvg(node);
        if (!imgData) continue;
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

      // --- Panchang, Vimshottari Dasha, Ashtakavarga ---
      // Real PDF tables like the ones above, from the same result object the
      // on-screen panels read — nothing is recomputed for the export.
      const { panchang, dasha, ashtakavarga } = result;

      if (panchang) {
        doc.addPage();
        y = margin;
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(0);
        doc.text(`Panchang — ${isoToDisplayDate(panchang.localDate)} (${panchang.timezone})`, margin, y);
        autoTableSafe(doc, {
          startY: y + 8,
          margin: { left: margin, right: margin },
          head: [["Anga", "Value", "Began (local)", "Ends (local)"]],
          body: [
            ["Vara", `${panchang.vara.sanskrit} — ${panchang.vara.name} (lord ${panchang.vara.lord})`, "—", "—"],
            ["Tithi", panchang.tithi.value.name, panchang.tithi.startLocal ?? "—", panchang.tithi.endLocal ?? "—"],
            [
              "Nakshatra",
              `${panchang.nakshatra.value.name} · Pada ${panchang.nakshatra.value.pada}`,
              panchang.nakshatra.startLocal ?? "—",
              panchang.nakshatra.endLocal ?? "—",
            ],
            ["Yoga", panchang.yoga.value.name, panchang.yoga.startLocal ?? "—", panchang.yoga.endLocal ?? "—"],
            ["Karana", panchang.karana.value.name, panchang.karana.startLocal ?? "—", panchang.karana.endLocal ?? "—"],
          ],
          styles: { fontSize: 8 },
          headStyles: { fillColor: [46, 42, 92] },
        });
        y = lastAutoTableY(doc) + 12;

        autoTableSafe(doc, {
          startY: y,
          margin: { left: margin, right: margin },
          theme: "plain",
          styles: { fontSize: 8, cellPadding: 2 },
          columnStyles: { 0: { fontStyle: "bold", cellWidth: 110 }, 2: { fontStyle: "bold", cellWidth: 110 } },
          body: [
            ["Sunrise", panchang.sunriseLocal ?? "—", "Sunset", panchang.sunsetLocal ?? "—"],
            ["Moonrise", panchang.moonriseLocal ?? "—", "Moonset", panchang.moonsetLocal ?? "—"],
            ["Paksha", panchang.paksha, "Solar month", panchang.solarMonth],
            ["Ritu", panchang.ritu, "Ayana", panchang.ayana],
            ["Moon rashi", panchang.moonRashi, "Sun rashi", panchang.sunRashi],
          ],
        });
        y = lastAutoTableY(doc) + 12;

        if (panchang.windows.length > 0) {
          autoTableSafe(doc, {
            startY: y,
            margin: { left: margin, right: margin },
            head: [["Period", "From (local)", "To (local)", "Basis"]],
            body: panchang.windows.map((w) => [w.name, w.startLocal, w.endLocal, w.note]),
            styles: { fontSize: 7.5 },
            headStyles: { fillColor: [46, 42, 92] },
          });
          y = lastAutoTableY(doc) + 16;
        }
      }

      if (dasha) {
        doc.addPage();
        y = margin;
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.text("Vimshottari Dasha", margin, y);
        y += 14;
        doc.setFontSize(8);
        doc.setFont("helvetica", "normal");
        const balance = dasha.balanceAtBirth;
        doc.text(
          `Birth nakshatra ${dasha.moonNakshatra} (pada ${dasha.moonPada}) — ${dasha.birthDashaLord} mahadasha, balance at birth ${balance.years}y ${balance.months}m ${balance.days.toFixed(0)}d.`,
          margin,
          y
        );
        y += 6;

        const dashaDate = (iso: string) => isoToDisplayDate(iso.slice(0, 10));
        autoTableSafe(doc, {
          startY: y + 8,
          margin: { left: margin, right: margin },
          head: [["Mahadasha", "From (UTC)", "To (UTC)", "Antardashas (lord: start date, UTC)"]],
          body: dasha.mahadashas.map((m) => [
            m.lord,
            dashaDate(m.startUtc),
            dashaDate(m.endUtc),
            (m.children ?? []).map((a) => `${a.lord}: ${dashaDate(a.startUtc)}`).join("  ·  "),
          ]),
          styles: { fontSize: 7 },
          headStyles: { fillColor: [46, 42, 92] },
          columnStyles: { 3: { cellWidth: 260 } },
        });
        y = lastAutoTableY(doc) + 16;
      }

      if (ashtakavarga) {
        doc.addPage();
        y = margin;
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.text("Ashtakavarga", margin, y);

        const signShort = ashtakavarga.sarvashtakavarga
          .slice()
          .sort((a, b) => a.signIndex - b.signIndex)
          .map((c) => c.rashi.slice(0, 3));

        autoTableSafe(doc, {
          startY: y + 8,
          margin: { left: margin, right: margin },
          head: [["Planet", ...signShort, "Total"]],
          body: [
            ...ashtakavarga.bhinnashtakavarga.map((b) => [
              b.planet,
              ...b.bindusBySign.map(String),
              String(b.total),
            ]),
            [
              "Sarvashtakavarga",
              ...ashtakavarga.sarvashtakavarga
                .slice()
                .sort((a, b) => a.signIndex - b.signIndex)
                .map((c) => String(c.bindus)),
              String(ashtakavarga.sarvaTotal),
            ],
          ],
          styles: { fontSize: 7.5, halign: "center" },
          headStyles: { fillColor: [46, 42, 92], fontSize: 7.5 },
          columnStyles: { 0: { halign: "left", cellWidth: 90 } },
        });
        y = lastAutoTableY(doc) + 14;

        // Prastara — the 8 x 12 matrix for each of the seven planets, the
        // intermediate step the on-screen panel shows one planet at a time.
        for (const bav of ashtakavarga.bhinnashtakavarga) {
          if (y > doc.internal.pageSize.getHeight() - margin - 110) {
            doc.addPage();
            y = margin;
          }
          doc.setFontSize(9);
          doc.setFont("helvetica", "bold");
          doc.text(`Prastarashtakavarga — ${bav.planet}`, margin, y);
          autoTableSafe(doc, {
            startY: y + 6,
            margin: { left: margin, right: margin },
            head: [["From", "Sign", ...signShort, "Benefic houses"]],
            body: [
              ...bav.prastara.map((row) => [
                row.contributor,
                row.contributorRashi.slice(0, 3),
                ...row.bindus.map((b) => (b ? "1" : "")),
                row.beneficHouses.join(","),
              ]),
              ["Total", "", ...bav.bindusBySign.map(String), String(bav.total)],
            ],
            styles: { fontSize: 6.5, halign: "center", cellPadding: 1.5 },
            headStyles: { fillColor: [46, 42, 92], fontSize: 6.5 },
            columnStyles: { 0: { halign: "left" }, 14: { halign: "left", cellWidth: 78 } },
          });
          y = lastAutoTableY(doc) + 12;
        }
      }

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
        "Technical validation tool — not a predictions/interpretation product. Generated by Kundali.",
        margin,
        doc.internal.pageSize.getHeight() - 18
      );

      doc.save(`kundali-${isoToDisplayDate(birthDetails.birthDate)}-${(birthDetails.place || "chart").replace(/[^a-z0-9]+/gi, "-")}.pdf`);
    } catch (e) {
      // Without this the button simply flipped back to its idle label and no
      // file appeared, with the real reason only in the console.
      console.error("[ExportPdfButton] PDF export failed:", e);
      setError(e instanceof Error ? e.message : "The PDF could not be generated.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button variant="outline" onClick={handleExport} disabled={exporting}>
        {exporting ? "Building PDF…" : "Export PDF"}
      </Button>
      {error && <p className="max-w-xs text-right text-xs text-afflicted">PDF export failed: {error}</p>}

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
    </div>
  );
}

// applyPlugin() adds `autoTable` and `lastAutoTable` to the jsPDF prototype
// without publishing types for the instance members — these two tiny helpers
// keep that untyped-plugin boundary in one place instead of scattering
// `as any` through the export logic above.
function autoTableSafe(doc: unknown, options: Record<string, unknown>): void {
  (doc as { autoTable: (o: Record<string, unknown>) => void }).autoTable(options);
}
function lastAutoTableY(doc: unknown): number {
  return (doc as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
}
