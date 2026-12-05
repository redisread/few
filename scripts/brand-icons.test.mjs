import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import sharp from "sharp";

const webOnly = process.argv.includes("--web-only");
const green = [18, 138, 118];
const files = [
  ["apps/web/public/apple-touch-icon.png", 180],
  ["apps/web/public/icons/icon-192.png", 192],
  ["apps/web/public/icons/icon-512.png", 512],
  ["apps/web/public/icons/icon-maskable-512.png", 512, 0.4],
];
if (!webOnly) files.push(["apps/mobile/assets/icon.png", 1024]);
for (const [path, size, safeRadius] of files) {
  test(`${path}: full-bleed opaque green, visible mark and safe crop`, async () => {
    const { data, info } = await sharp(path)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    assert.equal(info.width, size);
    assert.equal(info.height, size);
    let markPixels = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const pixel = [...data.subarray((y * size + x) * 4, (y * size + x) * 4 + 4)];
        assert.equal(pixel[3], 255, "install icons must be opaque");
        const isGreen = green.every((value, i) => pixel[i] === value);
        if (x === 0 || y === 0 || x === size - 1 || y === size - 1) {
          assert.ok(isGreen, "outer edge must be green, not a white tile");
        }
        if (!isGreen) {
          markPixels++;
          if (safeRadius)
            assert.ok(Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) <= size * safeRadius);
        }
      }
    }
    assert.ok(markPixels > size * size * 0.04, "mark must not disappear");
  });
}

test("Android foreground stays inside the adaptive-icon safe circle", {
  skip: webOnly,
}, async () => {
  const config = JSON.parse(await readFile("apps/mobile/app.json", "utf8")).expo;
  const icon = config.android.adaptiveIcon;
  assert.equal(icon.backgroundColor, "#128A76");
  const { data, info } = await sharp(`apps/mobile/${icon.foregroundImage}`)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let visible = 0;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[(y * info.width + x) * 4 + 3] > 0) {
        visible++;
        assert.ok(
          Math.hypot(x + 0.5 - info.width / 2, y + 0.5 - info.height / 2) <=
            (info.width * 33) / 108,
        );
      }
    }
  }
  assert.ok(visible > info.width * info.height * 0.02);
});
