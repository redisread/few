import { env } from "cloudflare:workers";
import { itemInputSchema } from "@palette/api/item-input";
import { expect, it } from "vitest";
import { initializeRevision } from "../apps/web/src/server/db/commit";
import { clearItem, restoreClearance } from "../apps/web/src/server/services/clearances";
import { deleteItem, deleteOutfit } from "../apps/web/src/server/services/deletions";
import { createItem, getItem } from "../apps/web/src/server/services/items";
import { getOutfit } from "../apps/web/src/server/services/outfit-read";
import { saveOutfit } from "../apps/web/src/server/services/outfits";
import { previewRestoration, restoreDeleted } from "../apps/web/src/server/services/restorations";

async function owner() {
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO user(id,name,email) VALUES(?,?,?)")
    .bind(id, "生命周期", `${id}@example.com`)
    .run();
  await initializeRevision(env.DB, id);
  return id;
}
it("重复清理保留历史；删除后恢复统一在用，原穿搭自动重算", async () => {
  const userId = await owner();
  const item = await createItem(
    env.DB,
    userId,
    0,
    itemInputSchema.parse({ name: "衬衫", typeId: "top_shirt" }),
  );
  const outfit = await saveOutfit(env.DB, userId, 1, {
    name: "草稿",
    itemIds: [item.id],
    imageId: null,
  });
  await clearItem(env.DB, userId, item.id, {
    revision: 2,
    clearedOn: "2026-10-25",
    disposition: "donated",
    reason: null,
  });
  expect((await getOutfit(env.DB, userId, outfit.id))?.status).toBe("invalid");
  await restoreClearance(env.DB, userId, item.id, 3);
  expect((await getOutfit(env.DB, userId, outfit.id))?.status).toBe("draft");
  await clearItem(env.DB, userId, item.id, {
    revision: 4,
    clearedOn: "2026-10-25",
    disposition: "sold",
    reason: "重复清理",
  });
  const batch = await deleteItem(env.DB, userId, item.id, 5, true);
  expect(await getItem(env.DB, userId, item.id)).toBeNull();
  const restored = await restoreDeleted(env.DB, userId, { kind: "batch", id: batch.batchId }, 6);
  expect(restored.restoredItems.map((item) => item.id)).toEqual([item.id]);
  expect(restored.restoredOutfits.map((item) => item.id)).toEqual([outfit.id]);
  const events = await env.DB.prepare(
    "SELECT restore_source FROM item_clearances WHERE user_id=? ORDER BY created_at,id",
  )
    .bind(userId)
    .all();
  expect(events.results).toHaveLength(2);
  expect(new Set(events.results.map((row) => row.restore_source))).toEqual(
    new Set(["clearance_restore", "trash_restore"]),
  );
  expect((await getOutfit(env.DB, userId, outfit.id))?.status).toBe("draft");
});
it("批次部分恢复并报告外部依赖；旧删除与重新删除不能串批", async () => {
  const userId = await owner();
  const a = await createItem(
    env.DB,
    userId,
    0,
    itemInputSchema.parse({ name: "A", typeId: "top_shirt" }),
  );
  const b = await createItem(
    env.DB,
    userId,
    1,
    itemInputSchema.parse({ name: "B", typeId: "bottom_trousers" }),
  );
  const combined = await saveOutfit(env.DB, userId, 2, {
    name: "组合",
    itemIds: [a.id, b.id],
    imageId: null,
  });
  const older = await saveOutfit(env.DB, userId, 3, {
    name: "旧删除",
    itemIds: [a.id],
    imageId: null,
  });
  const oldBatch = await deleteOutfit(env.DB, userId, older.id, 4);
  await expect(deleteItem(env.DB, userId, a.id, 5, false)).rejects.toThrow("联动删除");
  const aBatch = await deleteItem(env.DB, userId, a.id, 5, true);
  const bBatch = await deleteItem(env.DB, userId, b.id, 6, false);
  const preview = await previewRestoration(env.DB, userId, { kind: "batch", id: aBatch.batchId });
  expect(preview.revision).toBe(7);
  expect(preview.restoredItems.map((row) => row.id)).toEqual([a.id]);
  expect(preview.blockedOutfits[0]?.dependencies.map((row) => row.id)).toEqual([b.id]);
  expect(await getItem(env.DB, userId, a.id)).toBeNull();
  const partial = await restoreDeleted(env.DB, userId, { kind: "batch", id: aBatch.batchId }, 7);
  expect(partial.restoredItems.map((row) => row.id)).toEqual([a.id]);
  expect(partial.restoredOutfits).toHaveLength(0);
  expect(partial.blockedOutfits[0]?.dependencies.map((row) => row.id)).toEqual([b.id]);
  expect(await getOutfit(env.DB, userId, older.id)).toBeNull();
  await restoreDeleted(env.DB, userId, { kind: "batch", id: bBatch.batchId }, 8);
  await restoreDeleted(env.DB, userId, { kind: "batch", id: aBatch.batchId }, 9);
  expect(await getOutfit(env.DB, userId, combined.id)).not.toBeNull();
  const newBatch = await deleteItem(env.DB, userId, a.id, 10, true);
  const oldRetry = await restoreDeleted(env.DB, userId, { kind: "batch", id: aBatch.batchId }, 11);
  expect(oldRetry.restoredItems).toHaveLength(0);
  expect(await getItem(env.DB, userId, a.id)).toBeNull();
  const blocked = await restoreDeleted(env.DB, userId, { kind: "batch", id: oldBatch.batchId }, 11);
  expect(blocked.blockedOutfits).toHaveLength(1);
  await expect(
    restoreDeleted(env.DB, "another-user", { kind: "batch", id: newBatch.batchId }, 0),
  ).rejects.toThrow("不存在");
  await expect(
    restoreDeleted(env.DB, userId, { kind: "batch", id: newBatch.batchId }, 10),
  ).rejects.toThrow("衣橱已发生变化");
});
it("单项恢复保留其他衣物清理状态；旧删除预览不能执行", async () => {
  const userId = await owner();
  const a = await createItem(
    env.DB,
    userId,
    0,
    itemInputSchema.parse({ name: "A", typeId: "top_shirt" }),
  );
  const b = await createItem(
    env.DB,
    userId,
    1,
    itemInputSchema.parse({ name: "B", typeId: "bottom_trousers" }),
  );
  const outfit = await saveOutfit(env.DB, userId, 2, {
    name: "组合",
    itemIds: [a.id, b.id],
    imageId: null,
  });
  await clearItem(env.DB, userId, b.id, {
    revision: 3,
    clearedOn: "2026-10-25",
    disposition: "other",
    reason: null,
  });
  await expect(deleteItem(env.DB, userId, a.id, 3, true)).rejects.toThrow("衣橱已发生变化");
  expect(await getOutfit(env.DB, userId, outfit.id)).not.toBeNull();
  await deleteItem(env.DB, userId, a.id, 4, true);
  const blocked = await restoreDeleted(env.DB, userId, { kind: "outfit", id: outfit.id }, 5);
  expect(blocked.revision).toBe(5);
  expect(blocked.blockedOutfits[0]?.dependencies.map((row) => row.id)).toEqual([a.id]);
  await restoreDeleted(env.DB, userId, { kind: "item", id: a.id }, 5);
  expect(await getOutfit(env.DB, userId, outfit.id)).toBeNull();
  await restoreDeleted(env.DB, userId, { kind: "outfit", id: outfit.id }, 6);
  expect((await getOutfit(env.DB, userId, outfit.id))?.status).toBe("invalid");
});
it("恢复中途 SQL 失败会回滚衣物、清理事件和 revision", async () => {
  const userId = await owner();
  const item = await createItem(
    env.DB,
    userId,
    0,
    itemInputSchema.parse({ name: "回滚", typeId: "top_shirt" }),
  );
  const outfit = await saveOutfit(env.DB, userId, 1, {
    name: "组合",
    itemIds: [item.id],
    imageId: null,
  });
  await clearItem(env.DB, userId, item.id, {
    revision: 2,
    clearedOn: "2026-10-25",
    disposition: "donated",
    reason: null,
  });
  const batch = await deleteItem(env.DB, userId, item.id, 3, true);
  await env.DB.exec(
    "CREATE TRIGGER test_restore_failure BEFORE UPDATE OF restored_at ON outfit_deletions BEGIN SELECT RAISE(ABORT, 'test_restore_failure'); END",
  );
  try {
    await expect(
      restoreDeleted(env.DB, userId, { kind: "batch", id: batch.batchId }, 4),
    ).rejects.toThrow("test_restore_failure");
    expect(await getItem(env.DB, userId, item.id)).toBeNull();
    expect(await getOutfit(env.DB, userId, outfit.id)).toBeNull();
    expect(
      await env.DB.prepare("SELECT restored_at FROM item_clearances WHERE user_id=?")
        .bind(userId)
        .first("restored_at"),
    ).toBeNull();
    expect(
      await env.DB.prepare("SELECT revision FROM wardrobe_revisions WHERE user_id=?")
        .bind(userId)
        .first("revision"),
    ).toBe(4);
  } finally {
    await env.DB.exec("DROP TRIGGER test_restore_failure");
  }
  expect(
    (await restoreDeleted(env.DB, userId, { kind: "batch", id: batch.batchId }, 4)).revision,
  ).toBe(5);
});
