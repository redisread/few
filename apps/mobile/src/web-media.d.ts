import type { CropSettings } from "./photo-crop.ts";

export function renderWebPhoto(file: Blob, settings: CropSettings): Promise<Blob>;
