"use client";
import * as React from "react";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import type { KundliCalculationResult, PlanetResult } from "@/types/astrology";

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = React.useState(false);
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => {
        navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      {copied ? "Copied" : "Copy"}
    </Button>
  );
}

export function JplDebugPanel({ result }: { result: KundliCalculationResult }) {
  const withResponses = result.planets.filter((p) => p.jplRequestUrl || p.jplRawResponse);

  return (
    <div className="space-y-4">
      <div>
        <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">
          Live ephemeris requests ({result.jplRequests.length})
        </div>
        <ul className="space-y-1 text-xs text-neutral-600">
          {result.jplRequests.map((r, i) => (
            <li key={i} className="break-all font-mono">
              [{r.ephemType}] {r.target}: {r.url}
            </li>
          ))}
          {result.jplRequests.length === 0 && <li>No live ephemeris requests were made — every object in this chart was computed locally.</li>}
        </ul>
      </div>

      <Accordion type="single" collapsible>
        {withResponses.map((p: PlanetResult) => (
          <AccordionItem key={p.name} value={p.name}>
            <AccordionTrigger>{p.label ? `${p.label} · ${p.name}` : p.name} — raw response</AccordionTrigger>
            <AccordionContent>
              <div className="space-y-2">
                {p.jplRequestUrl && (
                  <div className="break-all rounded bg-neutral-50 p-2 font-mono text-[11px] text-neutral-600">
                    {p.jplRequestUrl}
                  </div>
                )}
                {p.jplRawResponse && (
                  <div className="relative">
                    <div className="absolute right-2 top-2">
                      <CopyButton text={p.jplRawResponse} />
                    </div>
                    <pre className="max-h-64 overflow-auto rounded bg-neutral-950 p-3 pt-12 text-[11px] leading-relaxed text-neutral-100">
                      {p.jplRawResponse}
                    </pre>
                  </div>
                )}
              </div>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}
