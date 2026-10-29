import { env } from "cloudflare:workers";
import { itemInputSchema } from "@palette/api/item-input";
import { expect, it } from "vitest";
import { bootstrap } from "../apps/web/src/server/services/bootstrap";
import { listItems } from "../apps/web/src/server/services/item-list";
import { createItem } from "../apps/web/src/server/services/items";
import { createScene } from "../apps/web/src/server/services/scenes";

it("游标列表无重复，组合属性不放大条数，通配符当文字查询", async () => {
  const userId = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO user(id,name,email) VALUES(?,?,?)")
    .bind(userId, "测试", `${userId}@example.com`)
    .run();
  const initial = await bootstrap(env.DB, userId);
  for (let i = 0; i < 3; i++)
    await createItem(
      env.DB,
      userId,
      i,
      itemInputSchema.parse({
        name: i === 0 ? "100%_!棉" : "棉",
        typeId: "top_shirt",
        seasons: ["spring", "summer"],
        sceneIds: initial.scenes.map((scene) => scene.id),
      }),
    );
  const first = await listItems(env.DB, userId, { limit: 2, season: "spring" });
  expect(first.items).toHaveLength(2);
  expect(first.totalCount).toBe(3);
  expect(first.currentCount).toBe(3);
  expect(first.items[0]?.seasons).toEqual(["spring", "summer"]);
  expect(first.items[0]?.sceneIds).toHaveLength(initial.scenes.length);
  expect(first.nextCursor).toBeTruthy();
  const next = await listItems(env.DB, userId, {
    limit: 2,
    season: "spring",
    cursor: first.nextCursor ?? undefined,
  });
  expect(next.items).toHaveLength(1);
  expect(next.totalCount).toBe(3);
  expect(next.nextCursor).toBeNull();
  expect(new Set([...first.items, ...next.items].map((item) => item.id)).size).toBe(3);
  expect((await listItems(env.DB, userId, { limit: 30, q: "%_!" })).items).toHaveLength(1);
  expect((await listItems(env.DB, userId, { limit: 30, category: "shoes" })).items).toHaveLength(0);
  await expect(listItems(env.DB, userId, { limit: 30, cursor: "garbage" })).rejects.toThrow(
    "游标无效",
  );
});
it("场景名称按 Unicode 和大小写去重，重复创建不消耗版本", async () => {
  const userId = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO user(id,name,email) VALUES(?,?,?)")
    .bind(userId, "测试", `${userId}@example.com`)
    .run();
  await bootstrap(env.DB, userId);
  await createScene(env.DB, userId, 0, "ＴＲＡＶＥＬ");
  await expect(createScene(env.DB, userId, 1, " travel ")).rejects.toThrow("已存在");
  const state = await bootstrap(env.DB, userId);
  expect(state.revision).toBe(1);
  expect(state.scenes).toHaveLength(5);
});
