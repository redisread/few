import { env } from "cloudflare:workers";
import { itemInputSchema } from "@palette/api/item-input";
import { expect, it } from "vitest";
import { initializeRevision } from "../apps/web/src/server/db/commit";
import { clearItem, restoreClearance } from "../apps/web/src/server/services/clearances";
import { deleteItem } from "../apps/web/src/server/services/deletions";
import { createItem } from "../apps/web/src/server/services/items";
import { listClearances, listTrash } from "../apps/web/src/server/services/lifecycle-read";
import { restoreDeleted } from "../apps/web/src/server/services/restorations";
import { listTrashBatches } from "../apps/web/src/server/services/trash-batches";

it("历史分页不重复，已删除内容仅在回收站展示，旧事件仍可查询", async () => {
  const userId = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO user(id,name,email) VALUES(?,?,?)")
    .bind(userId, "历史", `${userId}@example.com`)
    .run();
  await initializeRevision(env.DB, userId);
  const item = await createItem(
    env.DB,
    userId,
    0,
    itemInputSchema.parse({ name: "旧衣物", typeId: "top_shirt" }),
  );
  await clearItem(env.DB, userId, item.id, {
    revision: 1,
    clearedOn: "2026-10-25",
    disposition: "sold",
    reason: null,
  });
  await restoreClearance(env.DB, userId, item.id, 2);
  await clearItem(env.DB, userId, item.id, {
    revision: 3,
    clearedOn: "2026-10-25",
    disposition: "donated",
    reason: null,
  });
  const current = await listClearances(env.DB, userId, { limit: 10, scope: "current" });
  expect(current.entries).toHaveLength(1);
  const first = await listClearances(env.DB, userId, { limit: 1, scope: "all" });
  expect(first.nextCursor).not.toBeNull();
  const second = await listClearances(env.DB, userId, {
    limit: 1,
    scope: "all",
    cursor: first.nextCursor ?? undefined,
  });
  expect(second.entries).toHaveLength(1);
  expect(second.entries[0]?.id).not.toBe(first.entries[0]?.id);
  expect(second.nextCursor).toBeNull();
  const batch = await deleteItem(env.DB, userId, item.id, 4, false);
  expect((await listClearances(env.DB, userId, { limit: 10, scope: "all" })).entries).toHaveLength(
    0,
  );
  const batches = await listTrashBatches(env.DB, userId, { limit: 1 });
  expect(batches.batches[0]?.entries[0]?.id).toBe(item.id);
  expect(batches.counts.items).toBe(1);
  expect((await listTrashBatches(env.DB, "other", { limit: 1 })).batches).toHaveLength(0);
  const trash = await listTrash(env.DB, userId, { limit: 1, kind: "item" });
  expect(trash.entries[0]?.batchId).toBe(batch.batchId);
  expect(trash.entries[0]?.id).toBe(item.id);
  expect((await listTrash(env.DB, "other", { limit: 10, kind: "item" })).entries).toHaveLength(0);
  await expect(
    listTrash(env.DB, userId, { limit: 10, kind: "item", cursor: "bad" }),
  ).rejects.toThrow("游标");
  await restoreDeleted(env.DB, userId, { kind: "batch", id: batch.batchId }, 5);
  expect((await listTrash(env.DB, userId, { limit: 10, kind: "item" })).entries).toHaveLength(0);
  expect((await listClearances(env.DB, userId, { limit: 10, scope: "all" })).entries).toHaveLength(
    2,
  );
  expect(
    (await listClearances(env.DB, userId, { limit: 10, scope: "current" })).entries,
  ).toHaveLength(0);
});

it("批次分页保留全部联动成员，部分恢复后的跨批次依赖正确", async () => {
  const { saveOutfit } = await import("../apps/web/src/server/services/outfits");
  const userId = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO user(id,name,email) VALUES(?,?,?)")
    .bind(userId, "批次", `${userId}@example.com`)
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
  await saveOutfit(env.DB, userId, 2, { name: "组合一", itemIds: [a.id, b.id], imageId: null });
  await saveOutfit(env.DB, userId, 3, { name: "组合二", itemIds: [a.id, b.id], imageId: null });
  const batchA = await deleteItem(env.DB, userId, a.id, 4, true);
  await deleteItem(env.DB, userId, b.id, 5, false);
  const first = await listTrashBatches(env.DB, userId, { limit: 1 });
  expect(first.batches).toHaveLength(1);
  expect(first.nextCursor).not.toBeNull();
  const second = await listTrashBatches(env.DB, userId, {
    limit: 1,
    cursor: first.nextCursor ?? undefined,
  });
  expect(second.nextCursor).toBeNull();
  expect(first.batches[0]?.id).not.toBe(second.batches[0]?.id);
  const together = [...first.batches, ...second.batches].find(
    (batch) => batch.id === batchA.batchId,
  );
  expect(together?.entries).toHaveLength(3);
  expect(
    together?.entries
      .filter((entry) => entry.kind === "outfit")
      .every((entry) => entry.dependencies.length === 2),
  ).toBe(true);
  await restoreDeleted(env.DB, userId, { kind: "batch", id: batchA.batchId }, 6);
  const partial = await listTrashBatches(env.DB, userId, { limit: 10 });
  const remaining = partial.batches.find((batch) => batch.id === batchA.batchId);
  expect(remaining?.entries).toHaveLength(2);
  expect(
    remaining?.entries.every(
      (entry) => entry.dependencies.length === 1 && entry.dependencies[0]?.id === b.id,
    ),
  ).toBe(true);
  expect(partial.counts).toEqual({ items: 1, outfits: 2 });
});
