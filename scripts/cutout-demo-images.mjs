import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { removeBackgroundRgba } from "../packages/api/src/background-removal.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const manifestPath = new URL("../apps/server/src/demo/images.json", import.meta.url);
const images = JSON.parse(readFileSync(manifestPath, "utf8"));

const args = process.argv.slice(2);
const outArgIndex = args.indexOf("--out");
const outDir = outArgIndex >= 0 ? args[outArgIndex + 1] : join(root, "tmp/demo-cutouts");
const toleranceArgIndex = args.indexOf("--tolerance");
const tolerance = toleranceArgIndex >= 0 ? Number(args[toleranceArgIndex + 1]) : undefined;
const featherArgIndex = args.indexOf("--feather");
const feather = featherArgIndex >= 0 ? Number(args[featherArgIndex + 1]) : undefined;

mkdirSync(outDir, { recursive: true });

const options = {
  ...(Number.isFinite(tolerance) ? { tolerance } : {}),
  ...(Number.isFinite(feather) ? { feather } : {}),
};

const results = [];
for (const image of images) {
  const srcPath = join(root, "design/demo-images", `${image.itemKey}.jpg`);
  const { data, info } = await sharp(srcPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const outcome = removeBackgroundRgba(data, info.width, info.height, options);

  const outPath = join(outDir, `${image.itemKey}.png`);
  const pngBytes = await sharp(data, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .png({ compressionLevel: 9 })
    .toBuffer();
  writeFileSync(outPath, pngBytes);

  const sha256 = createHash("sha256").update(pngBytes).digest("hex");
  results.push({
    itemKey: image.itemKey,
    width: info.width,
    height: info.height,
    byteSize: pngBytes.length,
    sha256,
    reason: outcome.reason,
    removedPercent: Number((outcome.removedRatio * 100).toFixed(1)),
  });
  console.log(
    `${image.itemKey}: ${outcome.reason} (removed ${String((outcome.removedRatio * 100).toFixed(1)).padStart(4)}%) -> ${(pngBytes.length / 1024).toFixed(0)} KB`,
  );
}

writeFileSync(join(outDir, "manifest.json"), `${JSON.stringify(results, null, 2)}\n`);
console.log(`\nProcessed ${results.length} demo images into ${outDir}`);
