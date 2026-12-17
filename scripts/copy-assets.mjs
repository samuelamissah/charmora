/**
 * Copies static runtime assets that cannot be bundled by webpack into /public.
 *
 * Currently this is just the pdf.js worker. Tesseract.js fetches its wasm core
 * and language data from a free public CDN on first use (cached afterwards), so
 * nothing else needs to be staged locally.
 *
 * Run automatically before `dev` and `build` via the npm `predev`/`prebuild`
 * hooks, or manually with `node scripts/copy-assets.mjs`.
 */
import { mkdir, copyFile, access } from "node:fs/promises";
import { constants } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const publicDir = join(root, "public");

const ASSETS = [
  {
    from: join(root, "node_modules", "pdfjs-dist", "build", "pdf.worker.min.mjs"),
    to: join(publicDir, "pdf.worker.min.mjs"),
  },
];

async function exists(path) {
  try {
    await access(path, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  await mkdir(publicDir, { recursive: true });

  for (const asset of ASSETS) {
    if (!(await exists(asset.from))) {
      console.warn(`[copy-assets] skipped (missing): ${asset.from}`);
      continue;
    }
    await copyFile(asset.from, asset.to);
    console.log(`[copy-assets] ${asset.from} -> ${asset.to}`);
  }
}

main().catch((error) => {
  console.error("[copy-assets] failed:", error);
  process.exit(1);
});
