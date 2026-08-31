import { describe, it, expect } from "vitest";
import { isoToDisplayDate, displayDateToIso, DISPLAY_DATE_PATTERN } from "@/lib/format/date";

describe("isoToDisplayDate", () => {
  it("renders an ISO date day-first", () => {
    expect(isoToDisplayDate("1986-01-01")).toBe("01-01-1986");
    expect(isoToDisplayDate("2026-08-31")).toBe("31-08-2026");
  });

  it("is unambiguous for a date that would read differently either way", () => {
    // 3 April, never 4 March.
    expect(isoToDisplayDate("2024-04-03")).toBe("03-04-2024");
  });

  it("leaves a non-ISO string alone rather than mangling it", () => {
    expect(isoToDisplayDate("")).toBe("");
    expect(isoToDisplayDate("not a date")).toBe("not a date");
    expect(isoToDisplayDate("01-01-1986")).toBe("01-01-1986");
  });
});

describe("displayDateToIso", () => {
  it("parses day-first text back to ISO", () => {
    expect(displayDateToIso("01-01-1986")).toBe("1986-01-01");
    expect(displayDateToIso("31-08-2026")).toBe("2026-08-31");
  });

  it("accepts the separators people actually type, and single digits", () => {
    expect(displayDateToIso("1/1/1986")).toBe("1986-01-01");
    expect(displayDateToIso("1.1.1986")).toBe("1986-01-01");
    expect(displayDateToIso("  9-3-2024  ")).toBe("2024-03-09");
  });

  it("rejects impossible dates instead of rolling them over", () => {
    expect(displayDateToIso("31-02-2024")).toBeNull();
    expect(displayDateToIso("00-01-2024")).toBeNull();
    expect(displayDateToIso("01-13-2024")).toBeNull();
    expect(displayDateToIso("32-01-2024")).toBeNull();
  });

  it("accepts 29 February only in a leap year", () => {
    expect(displayDateToIso("29-02-2024")).toBe("2024-02-29");
    expect(displayDateToIso("29-02-2023")).toBeNull();
  });

  it("rejects partial or malformed input", () => {
    expect(displayDateToIso("")).toBeNull();
    expect(displayDateToIso("01-0")).toBeNull();
    expect(displayDateToIso("1986-01-01")).toBeNull(); // ISO is not the input format
    expect(displayDateToIso("01-01-86")).toBeNull(); // two-digit years are ambiguous
  });

  it("round-trips with isoToDisplayDate", () => {
    for (const iso of ["1900-01-01", "1986-01-01", "2024-02-29", "2026-12-31"]) {
      expect(displayDateToIso(isoToDisplayDate(iso))).toBe(iso);
    }
  });
});

describe("DISPLAY_DATE_PATTERN", () => {
  it("is the day-first date-fns pattern the UI formats with", () => {
    expect(DISPLAY_DATE_PATTERN).toBe("dd-MM-yyyy");
  });
});
