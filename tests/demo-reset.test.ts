import { env } from "cloudflare:workers";
import { itemInputSchema } from "@few/api/item-input";
import { expect, it } from "vitest";
import { initializeRevision, RevisionConflict } from "../apps/worker/src/db/commit";
import { DEMO_USER_ID } from "../apps/worker/src/demo/identity";
import { demoResetBoundary, resetDemoIfDue } from "../apps/worker/src/demo/reset";
import { collectAssets } from "../apps/worker/src/services/asset-gc";
import { readAsset } from "../apps/worker/src/services/assets";
import { createItem } from "../apps/worker/src/services/items";
import { readStats } from "../apps/worker/src/services/stats";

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

it("迁移已有演示保留行时，即使边界已处理也会对齐 Few 身份", async () => {
  const now = Date.parse("2026-10-27T00:00:00Z");
  await resetDemoIfDue(env.DB, now);
  await env.DB.prepare("UPDATE user SET name=?,email=?,email_verified=0 WHERE id=?")
    .bind("Palette 演示", "palette-test@palette.jiahongw.com", DEMO_USER_ID)
    .run();

  expect(await resetDemoIfDue(env.DB, now)).toBe(false);
  expect(
    await env.DB.prepare("SELECT name,email,email_verified FROM user WHERE id=?")
      .bind(DEMO_USER_ID)
      .first(),
  ).toEqual({ name: "Few 演示", email: "few-test@few.jiahongw.com", email_verified: 1 });
});

it("演示24件衣物都有图片，移除后GC保留原图，次日重置恢复关联且禁止跨账号读取", async () => {
  const now = Date.parse("2026-11-08T00:00:00Z");
  await resetDemoIfDue(env.DB, now);
  const images = await env.DB.prepare(
    "SELECT a.id,a.object_key FROM item_images i JOIN assets a ON a.id=i.asset_id AND a.user_id=i.user_id WHERE i.user_id=?",
  )
    .bind(DEMO_USER_ID)
    .all<{ id: string; object_key: string }>();
  expect(images.results).toHaveLength(24);
  for (const image of images.results) await env.BUCKET.put(image.object_key, "demo image");
  const first = images.results[0];
  if (!first) throw new Error("缺少演示图片");
  expect((await readAsset(env, DEMO_USER_ID, first.id)).status).toBe(200);
  await expect(readAsset(env, crypto.randomUUID(), first.id)).rejects.toThrow("图片不存在");
  await env.DB.prepare("DELETE FROM item_images WHERE user_id=?").bind(DEMO_USER_ID).run();
  await env.DB.prepare("UPDATE assets SET updated_at=1 WHERE user_id=?").bind(DEMO_USER_ID).run();
  await collectAssets(env);
  for (const image of images.results) {
    expect(await env.BUCKET.head(image.object_key)).not.toBeNull();
  }
  await resetDemoIfDue(env.DB, now + 86_400_000);
  const restored = await env.DB.prepare("SELECT asset_id FROM item_images WHERE user_id=?")
    .bind(DEMO_USER_ID)
    .all<{ asset_id: string }>();
  expect(restored.results.map((row) => row.asset_id).sort()).toEqual(
    images.results.map((row) => row.id).sort(),
  );
});

it("旧版本回收种子后，重新上传原始对象并上线可恢复演示图片", async () => {
  const now = Date.parse("2026-11-10T00:00:00Z");
  await resetDemoIfDue(env.DB, now);
  const image = await env.DB.prepare(
    "SELECT id,object_key FROM assets WHERE user_id=? AND status='ready' LIMIT 1",
  )
    .bind(DEMO_USER_ID)
    .first<{ id: string; object_key: string }>();
  if (!image) throw new Error("缺少演示图片");
  await env.DB.prepare("DELETE FROM item_images WHERE asset_id=?").bind(image.id).run();
  await env.DB.prepare("UPDATE assets SET status='deleted' WHERE id=?").bind(image.id).run();
  await env.BUCKET.put(image.object_key, "reuploaded seed");
  await collectAssets(env);
  expect(await env.BUCKET.head(image.object_key)).not.toBeNull();
  await resetDemoIfDue(env.DB, now + 86_400_000);
  expect((await readAsset(env, DEMO_USER_ID, image.id)).status).toBe(200);
  expect(
    await env.DB.prepare("SELECT COUNT(*) AS count FROM item_images WHERE user_id=?")
      .bind(DEMO_USER_ID)
      .first(),
  ).toEqual({ count: 24 });
});
