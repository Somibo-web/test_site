import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    // Pin the workspace root; a stray lockfile in the parent directory
    // otherwise makes Next infer C:\Users\rakhy\Downloads as the root.
    root: __dirname,
  },
  // `sweph` (lib/ephemeris/swissEphemerisProvider.ts) ships a native .node
  // addon. Bundling it (the default for server code) breaks native module
  // loading — it must be require()'d directly by Node at runtime instead.
  serverExternalPackages: ["sweph"],
   output: 'export',
};
