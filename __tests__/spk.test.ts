import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openSpk, type Spk } from "@/lib/astronomy/spk";

const FILE = path.resolve(__dirname, "../data/de440s.bsp");

describe("DE440s reader", () => {
  let spk: Spk;
  let scratch: string;

  beforeAll(() => {
    spk = openSpk(FILE);
    scratch = mkdtempSync(path.join(tmpdir(), "spk-"));
  });
  afterAll(() => rmSync(scratch, { recursive: true, force: true }));

  it("places Earth about 1 AU from the Sun at J2000", () => {
    const e = spk.state(399, 0).position, s = spk.state(10, 0).position;
    const au = Math.hypot(e[0] - s[0], e[1] - s[1], e[2] - s[2]) / 149597870.7;
    expect(au).toBeCloseTo(0.98333, 4);
  });

  it("has a velocity that matches the position change", () => {
    const a = spk.state(301, -30).position, b = spk.state(301, 30).position;
    expect(spk.state(301, 0).velocity[0]).toBeCloseTo((b[0] - a[0]) / 60, 6);
  });

  it("reads every supported target", () => {
    for (const target of [1, 2, 4, 5, 6, 7, 8, 9, 10, 199, 299, 301, 399]) {
      const { position, velocity } = spk.state(target, 0);
      expect([...position, ...velocity].every(Number.isFinite)).toBe(true);
    }
  });

  it("covers the file's first and last instants, and nothing beyond", () => {
    const first = -4734072000, last = 4735368000; // 1849-12-26 and 2150-01-22 TDB
    for (const et of [first, last]) {
      expect(spk.state(301, et).position.every(Number.isFinite)).toBe(true);
    }
    expect(() => spk.state(301, first - 1)).toThrow(/date not supported.*1850 to 2150/i);
    expect(() => spk.state(301, last + 1)).toThrow(/date not supported/i);
  });

  it("rejects dates outside the file", () => {
    expect(() => spk.state(10, 200 * 365.25 * 86400)).toThrow(/date not supported/i);
    expect(() => spk.state(10, -200 * 365.25 * 86400)).toThrow(/date not supported/i);
    expect(() => spk.state(10, Number.NaN)).toThrow(/date not supported/i);
  });

  it("rejects a target that is not in the file", () => {
    expect(() => spk.state(2060, 0)).toThrow(/target 2060/i);
  });

  it("names the file and the fix when it is missing", () => {
    expect(() => openSpk("data/none.bsp")).toThrow(/none\.bsp[\s\S]*fetch-de440s/);
  });

  it("names the file and the fix when it is half downloaded", () => {
    const half = path.join(scratch, "half.bsp");
    const whole = readFileSync(FILE);
    writeFileSync(half, whole.subarray(0, whole.length / 2));
    expect(() => openSpk(half)).toThrow(/half\.bsp[\s\S]*fetch-de440s/);
  });

  it("names the file and the fix when it is not an SPK file", () => {
    const wrong = path.join(scratch, "wrong.bsp");
    writeFileSync(wrong, "<html>404 Not Found</html>");
    expect(() => openSpk(wrong)).toThrow(/wrong\.bsp[\s\S]*fetch-de440s/);
  });
});
