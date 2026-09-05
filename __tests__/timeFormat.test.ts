import { describe, it, expect } from "vitest";
import { parseTimeInput, formatTimeValue, DISPLAY_TIME_HINT } from "@/lib/format/time";

describe("parseTimeInput", () => {
  it("normalizes to 24-hour HH:mm:ss", () => {
    expect(parseTimeInput("04:06:00")).toBe("04:06:00");
    expect(parseTimeInput("23:59:59")).toBe("23:59:59");
    expect(parseTimeInput("00:00:00")).toBe("00:00:00");
  });

  it("defaults seconds to 00 when only hours and minutes are given", () => {
    expect(parseTimeInput("04:06")).toBe("04:06:00");
    expect(parseTimeInput("14:30")).toBe("14:30:00");
  });

  it("pads single digits and accepts a dot separator", () => {
    expect(parseTimeInput("4:6")).toBe("04:06:00");
    expect(parseTimeInput("4.6.5")).toBe("04:06:05");
    expect(parseTimeInput("  9:5  ")).toBe("09:05:00");
  });

  it("keeps the exact second rather than rounding it away", () => {
    expect(parseTimeInput("04:06:37")).toBe("04:06:37");
  });

  it("rejects out-of-range values, including the 24:00 end-of-day marker", () => {
    expect(parseTimeInput("24:00:00")).toBeNull();
    expect(parseTimeInput("23:60")).toBeNull();
    expect(parseTimeInput("12:30:60")).toBeNull();
    expect(parseTimeInput("99:99")).toBeNull();
  });

  it("rejects partial or malformed input", () => {
    expect(parseTimeInput("")).toBeNull();
    expect(parseTimeInput("04:")).toBeNull();
    expect(parseTimeInput("04")).toBeNull();
    expect(parseTimeInput("4 06")).toBeNull();
    expect(parseTimeInput("04:06 PM")).toBeNull(); // 24-hour only, by design
  });

  it("is idempotent — a normalized value re-parses to itself", () => {
    for (const t of ["00:00:00", "04:06:00", "13:45:09", "23:59:59"]) {
      expect(parseTimeInput(parseTimeInput(t)!)).toBe(t);
    }
  });
});

describe("formatTimeValue", () => {
  it("normalizes what it can and passes through what it cannot", () => {
    expect(formatTimeValue("4:6")).toBe("04:06:00");
    expect(formatTimeValue("04:06:00")).toBe("04:06:00");
    expect(formatTimeValue("nonsense")).toBe("nonsense");
  });
});

describe("DISPLAY_TIME_HINT", () => {
  it("is the placeholder the field shows", () => {
    expect(DISPLAY_TIME_HINT).toBe("hh:mm:ss");
  });
});
