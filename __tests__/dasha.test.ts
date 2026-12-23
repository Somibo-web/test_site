import { describe, it, expect } from "vitest";
import {
  calculateVimshottariDasha,
  subPeriods,
  periodAt,
  periodKey,
  DASHA_SEQUENCE,
  VIMSHOTTARI_YEAR_DAYS,
  VIMSHOTTARI_TOTAL_YEARS,
} from "@/lib/astrology/dasha";

const BIRTH_UTC = "1986-01-01T02:00:00.000Z";
const DAY_MS = 86400000;

function days(aIso: string, bIso: string) {
  return (new Date(bIso).getTime() - new Date(aIso).getTime()) / DAY_MS;
}

describe("Vimshottari sequence", () => {
  it("has nine lords totalling 120 years", () => {
    expect(DASHA_SEQUENCE).toHaveLength(9);
    expect(DASHA_SEQUENCE.reduce((s, d) => s + d.years, 0)).toBe(VIMSHOTTARI_TOTAL_YEARS);
  });
});

describe("calculateVimshottariDasha", () => {
  it("picks the birth lord from the Moon's nakshatra (index mod 9)", () => {
    // 0° = start of Ashwini (index 0) -> Ketu; 13°20' = Bharani -> Venus.
    expect(calculateVimshottariDasha(0.0, BIRTH_UTC).birthDashaLord).toBe("Ketu");
    expect(calculateVimshottariDasha(14.0, BIRTH_UTC).birthDashaLord).toBe("Venus");
    // Magha is nakshatra index 9 -> 9 mod 9 = 0 -> Ketu again.
    expect(calculateVimshottariDasha(121.0, BIRTH_UTC).birthDashaLord).toBe("Ketu");
  });

  it("gives the full period as balance when the Moon is exactly at a nakshatra start", () => {
    const d = calculateVimshottariDasha(0.0, BIRTH_UTC);
    expect(d.elapsedFraction).toBeCloseTo(0, 12);
    expect(d.balanceAtBirth.totalDays).toBeCloseTo(7 * VIMSHOTTARI_YEAR_DAYS, 6);
    expect(d.cycleStartUtc).toBe(BIRTH_UTC); // nothing elapsed, so the cycle starts at birth
  });

  it("halves the balance when the Moon is halfway through its nakshatra", () => {
    const half = (13 + 20 / 60) / 2; // 6°40' into Ashwini
    const d = calculateVimshottariDasha(half, BIRTH_UTC);
    expect(d.elapsedFraction).toBeCloseTo(0.5, 6);
    expect(d.balanceAtBirth.totalDays).toBeCloseTo((7 * VIMSHOTTARI_YEAR_DAYS) / 2, 3);
    // The first mahadasha therefore began 3.5 Vimshottari years before birth.
    expect(days(d.cycleStartUtc, BIRTH_UTC)).toBeCloseTo((7 * VIMSHOTTARI_YEAR_DAYS) / 2, 3);
  });

  it("lays out nine contiguous mahadashas spanning 120 years", () => {
    const d = calculateVimshottariDasha(200.0, BIRTH_UTC);
    expect(d.mahadashas).toHaveLength(9);
    for (let i = 1; i < 9; i++) {
      expect(d.mahadashas[i].startUtc).toBe(d.mahadashas[i - 1].endUtc);
    }
    const span = days(d.mahadashas[0].startUtc, d.mahadashas[8].endUtc);
    expect(span).toBeCloseTo(VIMSHOTTARI_TOTAL_YEARS * VIMSHOTTARI_YEAR_DAYS, 3);
    expect(d.mahadashas[0].lord).toBe(d.birthDashaLord);
  });

  it("starts each mahadasha's antardasha cycle with its own lord and fills the parent exactly", () => {
    const d = calculateVimshottariDasha(200.0, BIRTH_UTC);
    for (const maha of d.mahadashas) {
      const antars = maha.children!;
      expect(antars).toHaveLength(9);
      expect(antars[0].lord).toBe(maha.lord);
      expect(antars[0].startUtc).toBe(maha.startUtc);
      expect(antars[8].endUtc).toBe(maha.endUtc);
      const sum = antars.reduce((s, a) => s + a.durationDays, 0);
      expect(sum).toBeCloseTo(maha.durationDays, 6);
    }
  });

  it("divides sub-periods in proportion to the lords' years", () => {
    const d = calculateVimshottariDasha(200.0, BIRTH_UTC);
    const maha = d.mahadashas[0];
    for (const antar of maha.children!) {
      const years = DASHA_SEQUENCE.find((x) => x.lord === antar.lord)!.years;
      expect(antar.durationDays).toBeCloseTo((years / 120) * maha.durationDays, 3);
    }
  });

  it("resolves a Maha/Antar/Pratyantar/Sookshma chain that all contain the reference moment", () => {
    const asOf = "2026-08-31T12:00:00.000Z";
    const d = calculateVimshottariDasha(200.0, BIRTH_UTC, asOf);
    expect(d.currentChain).toHaveLength(4);
    const t = new Date(asOf).getTime();
    for (const p of d.currentChain) {
      expect(new Date(p.startUtc).getTime()).toBeLessThanOrEqual(t);
      expect(new Date(p.endUtc).getTime()).toBeGreaterThan(t);
    }
    // Each level is nested inside the one above it.
    for (let i = 1; i < d.currentChain.length; i++) {
      expect(new Date(d.currentChain[i].startUtc).getTime()).toBeGreaterThanOrEqual(
        new Date(d.currentChain[i - 1].startUtc).getTime()
      );
      expect(new Date(d.currentChain[i].endUtc).getTime()).toBeLessThanOrEqual(
        new Date(d.currentChain[i - 1].endUtc).getTime()
      );
    }
  });

  it("places birth inside the first mahadasha, at exactly the elapsed portion", () => {
    const d = calculateVimshottariDasha(200.0, BIRTH_UTC, BIRTH_UTC);
    expect(periodAt(d.mahadashas, BIRTH_UTC)!.lord).toBe(d.birthDashaLord);
    const elapsed = days(d.mahadashas[0].startUtc, BIRTH_UTC);
    expect(elapsed / d.mahadashas[0].durationDays).toBeCloseTo(d.elapsedFraction, 9);
  });

  it("recurses to deeper levels through the same proportional rule", () => {
    const d = calculateVimshottariDasha(200.0, BIRTH_UTC);
    const antar = d.mahadashas[0].children![0];
    const pratyantar = subPeriods(antar);
    expect(pratyantar).toHaveLength(9);
    expect(pratyantar[0].levelName).toBe("Pratyantardasha");
    expect(pratyantar[0].startUtc).toBe(antar.startUtc);
    expect(pratyantar[8].endUtc).toBe(antar.endUtc);
    expect(subPeriods(pratyantar[0])[0].levelName).toBe("Sookshma Dasha");
  });
});

describe("periodKey", () => {
  // A live chart recalculates every 30 s, which moves every startUtc.
  it("stays the same for the same chain of lords when the birth moment moves", () => {
    const keys = (birth: string) => {
      const maha = calculateVimshottariDasha(100, birth).mahadashas[2];
      const antar = maha.children![3];
      const mahaKey = periodKey("", maha);
      return { start: antar.startUtc, chain: [mahaKey, periodKey(mahaKey, antar)] };
    };
    const a = keys("2026-12-23T10:00:00.000Z");
    const b = keys("2026-12-23T10:00:30.000Z");
    expect(b.start).not.toBe(a.start);
    expect(b.chain).toEqual(a.chain);
  });

  it("is unique among all periods of a level", () => {
    const { mahadashas } = calculateVimshottariDasha(100, "2000-01-01T00:00:00.000Z");
    const keys = mahadashas.flatMap((m) => m.children!.map((a) => periodKey(periodKey("", m), a)));
    expect(new Set(keys).size).toBe(81);
  });
});
