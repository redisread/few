import { api } from "../../lib/http";
export const assetUrl = (id: string) => `/api/assets/${encodeURIComponent(id)}/content`;
export async function uploadImage(blob: Blob) {
  const slot = await api<{ id: string }>("/assets", { method: "POST" });
  await api(`/assets/${encodeURIComponent(slot.id)}/content`, {
    method: "PUT",
    headers: { "content-type": blob.type },
    body: blob,
  });
  return slot.id;
}
