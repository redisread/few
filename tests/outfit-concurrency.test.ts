import { env } from "cloudflare:workers";
import { itemInputSchema } from "@palette/api/item-input";
import { expect, it, vi } from "vitest";
import * as commit from "../apps/web/src/server/db/commit";
import { clearItem } from "../apps/web/src/server/services/clearances";
import { createItem } from "../apps/web/src/server/services/items";
import { saveOutfit } from "../apps/web/src/server/services/outfits";

it("未来revision不能借并发清理通过先前的成员校验", async () => {
  const userId = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO user(id,name,email) VALUES(?,?,?)")
    .bind(userId, "并发", `${userId}@example.com`)
    .run();
  await commit.initializeRevision(env.DB, userId);
  const item = await createItem(
    env.DB,
    userId,
    0,
    itemInputSchema.parse({ name: "衣物", typeId: "top_shirt" }),
  );
  const original = commit.commitWardrobeChange;
  let injected = false;
  const spy = vi.spyOn(commit, "commitWardrobeChange").mockImplementation(async (...args) => {
    if (args[1] === userId && args[2] === 2 && !injected) {
      injected = true;
      await clearItem(env.DB, userId, item.id, {
        revision: 1,
        clearedOn: "2026-10-25",
        disposition: "other",
        reason: null,
      });
    }
    return original(...args);
  });
  try {
    await expect(
      saveOutfit(env.DB, userId, 2, { name: "绕过尝试", itemIds: [item.id], imageId: null }),
    ).rejects.toThrow("衣橱已发生变化");
    expect(
      await env.DB.prepare("SELECT COUNT(*) AS n FROM outfits WHERE user_id=?")
        .bind(userId)
        .first("n"),
    ).toBe(0);
  } finally {
    spy.mockRestore();
  }
});
