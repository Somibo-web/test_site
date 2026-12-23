import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    // Pin the workspace root; a stray lockfile in the parent directory
    // otherwise makes Next infer C:\Users\rakhy\Downloads as the root.
    root: __dirname,
  },
  // The ephemeris file is opened from process.cwd() at runtime
  // (lib/astronomy/apparent.ts), so it is listed here to be deployed with the
  // API routes. scripts/fetch-de440s.mjs downloads it on install.
  // NOTE: do NOT set `output: "export"`. This app has POST route handlers
  // (app/api/kundli/calculate) that need a Node server.
  outputFileTracingIncludes: {
    "/api/kundli/*": ["./data/de440s.bsp"],
  },
};

export default nextConfig;
