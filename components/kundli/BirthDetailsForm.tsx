"use client";
import * as React from "react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { DateField } from "@/components/kundli/DateField";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import type { CalculationMode } from "@/types/astrology";
import { STANDARD_PLANETS, MINOR_BODIES, CHIRON } from "@/lib/jpl/targets";

export type EphemerisProviderChoice = "jpl" | "swiss";
export type AyanamsaChoice = "lahiri" | "krishnamurti";

export interface BirthFormValues {
  birthDate: string;
  birthTime: string;
  place: string;
  pincode: string;
  latitude: string;
  longitude: string;
  timezone: string;
  elevation: string;
  calculationMode: CalculationMode;
  selectedTargets: string[];
  provider: EphemerisProviderChoice;
  ayanamsa: AyanamsaChoice;
}

export const DEFAULT_FORM_VALUES: BirthFormValues = {
  birthDate: "1986-01-01",
  birthTime: "04:06:00",
  place: "Mumbai, India",
  pincode: "",
  latitude: "19.0760",
  longitude: "72.8777",
  timezone: "Asia/Kolkata",
  elevation: "14",
  calculationMode: "geocentric",
  selectedTargets: [...STANDARD_PLANETS.map((p) => p.name), "Rahu", "Ketu", CHIRON.name, ...MINOR_BODIES.map((p) => p.name)],
  provider: "jpl",
  // KP houses (Cuspal/Bhava Chalit) are conventionally paired with the
  // Krishnamurti ayanamsa, not Lahiri — this app's default matches that.
  ayanamsa: "krishnamurti",
};

export function BirthDetailsForm({
  values,
  onChange,
  onSubmit,
  onUseCurrentTime,
  loading,
  loadingStage,
}: {
  values: BirthFormValues;
  onChange: (v: BirthFormValues) => void;
  onSubmit: () => void;
  onUseCurrentTime: () => void;
  loading: boolean;
  loadingStage: string | null;
}) {
  const [geocoding, setGeocoding] = React.useState(false);
  const [geocodeMessage, setGeocodeMessage] = React.useState<{ text: string; isError: boolean } | null>(null);

  const set = <K extends keyof BirthFormValues>(key: K, value: BirthFormValues[K]) =>
    onChange({ ...values, [key]: value });

  async function lookupPincode() {
    if (!values.pincode.trim()) return;
    setGeocoding(true);
    setGeocodeMessage(null);
    try {
      const res = await fetch(`/api/geocode/pincode?${new URLSearchParams({ pincode: values.pincode.trim() })}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Lookup failed.");
      onChange({
        ...values,
        latitude: String(data.latitude),
        longitude: String(data.longitude),
        place: data.displayName,
      });
      setGeocodeMessage({ text: `Resolved: ${data.displayName}`, isError: false });
    } catch (e) {
      setGeocodeMessage({ text: e instanceof Error ? e.message : "Lookup failed.", isError: true });
    } finally {
      setGeocoding(false);
    }
  }

  const toggleTarget = (name: string) => {
    const has = values.selectedTargets.includes(name);
    set(
      "selectedTargets",
      has ? values.selectedTargets.filter((t) => t !== name) : [...values.selectedTargets, name]
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Birth Details</CardTitle>
        <CardDescription>Enter local birth time — converted to UTC server-side, never subtracted manually.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label>Date (dd-mm-yyyy)</Label>
            <DateField value={values.birthDate} onChange={(iso) => set("birthDate", iso)} />
          </div>
          <div className="space-y-1">
            <Label>Time</Label>
            <Input type="time" step={1} value={values.birthTime} onChange={(e) => set("birthTime", e.target.value)} />
          </div>
        </div>
        <div className="space-y-1">
          <Label>Place</Label>
          <Input value={values.place} onChange={(e) => set("place", e.target.value)} placeholder="Mumbai, India" />
        </div>
        <div className="space-y-1">
          <Label>Pincode (auto-fills latitude/longitude below)</Label>
          <div className="flex gap-2">
            <Input
              value={values.pincode}
              onChange={(e) => set("pincode", e.target.value)}
              placeholder="141001"
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), lookupPincode())}
            />
            <Button type="button" variant="outline" onClick={lookupPincode} disabled={geocoding || !values.pincode.trim()}>
              {geocoding ? "Looking up…" : "Look up"}
            </Button>
          </div>
          {geocodeMessage && (
            <p className={`text-xs ${geocodeMessage.isError ? "text-red-600" : "text-neutral-500"}`}>
              {geocodeMessage.text}
            </p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label>Latitude</Label>
            <Input value={values.latitude} onChange={(e) => set("latitude", e.target.value)} placeholder="19.0760" />
          </div>
          <div className="space-y-1">
            <Label>Longitude</Label>
            <Input value={values.longitude} onChange={(e) => set("longitude", e.target.value)} placeholder="72.8777" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label>Timezone (IANA)</Label>
            <Input value={values.timezone} onChange={(e) => set("timezone", e.target.value)} placeholder="Asia/Kolkata" />
          </div>
          <div className="space-y-1">
            <Label>Elevation (m)</Label>
            <Input value={values.elevation} onChange={(e) => set("elevation", e.target.value)} placeholder="14" />
          </div>
        </div>

        <Separator />

        <div className="space-y-1.5">
          <Label>Calculation Mode</Label>
          <div className="flex gap-4 text-sm text-neutral-700">
            <label className="flex items-center gap-1.5">
              <input
                type="radio"
                checked={values.calculationMode === "geocentric"}
                onChange={() => set("calculationMode", "geocentric")}
              />
              Geocentric
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="radio"
                checked={values.calculationMode === "topocentric"}
                onChange={() => set("calculationMode", "topocentric")}
              />
              Topocentric
            </label>
          </div>
        </div>

        <Separator />

        <div className="space-y-1.5">
          <Label>Planetary Source</Label>
          <div className="flex gap-4 text-sm text-neutral-700">
            <label className="flex items-center gap-1.5">
              <input
                type="radio"
                checked={values.provider === "jpl"}
                onChange={() => set("provider", "jpl")}
              />
              NASA/JPL Horizons (default)
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="radio"
                checked={values.provider === "swiss"}
                onChange={() => set("provider", "swiss")}
              />
              Swiss Ephemeris
            </label>
          </div>
          {values.provider === "swiss" && (
            <p className="text-xs text-neutral-500">
              Moshier mode (no external ephemeris files) — Sun/Moon/8 planets only. Chiron and X/Y/Z fall back to a
              per-object warning, not a fabricated position; switch back to JPL for those.
            </p>
          )}
        </div>

        <Separator />

        <div className="space-y-1.5">
          <Label>Ayanamsa</Label>
          <div className="flex gap-4 text-sm text-neutral-700">
            <label className="flex items-center gap-1.5">
              <input
                type="radio"
                checked={values.ayanamsa === "krishnamurti"}
                onChange={() => set("ayanamsa", "krishnamurti")}
              />
              Krishnamurti / KP (default)
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="radio"
                checked={values.ayanamsa === "lahiri"}
                onChange={() => set("ayanamsa", "lahiri")}
              />
              Lahiri
            </label>
          </div>
          <p className="text-xs text-neutral-500">
            Computed via Swiss Ephemeris (SE_SIDM_KRISHNAMURTI) when set to Krishnamurti — the ayanamsa this app&apos;s
            Cuspal/Bhava Chalit charts are conventionally paired with.
          </p>
        </div>

        <Separator />

        <div className="space-y-1.5">
          <Label>Objects</Label>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-neutral-700 max-h-40 overflow-y-auto pr-1">
            {[...STANDARD_PLANETS.map((p) => p.name), "Rahu", "Ketu", CHIRON.name, ...MINOR_BODIES.map((p) => p.name)].map((name) => (
              <label key={name} className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={values.selectedTargets.includes(name)}
                  onChange={() => toggleTarget(name)}
                />
                {name}
              </label>
            ))}
          </div>
        </div>

        <div className="flex gap-2 pt-1">
          <Button className="flex-1" onClick={onSubmit} disabled={loading}>
            {loading ? loadingStage ?? "Calculating…" : "Calculate Kundli"}
          </Button>
          <Button variant="outline" onClick={onUseCurrentTime} disabled={loading}>
            Current Position
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
