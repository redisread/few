import assert from "node:assert/strict";
import sharp from "sharp";
import { account, origin as backend, password } from "./local-accounts.mjs";

export async function seedOutfit(name, effectPhoto) {
  const first = await account();
  const second = await account();
  const signIn = await fetch(`${backend}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { Origin: backend, "Content-Type": "application/json" },
    body: JSON.stringify({ email: first, password, rememberMe: true }),
    redirect: "error",
  });
  assert.equal(signIn.status, 200);
  const cookie = signIn.headers
    .getSetCookie()
    .find((value) => value.startsWith("better-auth.session_token="))
    ?.split(";")[0];
  assert.ok(cookie);
  await signIn.body?.cancel();

  async function api(path, body) {
    const response = await fetch(backend + path, {
      method: body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined,
      headers: { Origin: backend, "Content-Type": "application/json", Cookie: cookie },
      redirect: "error",
    });
    assert.ok(response.ok, `${path}: ${response.status}`);
    return response.json();
  }

  async function readPhoto(id) {
    const response = await fetch(`${backend}/api/assets/${id}/content`, {
      headers: { Cookie: cookie },
      redirect: "error",
    });
    assert.equal(response.status, 200);
    return Buffer.from(await response.arrayBuffer());
  }

  async function uploadPhoto(jpeg) {
    const { id } = await api("/api/assets", {});
    const uploaded = await fetch(`${backend}/api/assets/${id}/content`, {
      method: "PUT",
      headers: { Origin: backend, "Content-Type": "image/jpeg", Cookie: cookie },
      body: jpeg,
      redirect: "error",
    });
    assert.equal(uploaded.status, 200);
    await uploaded.body?.cancel();
    return { id, jpeg };
  }

  function solidPhoto(background) {
    return sharp({ create: { width: 37, height: 23, channels: 3, background } })
      .jpeg()
      .toBuffer();
  }

  let { revision } = await api("/api/bootstrap", {});
  const { id: imageId, jpeg } = await uploadPhoto(effectPhoto ?? (await solidPhoto("#45678a")));
  const { id: garmentPhotoId } = await uploadPhoto(await solidPhoto("#976c38"));
  const itemIds = [];
  for (const [name, typeId] of [
    ["第二层衬衫", "top_shirt"],
    ["第一层衬衫", "top_shirt"],
    ["合成试穿长裤", "bottom_trousers"],
    ["合成试穿鞋", "shoes_sneakers"],
  ]) {
    const item = await api("/api/items", {
      revision,
      item: { name, typeId, imageIds: itemIds.length ? [] : [garmentPhotoId] },
    });
    revision = item.revision;
    itemIds.push(item.id);
  }
  const source = await api("/api/outfits", { revision, outfit: { name, itemIds, imageId } });
  return { first, second, api, readPhoto, source, itemIds, imageId, jpeg };
}
