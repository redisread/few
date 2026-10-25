import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { initializeRevision } from "../src/server/db/commit";
import { clearItem, restoreClearance } from "../src/server/services/clearances";
import { deleteItem } from "../src/server/services/deletions";
import { createItem } from "../src/server/services/items";
import { listClearances, listTrash } from "../src/server/services/lifecycle-read";
import { restoreDeleted } from "../src/server/services/restorations";
import { itemInputSchema } from "../src/shared/item-input";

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
