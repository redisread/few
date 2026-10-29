import { env } from "cloudflare:workers";
import { itemInputSchema } from "@palette/api/item-input";
import { expect, it } from "vitest";
import { initializeRevision } from "../apps/web/src/server/db/commit";
import { deleteOutfit } from "../apps/web/src/server/services/deletions";
import { updateItem } from "../apps/web/src/server/services/item-edit";
import { createItem, getItem } from "../apps/web/src/server/services/items";
import { getOutfit } from "../apps/web/src/server/services/outfit-read";
import { saveOutfit } from "../apps/web/src/server/services/outfits";
import { previewTypeChange } from "../apps/web/src/server/services/type-changes";

it("类型冲突必须全部解决；含回收站穿搭，一次提交只移除关系", async () => {
  const userId = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO user(id,name,email) VALUES(?,?,?)")
    .bind(userId, "类型", `${userId}@example.com`)
    .run();
  await initializeRevision(env.DB, userId);
  const a = await createItem(
    env.DB,
    userId,
    0,
    itemInputSchema.parse({ name: "上装", typeId: "top_shirt" }),
  );
  const b = await createItem(
    env.DB,
    userId,
    1,
    itemInputSchema.parse({ name: "下装", typeId: "bottom_trousers" }),
  );
  const one = await saveOutfit(env.DB, userId, 2, {
    name: "在用组合",
    itemIds: [a.id, b.id],
    imageId: null,
  });
  const two = await saveOutfit(env.DB, userId, 3, {
    name: "回收站组合",
    itemIds: [a.id, b.id],
    imageId: null,
  });
  await deleteOutfit(env.DB, userId, two.id, 4);
  const plan = await previewTypeChange(env.DB, userId, a.id, "bottom_skirt");
  expect(plan.revision).toBe(5);
  expect(plan.outfits).toHaveLength(2);
  expect(plan.outfits.find((row) => row.id === two.id)?.deleted).toBe(true);
  expect(plan.outfits.every((row) => row.conflicts.length === 1)).toBe(true);
  const changed = itemInputSchema.parse({ name: "改为裙装", typeId: "bottom_skirt" });
  await expect(
    updateItem(env.DB, userId, a.id, 5, changed, [{ outfitId: one.id, keepItemIds: [a.id] }]),
  ).rejects.toThrow("冲突");
  expect((await getItem(env.DB, userId, a.id))?.typeId).toBe("top_shirt");
  const resolutions = [
    { outfitId: one.id, keepItemIds: [a.id] },
    { outfitId: two.id, keepItemIds: [b.id] },
  ];
  await expect(updateItem(env.DB, userId, a.id, 4, changed, resolutions)).rejects.toThrow(
    "衣橱已发生变化",
  );
  await expect(
    updateItem(env.DB, userId, a.id, 5, changed, [
      ...resolutions.slice(0, 1),
      { outfitId: two.id, keepItemIds: [crypto.randomUUID()] },
    ]),
  ).rejects.toThrow("原有单品");
  await expect(
    updateItem(
      env.DB,
      userId,
      a.id,
      5,
      { ...changed, imageIds: [crypto.randomUUID()] },
      resolutions,
    ),
  ).rejects.toThrow();
  expect((await getItem(env.DB, userId, a.id))?.typeId).toBe("top_shirt");
  expect((await getOutfit(env.DB, userId, one.id))?.items).toHaveLength(2);
  expect(
    await env.DB.prepare("SELECT revision FROM wardrobe_revisions WHERE user_id=?")
      .bind(userId)
      .first("revision"),
  ).toBe(5);
  const result = await updateItem(env.DB, userId, a.id, 5, changed, resolutions);
  expect(result.revision).toBe(6);
  expect((await getOutfit(env.DB, userId, one.id))?.items.map((row) => row.id)).toEqual([a.id]);
  expect(await getOutfit(env.DB, userId, two.id)).toBeNull();
  expect(
    await env.DB.prepare("SELECT item_id FROM outfit_items WHERE user_id=? AND outfit_id=?")
      .bind(userId, two.id)
      .first("item_id"),
  ).toBe(b.id);
  expect(await getItem(env.DB, userId, b.id)).not.toBeNull();
  await expect(previewTypeChange(env.DB, "other", a.id, "bottom_skirt")).rejects.toThrow("不存在");
});
