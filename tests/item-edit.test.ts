import { env } from "cloudflare:workers";
import { itemInputSchema } from "@palette/api/item-input";
import { expect, it } from "vitest";
import { initializeRevision } from "../apps/web/src/server/db/commit";
import { allocateAsset, uploadAsset } from "../apps/web/src/server/services/assets";
import { copyItem, updateItem } from "../apps/web/src/server/services/item-edit";
import { createItem, getItem } from "../apps/web/src/server/services/items";
import { imageBytes } from "./fixtures/image";

it("复制包含属性和图片，副本换图不改原件，旧版本编辑不覆盖", async () => {
  const userId = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO user(id,name,email) VALUES(?,?,?)")
    .bind(userId, "复制测试", `${userId}@example.com`)
    .run();
  await initializeRevision(env.DB, userId);
  const photo = await allocateAsset(env.DB, userId);
  await uploadAsset(env, userId, photo.id, async () => imageBytes());
  const input = itemInputSchema.parse({
    name: "原件",
    typeId: "top_shirt",
    imageIds: [photo.id],
    seasons: ["spring"],
    priceFen: 3000,
  });
  const original = await createItem(env.DB, userId, 0, input);
  const copy = await copyItem(env.DB, userId, original.id, 1);
  const source = await getItem(env.DB, userId, original.id);
  const duplicate = await getItem(env.DB, userId, copy.id);
  expect(duplicate).toMatchObject({
    name: "原件（副本）",
    imageIds: [photo.id],
    priceFen: 3000,
    seasons: ["spring"],
  });
  const replacement = await allocateAsset(env.DB, userId);
  await uploadAsset(env, userId, replacement.id, async () => imageBytes());
  await updateItem(env.DB, userId, copy.id, 2, {
    ...input,
    name: "修改后的副本",
    imageIds: [replacement.id],
  });
  expect((await getItem(env.DB, userId, original.id))?.imageIds).toEqual(source?.imageIds);
  expect((await getItem(env.DB, userId, copy.id))?.imageIds).toEqual([replacement.id]);
  await expect(updateItem(env.DB, userId, copy.id, 2, input)).rejects.toThrow("衣橱已发生变化");
  expect((await getItem(env.DB, userId, copy.id))?.name).toBe("修改后的副本");
  await expect(updateItem(env.DB, "another-user", original.id, 3, input)).rejects.toThrow(
    "衣物不存在",
  );
});
