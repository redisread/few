import { env } from "cloudflare:workers";
import { itemInputSchema } from "@palette/api/item-input";
import { expect, it } from "vitest";
import { initializeRevision } from "../apps/web/src/server/db/commit";
import { createItem, getItem } from "../apps/web/src/server/services/items";

async function owner() {
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO user(id,name,email) VALUES(?,?,?)")
    .bind(id, "录入测试", `${id}@example.com`)
    .run();
  await initializeRevision(env.DB, id);
  return id;
}
it("新增后读取真实属性，其他用户无法读取；旧版本新增不留下孤立实体", async () => {
  const userId = await owner();
  const input = itemInputSchema.parse({
    name: "衬衫",
    typeId: "top_shirt",
    priceFen: 0,
    seasons: ["spring", "autumn"],
  });
  const result = await createItem(env.DB, userId, 0, input);
  expect(result.revision).toBe(1);
  expect(await getItem(env.DB, userId, result.id)).toMatchObject({
    name: "衬衫",
    priceFen: 0,
    seasons: ["autumn", "spring"],
  });
  expect(await getItem(env.DB, await owner(), result.id)).toBeNull();
  await expect(createItem(env.DB, userId, 0, input)).rejects.toThrow("衣橱已发生变化");
  expect(
    await env.DB.prepare("SELECT COUNT(*) AS count FROM items WHERE user_id=?")
      .bind(userId)
      .first(),
  ).toEqual({ count: 1 });
});
it("伪造场景不会留下衣物或消耗版本", async () => {
  const userId = await owner();
  const input = itemInputSchema.parse({
    name: "衣物",
    typeId: "top_tshirt",
    sceneIds: [crypto.randomUUID()],
  });
  await expect(createItem(env.DB, userId, 0, input)).rejects.toThrow();
  expect(
    await env.DB.prepare("SELECT revision FROM wardrobe_revisions WHERE user_id=?")
      .bind(userId)
      .first(),
  ).toEqual({ revision: 0 });
  expect(
    await env.DB.prepare("SELECT COUNT(*) AS count FROM items WHERE user_id=?")
      .bind(userId)
      .first(),
  ).toEqual({ count: 0 });
});
