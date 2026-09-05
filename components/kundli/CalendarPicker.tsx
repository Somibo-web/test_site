"use client";
import * as React from "react";
import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addDays,
  addMonths,
  subMonths,
  setMonth,
  setYear,
  isSameDay,
  isSameMonth,
  format,
  parseISO,
  isValid,
} from "date-fns";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { displayDateToIso } from "@/lib/format/date";
import { usePopoverPosition } from "@/components/kundli/popoverPosition";

// px — PANEL_WIDTH matches the panel's `width` style below; PANEL_HEIGHT is
// a conservative estimate (header row + weekday row + 6 day rows + padding)
// used only to decide whether the panel fits below the trigger or must open
// above it — see usePopoverPosition.
const PANEL_WIDTH = 256;
const PANEL_HEIGHT = 300;

const WEEKDAY_HEADERS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// A birth date needs a wide back-range (this is a Kundali calculator, not a
// booking form); a small forward margin covers transit dates near "now".
const EARLIEST_YEAR = 1900;
const LATEST_YEAR = new Date().getFullYear() + 5;

/**
 * The calendar-icon helper attached to DateField. It is a convenience for
 * FILLING the field with a click — DateField's typed dd-mm-yyyy text input
 * remains the source of truth and works with or without this. Selecting a
 * day here calls the same `onChange(iso)` a valid typed date would, so
 * DateField never needs to know whether its value came from a keystroke or
 * a click here.
 */
export function CalendarPicker({
  value,
  onChange,
}: {
  /** ISO "yyyy-MM-dd", possibly invalid/incomplete while the user is typing. */
  value: string;
  onChange: (isoDate: string) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [viewDate, setViewDate] = React.useState<Date>(() => today());
  const containerRef = React.useRef<HTMLDivElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const pos = usePopoverPosition(open, buttonRef, { width: PANEL_WIDTH, height: PANEL_HEIGHT });

  const selected = parseValidIso(value);

  function openPicker() {
    setViewDate(selected ?? today());
    setOpen(true);
  }

  // Close on an outside click or Escape — the standard behavior for a
  // popover that has no backdrop of its own.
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

  const monthStart = startOfMonth(viewDate);
  const gridStart = startOfWeek(monthStart);
  const gridEnd = endOfWeek(endOfMonth(viewDate));
  const days: Date[] = [];
  for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) days.push(d);

  function pick(day: Date) {
    const iso = displayDateToIso(format(day, "dd-MM-yyyy"));
    if (iso) onChange(iso);
    setOpen(false);
  }

  return (
    <div ref={containerRef}>
      <button
        ref={buttonRef}
        type="button"
        aria-label="Open calendar"
        onClick={() => (open ? setOpen(false) : openPicker())}
        className="flex h-6 w-6 items-center justify-center rounded text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
      >
        <CalendarDays className="h-4 w-4" />
      </button>

      {open && pos && (
        <div
          style={{ position: "fixed", top: pos.top, left: pos.left, width: PANEL_WIDTH }}
          className="z-20 rounded-lg border border-neutral-200 bg-white p-2 shadow-lg"
        >
          <div className="mb-2 flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => setViewDate((d) => subMonths(d, 1))}
              className="flex h-6 w-6 items-center justify-center rounded text-neutral-500 hover:bg-neutral-100"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <select
              aria-label="Month"
              value={viewDate.getMonth()}
              onChange={(e) => setViewDate((d) => setMonth(d, Number(e.target.value)))}
              className="flex-1 rounded border border-neutral-200 bg-white px-1 py-0.5 text-xs"
            >
              {MONTH_NAMES.map((m, i) => (
                <option key={m} value={i}>
                  {m}
                </option>
              ))}
            </select>
            <select
              aria-label="Year"
              value={viewDate.getFullYear()}
              onChange={(e) => setViewDate((d) => setYear(d, Number(e.target.value)))}
              className="rounded border border-neutral-200 bg-white px-1 py-0.5 text-xs"
            >
              {yearRange().map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => setViewDate((d) => addMonths(d, 1))}
              className="flex h-6 w-6 items-center justify-center rounded text-neutral-500 hover:bg-neutral-100"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] font-medium text-neutral-400">
            {WEEKDAY_HEADERS.map((w) => (
              <div key={w} className="py-1">
                {w}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {days.map((day) => {
              const inMonth = isSameMonth(day, viewDate);
              const isSelected = selected != null && isSameDay(day, selected);
              const isToday = isSameDay(day, today());
              return (
                <button
                  key={day.toISOString()}
                  type="button"
                  onClick={() => pick(day)}
                  className={[
                    "rounded py-1 text-xs",
                    isSelected
                      ? "bg-primary-900 font-semibold text-white"
                      : isToday
                      ? "font-semibold text-primary-900 ring-1 ring-inset ring-primary-300"
                      : inMonth
                      ? "text-neutral-800 hover:bg-neutral-100"
                      : "text-neutral-300 hover:bg-neutral-50",
                  ].join(" ")}
                >
                  {day.getDate()}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function today(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function parseValidIso(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const d = parseISO(iso);
  return isValid(d) ? d : null;
}

function yearRange(): number[] {
  const years: number[] = [];
  for (let y = LATEST_YEAR; y >= EARLIEST_YEAR; y--) years.push(y);
  return years;
}
