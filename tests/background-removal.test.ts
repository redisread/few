import { detectImageMime, hasAlphaPixels, removeBackgroundRgba } from "@few/api/background-removal";
import { describe, expect, it } from "vitest";

function fillRect(
  data: Uint8ClampedArray,
  width: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  rgba: [number, number, number, number],
) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const idx = (y * width + x) * 4;
      data[idx] = rgba[0];
      data[idx + 1] = rgba[1];
      data[idx + 2] = rgba[2];
      data[idx + 3] = rgba[3];
    }
  }
}

describe("detectImageMime", () => {
  it("detects PNG, WebP, and JPEG magic bytes", () => {
    expect(detectImageMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(
      "image/png",
    );
    expect(
      detectImageMime(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])),
    ).toBe("image/webp");
    expect(detectImageMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
  });
});

describe("hasAlphaPixels", () => {
  it("detects whether any pixel has alpha below 250", () => {
    const opaque = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255]);
    const transparent = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 120]);
    expect(hasAlphaPixels(opaque)).toBe(false);
    expect(hasAlphaPixels(transparent)).toBe(true);
  });
});

describe("removeBackgroundRgba", () => {
  it("removes a uniform light studio background while preserving a dark garment", () => {
    const width = 40;
    const height = 40;
    const data = new Uint8ClampedArray(width * height * 4);
    fillRect(data, width, 0, 0, width - 1, height - 1, [246, 243, 238, 255]);
    fillRect(data, width, 10, 8, 29, 31, [34, 36, 40, 255]);

    const result = removeBackgroundRgba(data, width, height);
    expect(result.changed).toBe(true);
    expect(result.hasAlpha).toBe(true);
    expect(result.reason).toBe("removed");
    // Corner pixel is cleared.
    expect(data[3]).toBe(0);
    // Garment center stays opaque.
    expect(data[(20 * width + 20) * 4 + 3]).toBe(255);
  });

  it("preserves interior light/white regions enclosed by a garment outline", () => {
    const width = 40;
    const height = 40;
    const data = new Uint8ClampedArray(width * height * 4);
    fillRect(data, width, 0, 0, width - 1, height - 1, [246, 243, 238, 255]);
    // Outer garment edge (slightly darker seam/shadow)
    fillRect(data, width, 10, 8, 29, 31, [195, 192, 188, 255]);
    // Interior white fabric matching background color closely
    fillRect(data, width, 12, 10, 27, 29, [246, 243, 238, 255]);

    const result = removeBackgroundRgba(data, width, height);
    expect(result.changed).toBe(true);
    // Outer background cleared.
    expect(data[3]).toBe(0);
    // Enclosed white interior remains opaque (no hole punched).
    expect(data[(20 * width + 20) * 4 + 3]).toBe(255);
  });

  it("leaves already-transparent images untouched", () => {
    const width = 8;
    const height = 8;
    const data = new Uint8ClampedArray(width * height * 4);
    fillRect(data, width, 0, 0, 7, 7, [246, 243, 238, 255]);
    data[3] = 0;

    const result = removeBackgroundRgba(data, width, height);
    expect(result.changed).toBe(false);
    expect(result.hasAlpha).toBe(true);
    expect(result.reason).toBe("already_transparent");
  });

  it("falls back safely on complex high-variance borders", () => {
    const width = 20;
    const height = 20;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        const stripe = (x + y) % 2 === 0;
        data[idx] = stripe ? 20 : 230;
        data[idx + 1] = stripe ? 40 : 120;
        data[idx + 2] = stripe ? 200 : 30;
        data[idx + 3] = 255;
      }
    }
    const result = removeBackgroundRgba(data, width, height);
    expect(result.changed).toBe(false);
    expect(result.reason).toBe("complex_background");
  });

  it("prevents unsafe over-removal on near-uniform blank images", () => {
    const width = 20;
    const height = 20;
    const data = new Uint8ClampedArray(width * height * 4);
    fillRect(data, width, 0, 0, 19, 19, [245, 242, 238, 255]);

    const result = removeBackgroundRgba(data, width, height);
    expect(result.changed).toBe(false);
    expect(result.reason).toBe("unsafe_over_removal");
    // Original alpha untouched.
    expect(data[(10 * width + 10) * 4 + 3]).toBe(255);
  });
});
