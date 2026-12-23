import { describe, expect, it } from "vitest";
import { readApiResponse } from "@/lib/format/apiResponse";

describe("readApiResponse", () => {
  it("returns the data of a successful reply", async () => {
    await expect(readApiResponse(Response.json({ a: 1 }), "nope")).resolves.toEqual({ a: 1 });
  });

  it("throws the server's error message, or the fallback", async () => {
    await expect(readApiResponse(Response.json({ error: "bad date" }, { status: 400 }), "nope")).rejects.toThrow("bad date");
    await expect(readApiResponse(Response.json({}, { status: 502 }), "nope")).rejects.toThrow("nope");
  });

  it.each([200, 504])("gives a readable message for a non-JSON reply (HTTP %i)", async (status) => {
    const html = new Response("<!DOCTYPE html><title>Gateway timeout</title>", { status });
    await expect(readApiResponse(html, "nope")).rejects.toThrow(`could not be read (HTTP ${status})`);
  });
});
