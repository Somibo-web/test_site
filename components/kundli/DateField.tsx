"use client";
import * as React from "react";
import { Input } from "@/components/ui/input";
import { CalendarPicker } from "@/components/kundli/CalendarPicker";
import { displayDateToIso, isoToDisplayDate, DISPLAY_DATE_HINT } from "@/lib/format/date";

/**
 * A date field that is always day-first (dd-mm-yyyy) on screen, whatever
 * the browser's locale, while the value it reports is always ISO
 * "yyyy-MM-dd" — see lib/format/date.ts for why a native `<input
 * type="date">` cannot do this. A calendar-icon button (CalendarPicker)
 * fills the same field by clicking instead of typing; typing remains the
 * primary path and works identically with or without it.
 *
 * The typed text is held locally so a half-finished date ("01-0") does not
 * propagate upward or get rewritten under the user's cursor; `onChange`
 * fires only once the text parses to a real calendar date. If the ISO value
 * is changed from outside (the "Use Current Time" / "Now" buttons, or a
 * calendar click), the displayed text resyncs to it.
 */
export function DateField({
  value,
  onChange,
  id,
  className,
}: {
  /** ISO "yyyy-MM-dd". */
  value: string;
  /** Called with a valid ISO "yyyy-MM-dd" only. */
  onChange: (isoDate: string) => void;
  id?: string;
  className?: string;
}) {
  const [text, setText] = React.useState(() => isoToDisplayDate(value));

  // Resync when the ISO value changes from outside this component (the "Use
  // Current Time" / "Now" buttons, or a CalendarPicker click). React's
  // documented way to adjust state when a prop changes — compared during
  // render, not in an effect, so there is no extra render pass and no flash
  // of the stale date.
  //
  // The second condition is what keeps typing usable. Every accepted
  // keystroke calls onChange, so the parent immediately echoes the same date
  // back as a new `value`; rewriting the text on that echo reformatted the
  // field mid-word ("1-1-1986" became "01-01-1986" under the caret, which
  // then jumped to the end). Only adopt the incoming value when it is
  // genuinely a DIFFERENT date from the one already typed.
  const [lastValue, setLastValue] = React.useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    if (displayDateToIso(text) !== value) setText(isoToDisplayDate(value));
  }

  const parsed = displayDateToIso(text);
  const invalid = text.trim().length > 0 && parsed === null;

  return (
    <div className="space-y-1">
      <div className="relative">
        <Input
          id={id}
          className={`pr-8 ${className ?? ""}`}
          inputMode="numeric"
          placeholder={DISPLAY_DATE_HINT}
          aria-invalid={invalid || undefined}
          value={text}
          onChange={(e) => {
            const next = e.target.value;
            setText(next);
            const iso = displayDateToIso(next);
            if (iso) onChange(iso);
          }}
          onBlur={() => {
            // Normalize "1-1-1986" to "01-01-1986" once the user leaves the
            // field; leave unparseable text alone so it can be corrected.
            if (parsed) setText(isoToDisplayDate(parsed));
          }}
        />
        <div className="absolute inset-y-0 right-1 flex items-center">
          <CalendarPicker
            value={parsed ?? ""}
            onChange={(iso) => {
              setText(isoToDisplayDate(iso));
              onChange(iso);
            }}
          />
        </div>
      </div>
      {invalid && <p className="text-[11px] text-afflicted">Enter the date as {DISPLAY_DATE_HINT}.</p>}
    </div>
  );
}
