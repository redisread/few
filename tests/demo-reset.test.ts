import { env } from "cloudflare:workers";
import { itemInputSchema } from "@palette/api/item-input";
import { expect, it } from "vitest";
import { initializeRevision, RevisionConflict } from "../apps/web/src/server/db/commit";
import { DEMO_USER_ID } from "../apps/web/src/server/demo/identity";
import { demoResetBoundary, resetDemoIfDue } from "../apps/web/src/server/demo/reset";
import { collectAssets } from "../apps/web/src/server/services/asset-gc";
import { createItem } from "../apps/web/src/server/services/items";
import { readStats } from "../apps/web/src/server/services/stats";

it("凌晨4点边界正确；原稿重建幂等、并发仅一次、隔离其他用户且保留会话", async () => {
  const now = Date.parse("2026-10-26T19:59:59Z");
  const next = now + 1000;
  expect(demoResetBoundary(now)).toBe(Date.parse("2026-10-25T20:00:00Z"));
  expect(demoResetBoundary(next)).toBe(Date.parse("2026-10-26T20:00:00Z"));
  expect(await resetDemoIfDue(env.DB, now)).toBe(true);
  expect(await readStats(env.DB, DEMO_USER_ID, {})).toMatchObject({
    current: { count: 22 },
    clearances: { count: 2 },
    outfits: { total: 6, valid: 4, draft: 1, invalid: 1, favorite: 2 },
    trash: { items: 0, outfits: 0 },
  });
  expect(
    (
      await env.DB.prepare(
        "SELECT cleared_on FROM item_clearances WHERE user_id=? ORDER BY cleared_on",
      )
        .bind(DEMO_USER_ID)
        .all()
    ).results,
  ).toEqual([{ cleared_on: "2026-08-21" }, { cleared_on: "2026-09-12" }]);
  const personal = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO user(id,name,email) VALUES(?,?,?)")
    .bind(personal, "普通账号", `${personal}@example.com`)
    .run();
  await initializeRevision(env.DB, personal);
  const input = itemInputSchema.parse({ name: "保留衣物", typeId: "top_tshirt" });
  const personalItem = await createItem(env.DB, personal, 0, input);
  await createItem(env.DB, DEMO_USER_ID, 1, input);
  await env.DB.prepare(
    "INSERT INTO session(id,expires_at,token,updated_at,user_id) VALUES(?,?,?,?,?)",
  )
    .bind("preserved-demo-session", next + 86_400_000, "test-only-demo-token", now, DEMO_USER_ID)
    .run();
  const asset = crypto.randomUUID();
  const key = `users/${DEMO_USER_ID}/assets/${asset}`;
  await env.DB.prepare(
    "INSERT INTO assets(id,user_id,object_key,status,upload_expires_at,created_at,updated_at) VALUES(?,?,?,'pending',?,?,?)",
  )
    .bind(asset, DEMO_USER_ID, key, next + 60_000, now, now)
    .run();
  await env.BUCKET.put(key, "test upload");
  expect(await resetDemoIfDue(env.DB, now)).toBe(false);
  expect((await readStats(env.DB, DEMO_USER_ID, {})).current.count).toBe(23);
  const results = await Promise.all([resetDemoIfDue(env.DB, next), resetDemoIfDue(env.DB, next)]);
  expect(results.filter(Boolean)).toHaveLength(1);
  expect((await readStats(env.DB, DEMO_USER_ID, {})).current.count).toBe(22);
  expect(
    await env.DB.prepare("SELECT id FROM items WHERE user_id=? AND id=?")
      .bind(personal, personalItem.id)
      .first(),
  ).toBeTruthy();
  expect(
    await env.DB.prepare("SELECT id FROM session WHERE id='preserved-demo-session'").first(),
  ).toBeTruthy();
  await expect(createItem(env.DB, DEMO_USER_ID, 2, input)).rejects.toBeInstanceOf(RevisionConflict);
  await collectAssets(env);
  expect(await env.BUCKET.get(key)).toBeNull();
  // 故意让重建失败，整个 batch（含删除、版本与日期标记）必须回滚。
  const before = await env.DB.prepare("SELECT * FROM demo_state WHERE user_id=?")
    .bind(DEMO_USER_ID)
    .first();
  await env.DB.exec(
    "CREATE TRIGGER reject_demo_insert BEFORE INSERT ON items BEGIN SELECT RAISE(ABORT,'injected'); END;",
  );
  try {
    await expect(resetDemoIfDue(env.DB, next + 86_400_000)).rejects.toThrow();
  } finally {
    await env.DB.exec("DROP TRIGGER reject_demo_insert;");
  }
  expect(
    await env.DB.prepare("SELECT * FROM demo_state WHERE user_id=?").bind(DEMO_USER_ID).first(),
  ).toEqual(before);
  expect((await readStats(env.DB, DEMO_USER_ID, {})).current.count).toBe(22);
});
