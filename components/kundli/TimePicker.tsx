"use client";
import * as React from "react";
import { Clock } from "lucide-react";
import { parseTimeInput } from "@/lib/format/time";
import { usePopoverPosition } from "@/components/kundli/popoverPosition";

// px — must match the panel's `width` style / column-list heights below;
// see CalendarPicker.tsx for why this is measured against the trigger
// button rather than the (possibly much narrower) field around it.
const PANEL_WIDTH = 160;
const PANEL_HEIGHT = 180;

/**
 * The clock-icon helper attached to TimeField. A convenience for FILLING
 * the field by clicking hour/minute/second instead of typing — TimeField's
 * text input remains the source of truth and works with or without this.
 * Every click calls the same `onChange("HH:mm:ss")` a valid typed time
 * would.
 */
export function TimePicker({
  value,
  onChange,
}: {
  /** "HH:mm:ss", possibly invalid/incomplete while the user is typing. */
  value: string;
  onChange: (time: string) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const pos = usePopoverPosition(open, buttonRef, { width: PANEL_WIDTH, height: PANEL_HEIGHT });

  const parsed = parseTimeInput(value);
  const [h, m, s] = parsed ? parsed.split(":").map(Number) : [0, 0, 0];

  React.useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function set(part: "h" | "m" | "s", n: number) {
    const next = { h, m, s, [part]: n };
    onChange(
      `${String(next.h).padStart(2, "0")}:${String(next.m).padStart(2, "0")}:${String(next.s).padStart(2, "0")}`
    );
  }

  return (
    <div ref={containerRef}>
      <button
        ref={buttonRef}
        type="button"
        aria-label="Open time picker"
        onClick={() => setOpen((o) => !o)}
        className="flex h-6 w-6 items-center justify-center rounded text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
      >
        <Clock className="h-4 w-4" />
      </button>

      {open && pos && (
        <div
          style={{ position: "fixed", top: pos.top, left: pos.left, width: PANEL_WIDTH }}
          className="z-20 flex gap-1 rounded-lg border border-neutral-200 bg-white p-2 shadow-lg"
        >
          <TimeColumn label="HH" count={24} selected={h} onSelect={(n) => set("h", n)} />
          <TimeColumn label="mm" count={60} selected={m} onSelect={(n) => set("m", n)} />
          <TimeColumn label="ss" count={60} selected={s} onSelect={(n) => set("s", n)} />
        </div>
      )}
    </div>
  );
}

function TimeColumn({
  label,
  count,
  selected,
  onSelect,
}: {
  label: string;
  count: number;
  selected: number;
  onSelect: (n: number) => void;
}) {
  const listRef = React.useRef<HTMLDivElement>(null);
  const selectedRef = React.useRef<HTMLButtonElement>(null);

  // Scroll the selected value into view whenever the column opens/changes,
  // rather than always resetting to the top of a 24- or 60-row list.
  React.useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: "center" });
  }, []);

  return (
    <div className="flex-1">
      <div className="pb-1 text-center text-[10px] font-medium text-neutral-400">{label}</div>
      <div ref={listRef} className="h-32 overflow-y-auto rounded border border-neutral-100">
        {Array.from({ length: count }, (_, n) => n).map((n) => (
          <button
            key={n}
            ref={n === selected ? selectedRef : undefined}
            type="button"
            onClick={() => onSelect(n)}
            className={`block w-full py-1 text-center text-xs ${
              n === selected ? "bg-primary-900 font-semibold text-white" : "text-neutral-700 hover:bg-neutral-100"
            }`}
          >
            {String(n).padStart(2, "0")}
          </button>
        ))}
      </div>
    </div>
  );
}
