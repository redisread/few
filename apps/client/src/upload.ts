import type { Client } from "./api.ts";

export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
export const MAX_PHOTOS = 5;
export type UploadPhoto = {
  key: string;
  bytes: Uint8Array;
  slot?: string;
  ready?: string;
};

export async function uploadPhotos(
  api: Pick<Client, "allocateAsset" | "uploadAsset" | "hasAsset">,
  photos: readonly UploadPhoto[],
  update: (key: string, patch: Partial<Pick<UploadPhoto, "slot" | "ready">>) => void,
  signal: AbortSignal,
) {
  if (
    photos.length > MAX_PHOTOS ||
    photos.some(({ bytes }) => !bytes.length || bytes.length > MAX_PHOTO_BYTES)
  ) {
    throw new Error("每次最多添加 5 张图片，每张最大 8 MB");
  }

  const ids: string[] = [];
  for (const photo of photos) {
    signal.throwIfAborted();
    if (photo.ready) {
      ids.push(photo.ready);
      continue;
    }
    const slot = photo.slot ?? (await api.allocateAsset(signal));
    signal.throwIfAborted();
    if (!photo.slot) update(photo.key, { slot });
    const ready =
      photo.slot && (await api.hasAsset(slot, signal))
        ? slot
        : await api.uploadAsset(slot, photo.bytes, signal);
    signal.throwIfAborted();
    update(photo.key, { ready });
    ids.push(ready);
  }
  return ids;
}
