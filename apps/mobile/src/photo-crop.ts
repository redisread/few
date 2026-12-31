export type CropSettings = {
  turns: number;
  aspect: 0 | 1 | 0.75 | typeof landscapeAspect;
  zoom: number;
  x: number;
  y: number;
};

export const landscapeAspect = 1.3333333333333333; // 4:3
export const defaultCrop: CropSettings = { turns: 0, aspect: 0, zoom: 1, x: 50, y: 50 };

export function cropFrame(sourceWidth: number, sourceHeight: number, settings: CropSettings) {
  const odd = settings.turns % 2 !== 0;
  const width = odd ? sourceHeight : sourceWidth;
  const height = odd ? sourceWidth : sourceHeight;
  const aspect = settings.aspect || width / height;
  const cropWidth = settings.aspect
    ? Math.min(width, height * aspect) / settings.zoom
    : width / settings.zoom;
  const cropHeight = settings.aspect
    ? Math.min(height, width / aspect) / settings.zoom
    : height / settings.zoom;
  return {
    left: ((width - cropWidth) * settings.x) / 100,
    top: ((height - cropHeight) * settings.y) / 100,
    width: cropWidth,
    height: cropHeight,
  };
}

export function photoPixelLength(length: number) {
  // Restore integral dimensions lost to floating-point arithmetic before flooring.
  return Math.max(1, Math.floor(length + length * Number.EPSILON * 4));
}
