"use client";
import * as React from "react";

export interface PopoverPos {
  top: number;
  left: number;
}

/**
 * Fixed-position coordinates for a small popover anchored under a trigger
 * button, clamped to stay fully inside the viewport on both axes.
 *
 * CalendarPicker and TimePicker used to position their panel with
 * `absolute right-0 top-full` relative to a wrapping `<div className=
 * "relative">` around the field's icon button. That wrapper's width is
 * whatever the surrounding layout gives the field — a birth-date field
 * sharing a `grid-cols-2` row with the time field is roughly 140px wide on
 * a phone. A 256px-wide calendar anchored `right-0` inside that 140px box
 * extends left past the box's own boundary and, on a narrow viewport, off
 * the left edge of the screen entirely — the box's width was never the
 * relevant measurement, the viewport's is. The same problem shows up
 * vertically for a field near the bottom of a phone's scrollable form: the
 * panel would render below the visible viewport entirely.
 *
 * `position: fixed`, computed from the trigger BUTTON's own bounding rect
 * (not its wrapper) and clamped against the actual viewport, is correct
 * regardless of how narrow the field or how short the visible area is. When
 * there isn't room below the trigger, the panel opens ABOVE it instead.
 */
export function usePopoverPosition(
  open: boolean,
  triggerRef: React.RefObject<HTMLElement | null>,
  panelSize: { width: number; height: number }
): PopoverPos | null {
  const [pos, setPos] = React.useState<PopoverPos | null>(null);
  const { width, height } = panelSize;

  React.useEffect(() => {
    if (!open) {
      // Not a value derivable during render: this only resets the position
      // computed by THIS SAME effect's own `place()` below on the previous
      // open. Measuring `getBoundingClientRect()` is unavoidably an effect
      // (the trigger's real, committed layout doesn't exist during render),
      // so the usual "compute it during render instead" fix for this lint
      // rule does not apply here.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPos(null);
      return;
    }

    function place() {
      const el = triggerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const edgeMargin = 8;

      const left = Math.min(
        Math.max(rect.right - width, edgeMargin),
        window.innerWidth - width - edgeMargin
      );

      const fitsBelow = rect.bottom + 4 + height <= window.innerHeight - edgeMargin;
      const top = fitsBelow
        ? rect.bottom + 4
        : Math.max(rect.top - height - 4, edgeMargin);

      setPos({ top, left });
    }

    place();
    // Recompute on resize/scroll rather than only at open time, so rotating
    // a phone or scrolling a long form doesn't leave the panel stranded
    // over its old position.
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, triggerRef, width, height]);

  return pos;
}
