import { env } from "cloudflare:workers";
import { bootstrapSchema, itemResponseSchema } from "@palette/api/item-contracts";
import { itemInputSchema } from "@palette/api/item-input";
import {
  assetSchema,
  clearancePageSchema,
  createdSchema,
  impactSchema,
  mutationSchema,
  outfitResponseSchema,
  outfitsSchema,
  profileReplySchema,
  restoreSchema,
  statsSchema,
  trashBatchesSchema,
  trashPageSchema,
  typePlanSchema,
} from "@palette/api/responses";
import { expect, it } from "vitest";
import { createApi } from "../apps/mobile/src/data/api";
import { itemEditResponseSchema } from "../apps/mobile/src/features/wardrobe/item-edit-contract";
import { createWardrobeReader } from "../apps/mobile/src/features/wardrobe/reader";
import { app } from "../apps/worker/src/index";
import { imageBytes } from "./fixtures/image";

const origin = "http://localhost:5173";
async function account() {
  const email = `native-read-${crypto.randomUUID()}@example.com`;
  const body = { email, password: "native-read-password-42", name: "原生读取" };
  const signup = await app.request(
    `${origin}/api/auth/sign-up/email`,
    {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify(body),
    },
    env,
  );
  const { user } = await signup.json<{ user: { id: string } }>();
  await env.DB.prepare("UPDATE user SET email_verified=1 WHERE id=?").bind(user.id).run();
  const login = await app.request(
    `${origin}/api/auth/sign-in/email`,
    {
      method: "POST",
      headers: { "expo-origin": "palette://", "content-type": "application/json" },
      body: JSON.stringify(body),
    },
    env,
  );
  expect(login.status).toBe(200);
  return {
    id: user.id,
    cookie: login.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; "),
  };
}
it("原生真实闭环：上传编辑、类型冲突、穿搭收藏、清理恢复、联动回收、统计与资料", async () => {
  const owner = await account();
  const api = createApi({
    baseURL: origin,
    getCookie: async () => owner.cookie,
    fetch: async (input, init) =>
      app.request(input instanceof URL ? input.toString() : input, init, env),
  });
  const b = await api.request("/api/bootstrap", bootstrapSchema, { method: "POST", body: {} });
  const scene = b.scenes[0];
  if (!scene) throw Error("bootstrap缺少默认场景");
  let revision = b.revision;
  const slot = await api.request("/api/assets", assetSchema, { method: "POST", body: {} });
  await api.request(`/api/assets/${slot.id}/content`, assetSchema, {
    method: "PUT",
    bytes: imageBytes(),
  });
  const top = await api.request("/api/items", createdSchema, {
    method: "POST",
    body: {
      revision,
      item: {
        name: "原生上装",
        typeId: "top_shirt",
        imageIds: [slot.id],
        priceFen: 1999,
        seasons: ["summer"],
        sceneIds: [scene.id],
      },
    },
  });
  revision = top.revision;
  const editingResponse = await app.request(
    `${origin}/api/items/${top.id}`,
    { headers: { cookie: owner.cookie } },
    env,
  );
  expect(editingResponse.status).toBe(200);
  const editingJson = await editingResponse.json<{ item: { cleared: boolean } }>();
  expect(editingJson.item.cleared).toBe(false);
  const editor = itemEditResponseSchema.parse(editingJson);
  const changed = { ...editor.input, name: "原生上装改名", imageIds: [] };
  expect(itemInputSchema.safeParse({ ...changed, cleared: false }).success).toBe(false);
  const savedItem = await api.request(`/api/items/${top.id}`, mutationSchema, {
    method: "PATCH",
    body: {
      revision: editor.revision,
      item: { ...itemInputSchema.parse(changed), imageIds: editor.input.imageIds },
    },
  });
  revision = savedItem.revision;
  expect((await api.request(`/api/items/${top.id}`, itemResponseSchema)).item.name).toBe(
    "原生上装改名",
  );
  const bottom = await api.request("/api/items", createdSchema, {
    method: "POST",
    body: { revision, item: { name: "原生下装", typeId: "bottom_trousers" } },
  });
  revision = bottom.revision;
  const reader = createWardrobeReader({
    baseURL: origin,
    getCookie: async () => owner.cookie,
    fetch: async (input, init) =>
      app.request(input instanceof URL ? input.toString() : input, init, env),
  });
  const filtered = await reader.list(
    "",
    null,
    new AbortController().signal,
    new URLSearchParams({
      category: "top",
      type: "top_shirt",
      season: "summer",
      scene: scene.id,
    }).toString(),
  );
  expect(filtered.items.map((i) => i.id)).toEqual([top.id]);
  expect(
    (await reader.list("", null, new AbortController().signal, "type=top_tshirt")).items,
  ).toHaveLength(0);

  const outfit = await api.request("/api/outfits", createdSchema, {
    method: "POST",
    body: {
      revision,
      outfit: { name: "原生组合", itemIds: [top.id, bottom.id], imageId: slot.id },
    },
  });
  revision = outfit.revision;
  expect((await api.request(`/api/outfits/${outfit.id}`, outfitResponseSchema)).outfit.status).toBe(
    "draft",
  );
  const f = await api.request(`/api/outfits/${outfit.id}/favorite`, mutationSchema, {
    method: "POST",
    body: { revision, favorite: true },
  });
  revision = f.revision;
  expect((await api.request("/api/outfits?filter=favorite", outfitsSchema)).outfits).toHaveLength(
    1,
  );
  const plan = await api.request(
    `/api/items/${top.id}/type-change?typeId=bottom_shorts`,
    typePlanSchema,
  );
  expect(plan.outfits[0]?.conflicts).toHaveLength(1);
  await expect(
    api.request(`/api/items/${top.id}`, mutationSchema, {
      method: "PATCH",
      body: { revision, item: { name: "改类型", typeId: "bottom_shorts", imageIds: [slot.id] } },
    }),
  ).rejects.toMatchObject({ status: 409 });
  const edited = await api.request(`/api/items/${top.id}`, mutationSchema, {
    method: "PATCH",
    body: {
      revision,
      item: { name: "改类型", typeId: "bottom_shorts", imageIds: [slot.id], priceFen: 1999 },
      resolutions: [{ outfitId: outfit.id, keepItemIds: [top.id] }],
    },
  });
  revision = edited.revision;
  await expect(
    api.request("/api/items", createdSchema, {
      method: "POST",
      body: { revision: revision - 1, item: { name: "不应新增", typeId: "top_shirt" } },
    }),
  ).rejects.toMatchObject({ status: 409 });
  expect((await api.request(`/api/items/${top.id}`, itemResponseSchema)).item.name).toBe("改类型");
  const impact = await api.request(`/api/items/${top.id}/impact`, impactSchema);
  expect(impact.outfits).toHaveLength(1);
  const cleared = await api.request(`/api/items/${top.id}/clearance`, mutationSchema, {
    method: "POST",
    body: {
      revision: impact.revision,
      clearedOn: "2026-10-31",
      disposition: "donated",
      reason: "测试",
    },
  });
  revision = cleared.revision;
  expect(
    (await api.request("/api/clearances?scope=current", clearancePageSchema)).entries,
  ).toHaveLength(1);
  expect((await api.request(`/api/outfits/${outfit.id}`, outfitResponseSchema)).outfit.status).toBe(
    "invalid",
  );
  const restored = await api.request(`/api/items/${top.id}/clearance/restore`, mutationSchema, {
    method: "POST",
    body: { revision },
  });
  revision = restored.revision;
  await api.request(`/api/items/${top.id}/delete`, mutationSchema, {
    method: "POST",
    body: { revision, cascade: true },
  });
  expect(
    (await api.request("/api/trash?kind=item", trashPageSchema)).entries.map((e) => e.id),
  ).toEqual([top.id]);
  expect(
    (await api.request("/api/trash?kind=outfit", trashPageSchema)).entries.map((e) => e.id),
  ).toEqual([outfit.id]);
  const trash = await api.request("/api/trash/batches", trashBatchesSchema);
  const batch = trash.batches[0];
  expect(batch?.entries).toHaveLength(2);
  const preview = await api.request(`/api/trash/batch/${batch?.id}/preview`, restoreSchema);
  expect(preview.restoredItems).toHaveLength(1);
  expect(preview.restoredOutfits).toHaveLength(1);
  const recovered = await api.request(`/api/trash/batch/${batch?.id}/restore`, restoreSchema, {
    method: "POST",
    body: { revision: preview.revision },
  });
  expect(recovered.blockedOutfits).toEqual([]);
  expect((await api.request("/api/stats", statsSchema)).current.count).toBe(2);
  expect(
    (
      await api.request("/api/auth/update-user", profileReplySchema, {
        method: "POST",
        body: { name: "原生昵称" },
      })
    ).status,
  ).toBe(true);
  const denied = await app.request(
    `${origin}/api/items`,
    {
      method: "POST",
      headers: {
        cookie: owner.cookie,
        origin: "https://attacker.example",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        revision: recovered.revision,
        item: { name: "攻击", typeId: "top_shirt" },
      }),
    },
    env,
  );
  expect(denied.status).toBe(403);
  const noOrigin = await app.request(
    `${origin}/api/bootstrap`,
    { method: "POST", headers: { cookie: owner.cookie, "expo-origin": "palette://" } },
    env,
  );
  expect(noOrigin.status).toBe(403);
});
