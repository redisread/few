import { env } from "cloudflare:workers";
import { itemInputSchema } from "@palette/api/item-input";
import { afterEach, expect, it, vi } from "vitest";
import { initializeRevision } from "../apps/web/src/server/db/commit";
import { collectAssets } from "../apps/web/src/server/services/asset-gc";
import { allocateAsset, uploadAsset } from "../apps/web/src/server/services/assets";
import { createItem } from "../apps/web/src/server/services/items";
import { imageBytes } from "./fixtures/image";

afterEach(() => vi.restoreAllMocks());
async function owner() {
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO user(id,name,email) VALUES(?,?,?)")
    .bind(id, "回收测试", `${id}@example.com`)
    .run();
  await initializeRevision(env.DB, id);
  return id;
}
async function ready(userId: string) {
  const asset = await allocateAsset(env.DB, userId);
  await uploadAsset(env, userId, asset.id, async () => imageBytes());
  await env.DB.prepare("UPDATE assets SET updated_at=1 WHERE id=?").bind(asset.id).run();
  return asset.id;
}
it("无引用旧图回收，衣物和穿搭引用都阻止回收，墓碑继续清除迟到对象", async () => {
  const userId = await owner();
  const orphan = await ready(userId);
  const itemPhoto = await ready(userId);
  const outfitPhoto = await ready(userId);
  const garment = await createItem(
    env.DB,
    userId,
    0,
    itemInputSchema.parse({ name: "保留图片", typeId: "top_shirt", imageIds: [itemPhoto] }),
  );
  const outfit = crypto.randomUUID();
  await env.DB.prepare(
    "INSERT INTO outfits(id,user_id,name,created_at,updated_at) VALUES(?,?,?,?,?)",
  )
    .bind(outfit, userId, "保留穿搭", 1, 1)
    .run();
  await env.DB.prepare("INSERT INTO outfit_images(user_id,outfit_id,asset_id) VALUES(?,?,?)")
    .bind(userId, outfit, outfitPhoto)
    .run();
  await env.DB.prepare(
    "INSERT INTO outfit_items(user_id,outfit_id,item_id,sort_order) VALUES(?,?,?,0)",
  )
    .bind(userId, outfit, garment.id)
    .run();
  const batch = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO deletion_batches(id,user_id,kind,created_at) VALUES(?,?,?,?)")
    .bind(batch, userId, "item_with_outfits", Date.now())
    .run();
  await env.DB.prepare("INSERT INTO item_deletions(id,user_id,batch_id,item_id) VALUES(?,?,?,?)")
    .bind(crypto.randomUUID(), userId, batch, garment.id)
    .run();
  await env.DB.prepare(
    "INSERT INTO outfit_deletions(id,user_id,batch_id,outfit_id) VALUES(?,?,?,?)",
  )
    .bind(crypto.randomUUID(), userId, batch, outfit)
    .run();
  await collectAssets(env);
  for (const id of [itemPhoto, outfitPhoto])
    expect(await env.DB.prepare("SELECT status FROM assets WHERE id=?").bind(id).first()).toEqual({
      status: "ready",
    });
  for (const id of [itemPhoto, outfitPhoto])
    expect(await env.BUCKET.head(`users/${userId}/assets/${id}`)).not.toBeNull();
  const key = `users/${userId}/assets/${orphan}`;
  expect(await env.BUCKET.head(key)).toBeNull();
  await env.BUCKET.put(key, imageBytes());
  await collectAssets(env);
  expect(await env.BUCKET.head(key)).toBeNull();
  await expect(
    createItem(
      env.DB,
      userId,
      1,
      itemInputSchema.parse({ name: "不能复活", typeId: "top_shirt", imageIds: [orphan] }),
    ),
  ).rejects.toThrow("图片已过期或不可用");
});
it("R2 删除失败保留 deleting 并在下一次重试", async () => {
  const userId = await owner();
  const id = await ready(userId);
  vi.spyOn(env.BUCKET, "delete").mockRejectedValueOnce(new Error("temporary failure"));
  await collectAssets(env);
  expect(await env.DB.prepare("SELECT status FROM assets WHERE id=?").bind(id).first()).toEqual({
    status: "deleting",
  });
  await collectAssets(env);
  expect(await env.DB.prepare("SELECT status FROM assets WHERE id=?").bind(id).first()).toEqual({
    status: "deleted",
  });
});
it("GC 先完成，迟到 PUT 也不能发布为 ready，上传请求补偿删除", async () => {
  const userId = await owner();
  const slot = await allocateAsset(env.DB, userId);
  let started: () => void = () => {};
  let release: () => void = () => {};
  const began = new Promise<void>((resolve) => {
    started = resolve;
  });
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const put = env.BUCKET.put.bind(env.BUCKET);
  vi.spyOn(env.BUCKET, "put").mockImplementation(async (...args) => {
    started();
    await gate;
    return put(...args);
  });
  const pending = uploadAsset(env, userId, slot.id, async () => imageBytes());
  await began;
  await env.DB.prepare("UPDATE assets SET upload_expires_at=0 WHERE id=?").bind(slot.id).run();
  await collectAssets(env);
  release();
  await expect(pending).rejects.toThrow("上传已过期");
  expect(await env.BUCKET.head(`users/${userId}/assets/${slot.id}`)).toBeNull();
  expect(
    await env.DB.prepare("SELECT status FROM assets WHERE id=?").bind(slot.id).first(),
  ).toEqual({ status: "deleted" });
});

it("墓碑数量超过单批上限时，后续轮次仍能检查到剩余 key", async () => {
  const userId = await owner();
  const ids: string[] = [];
  for (let i = 0; i < 11; i++) ids.push((await allocateAsset(env.DB, userId)).id);
  await env.DB.prepare("UPDATE assets SET status='deleted',updated_at=1 WHERE user_id=?")
    .bind(userId)
    .run();
  const last = ids.sort().at(-1);
  const key = `users/${userId}/assets/${last}`;
  await env.BUCKET.put(key, imageBytes());
  await collectAssets(env);
  expect(await env.BUCKET.head(key)).not.toBeNull();
  await collectAssets(env);
  expect(await env.BUCKET.head(key)).toBeNull();
});
it("Worker scheduled 入口实际执行补偿任务", async () => {
  const { createExecutionContext, createScheduledController, waitOnExecutionContext } =
    await import("cloudflare:test");
  const { default: worker } = await import("../apps/web/src/server/index");
  const userId = await owner();
  const slot = await allocateAsset(env.DB, userId);
  await env.DB.prepare("UPDATE assets SET upload_expires_at=0 WHERE id=?").bind(slot.id).run();
  const context = createExecutionContext();
  worker.scheduled(createScheduledController(), env, context);
  await waitOnExecutionContext(context);
  expect(
    await env.DB.prepare("SELECT status FROM assets WHERE id=?").bind(slot.id).first(),
  ).toEqual({ status: "deleted" });
});
