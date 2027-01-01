import { ApiError, type Client } from "./api.ts";

export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
export const MAX_PHOTOS = 5;
export type UploadPhoto = {
  key: string;
  bytes: Uint8Array;
  contentType?: "image/jpeg" | "image/png" | "image/webp";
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
    async function allocate() {
      const slot = await api.allocateAsset(signal);
      signal.throwIfAborted();
      update(photo.key, { slot });
      return slot;
    }

    const slot = photo.slot ?? (await allocate());
    let ready: string;
    if (photo.slot && (await api.hasAsset(slot, signal))) {
      ready = slot;
    } else {
      try {
        ready = await api.uploadAsset(slot, photo.bytes, signal, photo.contentType);
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 409 || !photo.slot) throw error;
        // A slot rejected after an earlier attempt may have finished or been consumed.
        // Recheck before allocating one replacement for a missing photo.
        ready = (await api.hasAsset(slot, signal))
          ? slot
          : await api.uploadAsset(await allocate(), photo.bytes, signal, photo.contentType);
      }
    }
    signal.throwIfAborted();
    update(photo.key, { ready });
    ids.push(ready);
  }
  return ids;
}
