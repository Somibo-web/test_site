import { describe, it, expect } from "vitest";
import {
  tithiFromLongitudes,
  karanaFromLongitudes,
  yogaFromSiderealLongitudes,
  inauspiciousWindows,
  ayanaFromSolarSignIndex,
  TITHI_NAMES,
  YOGA_NAMES,
} from "@/lib/astrology/panchang";
import { calculatePanchang } from "@/lib/astrology/panchangTimes";
import baseline from "./fixtures/swiss-baseline.json";

describe("tithi", () => {
  it("is Shukla Pratipada just after conjunction and Amavasya just before it", () => {
    expect(tithiFromLongitudes(100, 100.5).name).toBe("Shukla Pratipada");
    expect(tithiFromLongitudes(100, 100.5).index).toBe(1);
    const amavasya = tithiFromLongitudes(100, 99.5);
    expect(amavasya.index).toBe(30);
    expect(amavasya.tithiName).toBe("Amavasya");
    expect(amavasya.paksha).toBe("Krishna");
  });

  it("turns Purnima at 180° of elongation, the exact Shukla/Krishna boundary", () => {
    expect(tithiFromLongitudes(0, 179.9).tithiName).toBe("Purnima");
    expect(tithiFromLongitudes(0, 179.9).paksha).toBe("Shukla");
    expect(tithiFromLongitudes(0, 180.1).name).toBe("Krishna Pratipada");
    expect(tithiFromLongitudes(0, 180.1).index).toBe(16);
  });

  it("steps every 12° and reports the position within the tithi", () => {
    for (let i = 0; i < 30; i++) {
      const t = tithiFromLongitudes(0, i * 12 + 6);
      expect(t.index).toBe(i + 1);
      expect(t.degreeInTithi).toBeCloseTo(6, 9);
      expect(t.percentComplete).toBeCloseTo(50, 9);
      expect(t.numberInPaksha).toBe((i % 15) + 1);
    }
    expect(TITHI_NAMES).toHaveLength(15);
  });

  it("is unchanged by the ayanamsa, being a difference of longitudes", () => {
    const tropical = tithiFromLongitudes(280.0, 47.0);
    const sidereal = tithiFromLongitudes(280.0 - 23.7, 47.0 - 23.7);
    expect(sidereal.index).toBe(tropical.index);
    expect(sidereal.degreeInTithi).toBeCloseTo(tropical.degreeInTithi, 12);
  });
});

describe("karana", () => {
  it("puts the four fixed karanas in their fixed slots", () => {
    expect(karanaFromLongitudes(0, 3).name).toBe("Kimstughna"); // slot 1
    expect(karanaFromLongitudes(0, 3).type).toBe("fixed");
    expect(karanaFromLongitudes(0, 57 * 6 + 3).name).toBe("Shakuni");
    expect(karanaFromLongitudes(0, 58 * 6 + 3).name).toBe("Chatushpada");
    expect(karanaFromLongitudes(0, 59 * 6 + 3).name).toBe("Naga");
  });

  it("repeats the seven movable karanas eight times between them", () => {
    expect(karanaFromLongitudes(0, 1 * 6 + 1).name).toBe("Bava");
    expect(karanaFromLongitudes(0, 8 * 6 + 1).name).toBe("Bava");
    expect(karanaFromLongitudes(0, 7 * 6 + 1).name).toBe("Vishti");
    const movableSlots = Array.from({ length: 56 }, (_, i) => karanaFromLongitudes(0, (i + 1) * 6 + 1));
    expect(movableSlots.every((k) => k.type === "movable")).toBe(true);
  });

  it("is exactly half a tithi", () => {
    for (let deg = 1; deg < 360; deg += 7) {
      const t = tithiFromLongitudes(0, deg);
      const k = karanaFromLongitudes(0, deg);
      expect(Math.ceil(k.index / 2)).toBe(t.index);
    }
  });
});

describe("yoga", () => {
  it("steps every 13°20' of the sum of the sidereal Sun and Moon", () => {
    expect(yogaFromSiderealLongitudes(0, 0).name).toBe("Vishkambha");
    expect(yogaFromSiderealLongitudes(0, 0).index).toBe(1);
    const last = yogaFromSiderealLongitudes(180, 179.9);
    expect(last.index).toBe(27);
    expect(last.name).toBe("Vaidhriti");
    expect(YOGA_NAMES).toHaveLength(27);
  });

  it("wraps the sum past 360°", () => {
    const y = yogaFromSiderealLongitudes(350, 20); // sum = 10°
    expect(y.sum).toBeCloseTo(10, 9);
    expect(y.index).toBe(1);
  });
});

describe("day divisions", () => {
  const sunrise = "1986-01-01T01:41:00.000Z";
  const sunset = "1986-01-01T12:42:00.000Z";

  it("gives Rahu Kaal the correct eighth of the day for the weekday", () => {
    // Wednesday = 5th eighth.
    const [rahu] = inauspiciousWindows(sunrise, sunset, 3);
    const dayMs = new Date(sunset).getTime() - new Date(sunrise).getTime();
    expect(new Date(rahu.startUtc).getTime() - new Date(sunrise).getTime()).toBeCloseTo((4 / 8) * dayMs, 0);
    expect(new Date(rahu.endUtc).getTime() - new Date(rahu.startUtc).getTime()).toBeCloseTo(dayMs / 8, 0);
  });

  it("returns four windows, all inside the daytime, Abhijit centred on midday", () => {
    const windows = inauspiciousWindows(sunrise, sunset, 0);
    expect(windows.map((w) => w.name)).toEqual(["Rahu Kaal", "Yamaganda", "Gulika Kaal", "Abhijit Muhurta"]);
    for (const w of windows) {
      expect(new Date(w.startUtc).getTime()).toBeGreaterThanOrEqual(new Date(sunrise).getTime());
      expect(new Date(w.endUtc).getTime()).toBeLessThanOrEqual(new Date(sunset).getTime());
    }
    const abhijit = windows[3];
    const mid = (new Date(abhijit.startUtc).getTime() + new Date(abhijit.endUtc).getTime()) / 2;
    const noon = (new Date(sunrise).getTime() + new Date(sunset).getTime()) / 2;
    expect(mid).toBeCloseTo(noon, 0);
  });

  it("reads ayana from the sidereal solar sign", () => {
    expect(ayanaFromSolarSignIndex(9)).toBe("Uttarayana"); // Capricorn
    expect(ayanaFromSolarSignIndex(2)).toBe("Uttarayana"); // Gemini
    expect(ayanaFromSolarSignIndex(3)).toBe("Dakshinayana"); // Cancer
    expect(ayanaFromSolarSignIndex(8)).toBe("Dakshinayana"); // Sagittarius
  });
});

/**
 * End-to-end against the app's reference case (Mumbai, 1986-01-01 07:30 IST).
 * Sunrise there that day is 07:11 IST in published panchangs; the assertions
 * below are loose enough to tolerate the sunrise convention (upper limb with
 * refraction vs. Hindu disc-centre) but tight enough to catch a wrong day,
 * wrong hemisphere, or a timezone applied backwards.
 */
describe("calculatePanchang (Mumbai, 1986-01-01 07:30 IST)", () => {
  const panchang = calculatePanchang({
    utcDateTime: "1986-01-01T02:00:00.000Z",
    timezone: "Asia/Kolkata",
    latitude: 19.076,
    longitude: 72.8777,
  });

  it("reports the local date and weekday of the birth moment", () => {
    expect(panchang.localDate).toBe("1986-01-01");
    expect(panchang.vara.name).toBe("Wednesday");
    expect(panchang.vara.sanskrit).toBe("Budhavara");
    expect(panchang.vara.lord).toBe("Mercury");
    expect(panchang.beforeSunrise).toBe(false);
  });

  it("puts sunrise near 07:11 and sunset near 18:12 local", () => {
    expect(panchang.sunriseLocal!.slice(0, 5)).toBe("07:11");
    expect(panchang.sunsetLocal!.slice(0, 2)).toBe("18");
    expect(panchang.dayLengthHours).toBeGreaterThan(10);
    expect(panchang.dayLengthHours).toBeLessThan(12);
  });

  it("brackets the moment between each anga's start and end", () => {
    const t = new Date("1986-01-01T02:00:00.000Z").getTime();
    for (const anga of [panchang.tithi, panchang.nakshatra, panchang.yoga, panchang.karana]) {
      expect(anga.startUtc).not.toBeNull();
      expect(anga.endUtc).not.toBeNull();
      expect(new Date(anga.startUtc!).getTime()).toBeLessThanOrEqual(t);
      expect(new Date(anga.endUtc!).getTime()).toBeGreaterThan(t);
    }
  });

  it("keeps each anga's span within its physical duration", () => {
    const hours = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / 3600000;
    // A tithi runs ~19-26 h, a nakshatra ~19-27 h, a karana half a tithi.
    expect(hours(panchang.tithi.startUtc!, panchang.tithi.endUtc!)).toBeGreaterThan(18);
    expect(hours(panchang.tithi.startUtc!, panchang.tithi.endUtc!)).toBeLessThan(28);
    expect(hours(panchang.nakshatra.startUtc!, panchang.nakshatra.endUtc!)).toBeGreaterThan(18);
    expect(hours(panchang.nakshatra.startUtc!, panchang.nakshatra.endUtc!)).toBeLessThan(28);
    expect(hours(panchang.karana.startUtc!, panchang.karana.endUtc!)).toBeLessThan(14);
  });

  it("agrees with its own longitudes: the anga values match the Sun/Moon it used", () => {
    const { sunSidereal, moonSidereal } = panchang.sourceLongitudes;
    expect(tithiFromLongitudes(sunSidereal, moonSidereal).index).toBe(panchang.tithi.value.index);
    expect(karanaFromLongitudes(sunSidereal, moonSidereal).index).toBe(panchang.karana.value.index);
    expect(yogaFromSiderealLongitudes(sunSidereal, moonSidereal).index).toBe(panchang.yoga.value.index);
  });

  it("has the Sun in sidereal Sagittarius in early January, i.e. Dakshinayana", () => {
    expect(panchang.sunRashi).toBe("Sagittarius");
    expect(panchang.ayana).toBe("Dakshinayana");
  });

  it("produces the four day windows inside the daytime", () => {
    expect(panchang.windows).toHaveLength(4);
    for (const w of panchang.windows) {
      expect(new Date(w.startUtc).getTime()).toBeGreaterThanOrEqual(new Date(panchang.sunriseUtc!).getTime());
      expect(new Date(w.endUtc).getTime()).toBeLessThanOrEqual(new Date(panchang.sunsetUtc!).getTime());
    }
  });

  it("computes cleanly, with no warnings for an ordinary mid-latitude birth", () => {
    expect(panchang.warnings).toEqual([]);
  });
});

describe("calculatePanchang before sunrise", () => {
  it("assigns the previous weekday's vara, per the sunrise-to-sunrise day", () => {
    // 1986-01-01 03:00 IST = 21:30 UTC on Dec 31 — a local Wednesday, but
    // before Wednesday's 07:11 sunrise, so the vara is still Tuesday's.
    const p = calculatePanchang({
      utcDateTime: "1985-12-31T21:30:00.000Z",
      timezone: "Asia/Kolkata",
      latitude: 19.076,
      longitude: 72.8777,
    });
    expect(p.localDate).toBe("1986-01-01");
    expect(p.beforeSunrise).toBe(true);
    expect(p.vara.name).toBe("Tuesday");
  });
});

/**
 * The Panchang stored in the Swiss baseline charts. Names must be identical and
 * times within 60 s (30 s for sunrise and sunset).
 */
describe("calculatePanchang against the Swiss baseline charts", () => {
  const ANGAS = ["tithi", "nakshatra", "yoga", "karana"] as const;
  const TIMES = { sunriseUtc: 30, sunsetUtc: 30, moonriseUtc: 60, moonsetUtc: 60 } as const;

  it("has the same names and times in all 200 charts", () => {
    const failures: string[] = [];
    let compared = 0;
    for (const [i, { input, response }] of baseline.charts.entries()) {
      const got = calculatePanchang({
        utcDateTime: response.utcDateTime,
        timezone: input.timezone,
        latitude: input.latitude,
        longitude: input.longitude,
        elevation: input.elevation,
        ayanamsaMethod: "krishnamurti-uncorrected",
      });
      const want = response.panchang;
      const same = (field: string, a: unknown, b: unknown) => {
        compared++;
        if (a !== b) failures.push(`chart ${i} ${field}: got ${a}, expected ${b}`);
      };
      const near = (field: string, a: string | null, b: string | null, seconds: number) => {
        compared++;
        if (a === null || b === null) {
          if (a !== b) failures.push(`chart ${i} ${field}: got ${a}, expected ${b}`);
          return;
        }
        const off = (Date.parse(a) - Date.parse(b)) / 1000;
        if (!(Number.isFinite(off) && Math.abs(off) <= seconds)) {
          failures.push(`chart ${i} ${field}: off by ${off} s`);
        }
      };

      same("vara", got.vara.name, want.vara);
      for (const anga of ANGAS) {
        same(`${anga} name`, got[anga].value.name, want[anga].name);
        same(`${anga} index`, got[anga].value.index, want[anga].index);
        near(`${anga} start`, got[anga].startUtc, want[anga].startUtc, 60);
        near(`${anga} end`, got[anga].endUtc, want[anga].endUtc, 60);
      }
      same("paksha", got.tithi.value.paksha, want.tithi.paksha);
      same("pada", got.nakshatra.value.pada, want.nakshatra.pada);
      for (const [field, seconds] of Object.entries(TIMES) as [keyof typeof TIMES, number][]) {
        near(field, got[field], want[field], seconds);
      }
    }
    expect(failures).toEqual([]);
    expect(compared).toBe(200 * 23);
  }, 60_000);
});
