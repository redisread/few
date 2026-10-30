import { assetSchema } from "@palette/api/responses";
import type { ApiClient } from "../../data/api";
export type DraftImage = { key: string; id?: string; uri?: string };
export async function uploadDraftImages(
  api: ApiClient,
  images: DraftImage[],
  ready: (key: string, id: string) => void,
  signal: AbortSignal,
  read: (uri: string) => Promise<Uint8Array>,
) {
  const ids: string[] = [];
  for (const image of images) {
    signal.throwIfAborted();
    if (image.id) {
      ids.push(image.id);
      continue;
    }
    if (!image.uri) throw Error("请重新选择图片");
    const bytes = await read(image.uri);
    if (bytes.byteLength > 8 * 1024 * 1024) throw Error("处理后的图片仍超过8MB，请选择更小的图片");
    const slot = await api.request("/api/assets", assetSchema, {
      method: "POST",
      body: {},
      signal,
    });
    const result = await api.request(`/api/assets/${slot.id}/content`, assetSchema, {
      method: "PUT",
      bytes,
      signal,
    });
    ready(image.key, result.id);
    ids.push(result.id);
  }
  return ids;
}
