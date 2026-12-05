import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import sharp from "sharp";

// 产品视觉源只维护一份；安装图不烘焙圆角，网页图标自行带圆角。
const source = await readFile(new URL("../design/brand/hanger.svg", import.meta.url), "utf8");
const mark = source.slice(source.indexOf(">") + 1, source.lastIndexOf("</svg>"));
const green = "#128A76";
const check = process.argv.includes("--check");
function svg({ scale = 1, rounded = false, foreground = false } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">${foreground ? "" : `<rect width="64" height="64" rx="${rounded ? 15 : 0}" fill="${green}"/>`}<g transform="translate(32 32) scale(${scale}) translate(-32 -32)">${mark}</g></svg>\n`;
}
async function output(path, bytes) {
  const url = new URL(`../${path}`, import.meta.url);
  if (check) {
    assert.deepEqual(
      await readFile(url),
      Buffer.from(bytes),
      `${path} is stale; run pnpm icons:generate`,
    );
  } else {
    await mkdir(dirname(url.pathname), { recursive: true });
    await writeFile(url, bytes);
  }
}
async function png(size, options = {}) {
  return sharp(Buffer.from(svg(options)))
    .resize(size, size)
    .png()
    .toBuffer();
}
await output("apps/web/public/icon.svg", svg({ rounded: true }));
const icons = [
  ["apps/web/public/apple-touch-icon.png", 180],
  ["apps/web/public/icons/icon-192.png", 192],
  ["apps/web/public/icons/icon-512.png", 512],
  ["apps/web/public/icons/icon-maskable-512.png", 512, { scale: 0.9 }],
];
if (!process.argv.includes("--web-only")) {
  icons.push(
    ["apps/mobile/assets/icon.png", 1024],
    ["apps/mobile/assets/adaptive-icon.png", 1024, { scale: 0.72, foreground: true }],
  );
}
for (const [path, size, options] of icons) {
  await output(path, await png(size, options));
}
// ICO directory with PNG frames; no extra encoder dependency.
const sizes = [16, 32, 48];
const frames = await Promise.all(sizes.map((size) => png(size, { rounded: true })));
const directory = Buffer.alloc(6 + sizes.length * 16);
directory.writeUInt16LE(1, 2);
directory.writeUInt16LE(sizes.length, 4);
let offset = directory.length;
for (const [index, frame] of frames.entries()) {
  const entry = 6 + index * 16;
  directory[entry] = sizes[index];
  directory[entry + 1] = sizes[index];
  directory.writeUInt16LE(1, entry + 4);
  directory.writeUInt16LE(32, entry + 6);
  directory.writeUInt32LE(frame.length, entry + 8);
  directory.writeUInt32LE(offset, entry + 12);
  offset += frame.length;
}
await output("apps/web/public/favicon.ico", Buffer.concat([directory, ...frames]));
console.log(check ? "Brand assets match the source." : "Brand assets generated.");
