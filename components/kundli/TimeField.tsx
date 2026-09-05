"use client";
import * as React from "react";
import { Input } from "@/components/ui/input";
import { TimePicker } from "@/components/kundli/TimePicker";
import { parseTimeInput, formatTimeValue, DISPLAY_TIME_HINT } from "@/lib/format/time";

/**
 * A 24-hour time field (`hh:mm:ss`) that reads the same for every visitor,
 * whatever their browser locale — see lib/format/time.ts for why a native
 * `<input type="time">` does not. A clock-icon button (TimePicker) fills
 * the same field by clicking instead of typing; typing remains the primary
 * path and works identically with or without it.
 *
 * Mirrors DateField: the typed text is local state so a half-finished time
 * ("04:0") neither propagates nor gets rewritten under the caret, `onChange`
 * fires only on a valid time, and the incoming value is adopted only when it
 * is genuinely different from what is already typed — otherwise the parent's
 * echo of the just-typed value would reformat the field mid-keystroke.
 */
export function TimeField({
  value,
  onChange,
  id,
  className,
}: {
  /** "HH:mm:ss". */
  value: string;
  /** Called with a normalized "HH:mm:ss" only. */
  onChange: (time: string) => void;
  id?: string;
  className?: string;
}) {
  const [text, setText] = React.useState(() => formatTimeValue(value));

  const [lastValue, setLastValue] = React.useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    if (parseTimeInput(text) !== value) setText(formatTimeValue(value));
  }

  const parsed = parseTimeInput(text);
  const invalid = text.trim().length > 0 && parsed === null;

  return (
    <div className="space-y-1">
      <div className="relative">
        <Input
          id={id}
          className={`pr-8 ${className ?? ""}`}
          inputMode="numeric"
          placeholder={DISPLAY_TIME_HINT}
          aria-invalid={invalid || undefined}
          value={text}
          onChange={(e) => {
            const next = e.target.value;
            setText(next);
            const time = parseTimeInput(next);
            if (time) onChange(time);
          }}
          onBlur={() => {
            // Normalize "4:6" to "04:06:00" on the way out; leave unparseable
            // text alone so it can be corrected rather than silently discarded.
            if (parsed) setText(parsed);
          }}
        />
        <div className="absolute inset-y-0 right-1 flex items-center">
          <TimePicker
            value={parsed ?? "00:00:00"}
            onChange={(time) => {
              setText(time);
              onChange(time);
            }}
          />
        </div>
      </div>
      {invalid && (
        <p className="text-[11px] text-afflicted">Enter the time as {DISPLAY_TIME_HINT}, 24-hour.</p>
      )}
    </div>
  );
}
