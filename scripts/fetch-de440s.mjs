// Downloads NASA JPL's DE440s ephemeris to data/de440s.bsp and verifies it.
// Runs after `npm install`; safe to run again.
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rename, rm } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const SOURCE = "https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/planets/de440s.bsp";
const SHA256 = "c1c7feeab882263fc493a9d5a5b2ddd71b54826cdf65d8d17a76126b260a49f2";

const dataDir = new URL("../data/", import.meta.url);
const destination = fileURLToPath(new URL("de440s.bsp", dataDir));
// Ends in .bsp so that a leftover from a killed download is still git-ignored.
const temporary = fileURLToPath(new URL(`de440s.${process.pid}.part.bsp`, dataDir));

/** SHA-256 of the file, or null when there is no file. */
async function sha256(path) {
  const hash = createHash("sha256");
  try {
    for await (const chunk of createReadStream(path)) hash.update(chunk);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
  return hash.digest("hex");
}

async function main() {
  if ((await sha256(destination)) === SHA256) {
    console.log(`DE440s already present: ${destination}`);
    return;
  }

  await mkdir(dataDir, { recursive: true });
  console.log(`Downloading DE440s (31 MB) from ${SOURCE}`);
  try {
    const response = await fetch(SOURCE);
    if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
    await pipeline(Readable.fromWeb(response.body), createWriteStream(temporary));
    const actual = await sha256(temporary);
    if (actual !== SHA256) {
      throw new Error(`SHA-256 mismatch: expected ${SHA256}, got ${actual}`);
    }
    await rename(temporary, destination);
  } finally {
    await rm(temporary, { force: true });
  }
  console.log(`DE440s saved: ${destination}`);
}

main().catch((error) => {
  console.error(`Could not fetch DE440s: ${error.message}`);
  process.exitCode = 1;
});
