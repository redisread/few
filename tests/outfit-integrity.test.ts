import { env } from "cloudflare:workers";
import { itemInputSchema } from "@palette/api/item-input";
import { expect, it, vi } from "vitest";
import { initializeRevision } from "../apps/web/src/server/db/commit";
import { createItem } from "../apps/web/src/server/services/items";
import { getOutfit, listOutfits } from "../apps/web/src/server/services/outfit-read";
import { saveOutfit } from "../apps/web/src/server/services/outfits";
import { readStats } from "../apps/web/src/server/services/stats";

it("损坏依赖不能在详情、筛选列表或统计中被当成正常穿搭", async () => {
  const userId = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO user(id,name,email) VALUES(?,?,?)")
    .bind(userId, "完整性", `${userId}@example.com`)
    .run();
  await initializeRevision(env.DB, userId);
  const item = await createItem(
    env.DB,
    userId,
    0,
    itemInputSchema.parse({ name: "成员", typeId: "top_shirt" }),
  );
  const outfit = await saveOutfit(env.DB, userId, 1, {
    name: "损坏组合",
    itemIds: [item.id],
    imageId: null,
  });
  const batch = crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO deletion_batches(id,user_id,kind,created_at) VALUES(?,?,'item_only',?)",
    ).bind(batch, userId, Date.now()),
    env.DB.prepare("INSERT INTO item_deletions(id,user_id,batch_id,item_id) VALUES(?,?,?,?)").bind(
      crypto.randomUUID(),
      userId,
      batch,
      item.id,
    ),
  ]);
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    await expect(getOutfit(env.DB, userId, outfit.id)).rejects.toThrow("数据完整性");
    await expect(listOutfits(env.DB, userId, { filter: "valid", limit: 30 })).rejects.toThrow(
      "数据完整性",
    );
    await expect(readStats(env.DB, userId, {})).rejects.toThrow("数据完整性");
    expect(
      log.mock.calls.some(([line]) => String(line).includes("wardrobe_integrity_failed")),
    ).toBe(true);
    expect(await getOutfit(env.DB, "other", outfit.id)).toBeNull();
  } finally {
    log.mockRestore();
  }
});
