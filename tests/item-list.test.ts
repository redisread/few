import { env } from "cloudflare:workers";
import { itemInputSchema } from "@few/api/item-input";
import { expect, it } from "vitest";
import { bootstrap } from "../apps/server/src/services/bootstrap";
import { listItems } from "../apps/server/src/services/item-list";
import { createItem } from "../apps/server/src/services/items";
import { createScene } from "../apps/server/src/services/scenes";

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
  const pageTwo = await listItems(env.DB, userId, { limit: 2, page: 2, season: "spring" });
  expect(pageTwo.items).toHaveLength(1);
  expect(pageTwo.totalCount).toBe(3);
  expect(pageTwo.nextCursor).toBeNull();
  const cursorWins = await listItems(env.DB, userId, {
    limit: 2,
    page: 99,
    cursor: first.nextCursor ?? undefined,
    season: "spring",
  });
  expect(cursorWins.items).toHaveLength(1);
  expect(
    (await listItems(env.DB, userId, { limit: 2, page: 99, season: "spring" })).items,
  ).toHaveLength(0);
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

it("季节任一匹配且在分页前与类型相交，多季节衣物不重复计数", async () => {
  const userId = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO user(id,name,email) VALUES(?,?,?)")
    .bind(userId, "季节", `${userId}@example.com`)
    .run();
  await bootstrap(env.DB, userId);
  const entries = [
    ["春", "top_shirt", ["spring"]],
    ["秋", "top_shirt", ["autumn"]],
    ["春秋", "top_shirt", ["spring", "autumn"]],
    ["冬", "top_shirt", ["winter"]],
    ["未标注", "top_shirt", []],
    ["春裤", "bottom_trousers", ["spring"]],
  ] as const;
  for (const [revision, [name, typeId, seasons]] of entries.entries()) {
    await createItem(env.DB, userId, revision, itemInputSchema.parse({ name, typeId, seasons }));
  }
  const query = { limit: 2, season: "spring,autumn", type: "top_shirt" };
  const first = await listItems(env.DB, userId, query);
  expect(first.totalCount).toBe(3);
  expect(first.currentCount).toBe(6);
  expect(first.items).toHaveLength(2);
  expect(first.nextCursor).toBeTruthy();
  const next = await listItems(env.DB, userId, { ...query, cursor: first.nextCursor ?? undefined });
  expect(next.totalCount).toBe(3);
  expect(next.nextCursor).toBeNull();
  expect([...first.items, ...next.items].map((i) => i.name).sort()).toEqual(["春", "春秋", "秋"]);
  expect((await listItems(env.DB, userId, { limit: 30 })).totalCount).toBe(6);
  expect((await listItems(env.DB, crypto.randomUUID(), query)).totalCount).toBe(0);
});
