import assert from "node:assert/strict";
import sharp from "sharp";

export async function pattern(width, height, ...markers) {
  const pixels = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const color = markers.some(
        ([markerX, markerY]) => Math.abs(x - markerX) < 12 && Math.abs(y - markerY) < 12,
      )
        ? [240, 10, 225]
        : y < height / 2
          ? x < width / 2
            ? [25, 160, 35]
            : [230, 40, 10]
          : x < width / 2
            ? [20, 45, 200]
            : [240, 220, 20];
      pixels.set(color, (y * width + x) * 3);
    }
  }
  return sharp(pixels, { raw: { width, height, channels: 3 } })
    .png()
    .toBuffer();
}

export async function assertPixels(jpeg, width, height, x, y) {
  const { data, info } = await sharp(jpeg)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height], [width, height]);
  assertMarker(data, width, height, x, y);
}

export function assertMarker(data, width, height, x, y, channels = 3) {
  const pixel = (x, y) => [
    ...data.slice((y * width + x) * channels, (y * width + x) * channels + 3),
  ];
  const marker = (x, y) => {
    const [r, g, b] = pixel(x, y);
    return r > 180 && g < 65 && b > 160;
  };
  assert.ok(marker(x, y), `off-center marker at ${x},${y}: ${pixel(x, y)}`);
  const background = height > width ? [20, 45, 200] : [25, 160, 35];
  for (const corner of [
    [2, 2],
    [width - 3, 2],
    [2, height - 3],
    [width - 3, height - 3],
  ]) {
    const actual = pixel(...corner);
    assert.ok(
      actual.every((component, index) => Math.abs(component - background[index]) < 35),
      `background at ${corner}: ${actual}`,
    );
  }
}
