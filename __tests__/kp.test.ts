import { describe, it, expect } from "vitest";
import { kpLordsFromSiderealLongitude } from "@/lib/astrology/kp";

describe("kpLordsFromSiderealLongitude", () => {
  it("gives Ketu as star lord for 0deg (start of Ashwini)", () => {
    const r = kpLordsFromSiderealLongitude(0);
    expect(r.starLord).toBe("Ketu");
    expect(r.subLord).toBe("Ketu"); // sub sequence restarts from the star lord
  });

  it("matches the previously-verified X result (Hasta, 169.490189 deg)", () => {
    const r = kpLordsFromSiderealLongitude(169.490189);
    expect(r.starLord).toBe("Moon");
    expect(r.subLord).toBe("Mercury");
    expect(r.subSubLord).toBe("Saturn");
  });

  it("matches the previously-verified Y result (Magha, 125.658308 deg)", () => {
    const r = kpLordsFromSiderealLongitude(125.658308);
    expect(r.starLord).toBe("Ketu");
    expect(r.subLord).toBe("Rahu");
    expect(r.subSubLord).toBe("Rahu");
  });

  it("matches the previously-verified Z result (Swati, 189.636255 deg)", () => {
    const r = kpLordsFromSiderealLongitude(189.636255);
    expect(r.starLord).toBe("Rahu");
    expect(r.subLord).toBe("Jupiter");
    expect(r.subSubLord).toBe("Venus");
  });

  it("sub-lord spans within one nakshatra sum back to the full nakshatra span", () => {
    // Sanity check on the proportional walk: sampling near the end of a
    // nakshatra should land on the final lord in the star-lord's sequence.
    const nakshatraSpan = 360 / 27;
    const nearEnd = nakshatraSpan - 0.001;
    const r = kpLordsFromSiderealLongitude(nearEnd);
    expect(r.starLord).toBe("Ketu"); // still within Ashwini
    expect(r.subLord).toBe("Mercury"); // last lord in the Ketu-starting rotation
  });
});
