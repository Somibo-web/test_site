import { describe, it, expect } from "vitest";
import { angularDifference } from "@/lib/astrology/coordinates";

describe("angularDifference", () => {
  it("handles the simple case", () => {
    expect(angularDifference(10, 20)).toBeCloseTo(10, 5);
  });
  it("handles the 0/360 wraparound correctly (not a naive subtraction)", () => {
    expect(angularDifference(1, 359)).toBeCloseTo(2, 5);
  });
  it("is symmetric", () => {
    expect(angularDifference(350, 10)).toBeCloseTo(angularDifference(10, 350), 5);
  });
  it("returns 0 for identical longitudes", () => {
    expect(angularDifference(123.456, 123.456)).toBeCloseTo(0, 5);
  });
  it("returns 180 for opposite longitudes", () => {
    expect(angularDifference(0, 180)).toBeCloseTo(180, 5);
  });
});
