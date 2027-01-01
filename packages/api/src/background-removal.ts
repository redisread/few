export type BackgroundRemovalOptions = {
  /** Weighted RGB distance threshold (0-441). Higher removes more border variation. */
  tolerance?: number;
  /** Soft edge feathering band beyond tolerance (0-100). */
  feather?: number;
  /** Maximum border color spread before falling back to keep-original. */
  maxBorderSpread?: number;
  /** Minimum fraction of pixels removed to consider cutout effective. */
  minRemovedRatio?: number;
  /** Maximum fraction of pixels allowed to be removed before safety rollback. */
  maxRemovedRatio?: number;
};

export type BackgroundRemovalResult = {
  changed: boolean;
  hasAlpha: boolean;
  removedRatio: number;
  reason:
    | "removed"
    | "already_transparent"
    | "complex_background"
    | "nothing_removed"
    | "unsafe_over_removal";
};

const DEFAULTS = {
  tolerance: 18,
  feather: 10,
  maxBorderSpread: 48,
  minRemovedRatio: 0.01,
  maxRemovedRatio: 0.9,
} as const;

export function detectImageMime(bytes: Uint8Array): "image/png" | "image/webp" | "image/jpeg" {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return "image/jpeg";
}

export function hasAlphaPixels(data: Uint8Array | Uint8ClampedArray): boolean {
  for (let i = 3; i < data.length; i += 4) {
    if ((data[i] ?? 255) < 250) return true;
  }
  return false;
}

function colorDistance(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function sampleBorder(data: Uint8Array | Uint8ClampedArray, width: number, height: number) {
  const stepX = Math.max(1, Math.floor(width / 32));
  const stepY = Math.max(1, Math.floor(height / 32));
  const samples: [number, number, number][] = [];

  const pushPixel = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    if ((data[idx + 3] ?? 255) < 250) return;
    samples.push([data[idx] ?? 0, data[idx + 1] ?? 0, data[idx + 2] ?? 0]);
  };

  for (let x = 0; x < width; x += stepX) {
    pushPixel(x, 0);
    pushPixel(x, height - 1);
  }
  for (let y = 1; y < height - 1; y += stepY) {
    pushPixel(0, y);
    pushPixel(width - 1, y);
  }
  if (!samples.length) return null;

  // Use median per channel for robustness against small foreground touches on an edge.
  const rs = samples.map((s) => s[0]).sort((a, b) => a - b);
  const gs = samples.map((s) => s[1]).sort((a, b) => a - b);
  const bs = samples.map((s) => s[2]).sort((a, b) => a - b);
  const mid = Math.floor(samples.length / 2);
  const bgR = rs[mid] ?? 0;
  const bgG = gs[mid] ?? 0;
  const bgB = bs[mid] ?? 0;

  // 75th-percentile distance estimates whether the perimeter is a uniform/studio backdrop.
  const distances = samples
    .map(([r, g, b]) => colorDistance(r, g, b, bgR, bgG, bgB))
    .sort((a, b) => a - b);
  const spread = distances[Math.floor(distances.length * 0.75)] ?? 0;

  return { bgR, bgG, bgB, spread };
}

/**
 * Edge-connected background removal with soft edge feathering.
 *
 * Only background pixels connected to the image border are cleared, so interior
 * light colors (such as a white shirt inside its outline) stay opaque.
 */
export function removeBackgroundRgba(
  data: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  options: BackgroundRemovalOptions = {},
): BackgroundRemovalResult {
  const pixelCount = width * height;
  if (pixelCount === 0 || data.length < pixelCount * 4) {
    return { changed: false, hasAlpha: false, removedRatio: 0, reason: "nothing_removed" };
  }
  if (hasAlphaPixels(data)) {
    return { changed: false, hasAlpha: true, removedRatio: 0, reason: "already_transparent" };
  }

  const tolerance = options.tolerance ?? DEFAULTS.tolerance;
  const feather = options.feather ?? DEFAULTS.feather;
  const maxBorderSpread = options.maxBorderSpread ?? DEFAULTS.maxBorderSpread;
  const minRemovedRatio = options.minRemovedRatio ?? DEFAULTS.minRemovedRatio;
  const maxRemovedRatio = options.maxRemovedRatio ?? DEFAULTS.maxRemovedRatio;

  const border = sampleBorder(data, width, height);
  if (!border || border.spread > maxBorderSpread) {
    return { changed: false, hasAlpha: false, removedRatio: 0, reason: "complex_background" };
  }

  const { bgR, bgG, bgB } = border;
  // Adapt threshold to backdrop uniformity: ultra-clean studio backdrops use a
  // tighter threshold so white/cream garments are not eaten from the border.
  const effectiveTolerance = Math.min(tolerance, Math.max(8, border.spread * 2.5 + 6));
  const maxStep = Math.max(6, effectiveTolerance * 0.65);
  const featherMax = effectiveTolerance + feather;

  // 0 = unvisited, 1 = background (removed), 2 = visited foreground
  const state = new Uint8Array(pixelCount);
  const queue = new Int32Array(pixelCount);
  let head = 0;
  let tail = 0;

  const trySeed = (p: number, parent = -1) => {
    if (state[p] !== 0) return;
    const idx = p * 4;
    const r = data[idx] ?? 0;
    const g = data[idx + 1] ?? 0;
    const b = data[idx + 2] ?? 0;
    const dist = colorDistance(r, g, b, bgR, bgG, bgB);
    if (dist > effectiveTolerance) {
      state[p] = 2;
      return;
    }
    if (parent >= 0) {
      const pidx = parent * 4;
      const step = colorDistance(
        r,
        g,
        b,
        data[pidx] ?? 0,
        data[pidx + 1] ?? 0,
        data[pidx + 2] ?? 0,
      );
      if (step > maxStep) {
        state[p] = 2;
        return;
      }
    }
    state[p] = 1;
    queue[tail++] = p;
  };

  for (let x = 0; x < width; x++) {
    trySeed(x);
    trySeed((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    trySeed(y * width);
    trySeed(y * width + width - 1);
  }

  while (head < tail) {
    const p = queue[head++] ?? 0;
    const x = p % width;
    const y = (p - x) / width;
    if (x > 0) trySeed(p - 1, p);
    if (x + 1 < width) trySeed(p + 1, p);
    if (y > 0) trySeed(p - width, p);
    if (y + 1 < height) trySeed(p + width, p);
  }

  const removedCount = tail;
  const removedRatio = removedCount / pixelCount;
  if (removedRatio < minRemovedRatio) {
    return { changed: false, hasAlpha: false, removedRatio, reason: "nothing_removed" };
  }
  if (removedRatio > maxRemovedRatio) {
    return { changed: false, hasAlpha: false, removedRatio, reason: "unsafe_over_removal" };
  }

  for (let p = 0; p < pixelCount; p++) {
    if (state[p] === 1) {
      data[p * 4 + 3] = 0;
      continue;
    }
    if (feather <= 0) continue;
    const x = p % width;
    const y = (p - x) / width;
    const touchesBackground =
      (x > 0 && state[p - 1] === 1) ||
      (x + 1 < width && state[p + 1] === 1) ||
      (y > 0 && state[p - width] === 1) ||
      (y + 1 < height && state[p + width] === 1);
    if (!touchesBackground) continue;

    const idx = p * 4;
    const dist = colorDistance(
      data[idx] ?? 0,
      data[idx + 1] ?? 0,
      data[idx + 2] ?? 0,
      bgR,
      bgG,
      bgB,
    );
    if (dist < featherMax) {
      const t = Math.max(0, Math.min(1, (dist - effectiveTolerance) / feather));
      data[idx + 3] = Math.round(t * 255);
    }
  }

  return { changed: true, hasAlpha: true, removedRatio, reason: "removed" };
}
