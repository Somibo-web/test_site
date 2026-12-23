import { describe, expect, it } from "vitest";
import { parseObserverEcliptic } from "@/lib/jpl/horizons";

const block = (line: string) => `header\n$$SOE\n ${line}\n$$EOE\nfooter`;

describe("parseObserverEcliptic", () => {
  it("reads a geocentric row", () => {
    expect(parseObserverEcliptic(block("1985-Dec-31 22:36     193.1517213 -21.1514326"))).toMatchObject({
      obsEcLon: 193.1517213,
      obsEcLat: -21.1514326,
    });
  });

  // With an observer site Horizons adds Sun/Moon presence markers.
  it.each(["m", "*", "*m", "Cm", "Nm", "A", " t"])("reads a topocentric row with marker %j", (marker) => {
    expect(parseObserverEcliptic(block(`1985-Dec-31 22:36 ${marker}  70.4299410  -5.0731622`))).toEqual({
      obsEcLon: 70.429941,
      obsEcLat: -5.0731622,
      utcTime: "1985-Dec-31 22:36",
    });
  });

  it("rejects a row without two numbers", () => {
    expect(parseObserverEcliptic(block("1985-Dec-31 22:36  m  n.a.  n.a."))).toBeNull();
  });
});
