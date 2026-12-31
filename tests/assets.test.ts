import { env } from "cloudflare:workers";
import { afterEach, expect, it, vi } from "vitest";
import { allocateAsset, readAsset, uploadAsset } from "../apps/server/src/services/assets";
import { imageBytes } from "./fixtures/image";

afterEach(() => vi.restoreAllMocks());
async function owner() {
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO user(id,name,email) VALUES(?,?,?)")
    .bind(id, "图片测试", `${id}@example.com`)
    .run();
  return id;
}
it("并行上传只认领一次，私有读取，ready 文件不能覆盖", async () => {
  const userId = await owner();
  const slot = await allocateAsset(env.DB, userId);
  const results = await Promise.allSettled([
    uploadAsset(env, userId, slot.id, async () => imageBytes()),
    uploadAsset(env, userId, slot.id, async () => imageBytes()),
  ]);
  expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
  const response = await readAsset(env, userId, slot.id);
  expect(response.headers.get("cache-control")).toBe(
    "private, max-age=3600, stale-while-revalidate=60",
  );
  expect(response.headers.get("vary")).toBe("Cookie");
  expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(imageBytes());
  await expect(readAsset(env, await owner(), slot.id)).rejects.toThrow("图片不存在");
  await expect(uploadAsset(env, userId, slot.id, async () => imageBytes())).rejects.toThrow("槽位");
});
it("坏图片或 R2 写入失败都不产生 ready 资源，允许申请新槽位重试", async () => {
  const userId = await owner();
  const broken = await allocateAsset(env.DB, userId);
  await expect(
    uploadAsset(env, userId, broken.id, async () => new TextEncoder().encode("<svg/>")),
  ).rejects.toThrow("图片无法读取");
  expect(
    await env.DB.prepare("SELECT status FROM assets WHERE id=?").bind(broken.id).first(),
  ).toEqual({ status: "deleted" });
  const failed = await allocateAsset(env.DB, userId);
  vi.spyOn(env.BUCKET, "put").mockRejectedValueOnce(new Error("R2 unavailable"));
  await expect(uploadAsset(env, userId, failed.id, async () => imageBytes())).rejects.toThrow(
    "R2 unavailable",
  );
  await expect(readAsset(env, userId, failed.id)).rejects.toThrow("图片不存在");
  const retry = await allocateAsset(env.DB, userId);
  await expect(uploadAsset(env, userId, retry.id, async () => imageBytes())).resolves.toMatchObject(
    { id: retry.id, width: 2 },
  );
});
it("过期槽位和他人的槽位不读取上传内容", async () => {
  const userId = await owner();
  const slot = await allocateAsset(env.DB, userId);
  const read = vi.fn(async () => imageBytes());
  await expect(uploadAsset(env, await owner(), slot.id, read)).rejects.toThrow("槽位");
  await env.DB.prepare("UPDATE assets SET upload_expires_at=0 WHERE id=?").bind(slot.id).run();
  await expect(uploadAsset(env, userId, slot.id, read)).rejects.toThrow("槽位");
  expect(read).not.toHaveBeenCalled();
});

it("未就绪图片触发整个保存回滚；同一图片可供副本共享", async () => {
  const { initializeRevision } = await import("../apps/server/src/db/commit");
  const { createItem, getItem } = await import("../apps/server/src/services/items");
  const { itemInputSchema } = await import("@few/api/item-input");
  const userId = await owner();
  await initializeRevision(env.DB, userId);
  const slot = await allocateAsset(env.DB, userId);
  const input = itemInputSchema.parse({
    name: "有图衣物",
    typeId: "top_shirt",
    imageIds: [slot.id],
  });
  await expect(createItem(env.DB, userId, 0, input)).rejects.toThrow("图片已过期或不可用");
  expect(
    await env.DB.prepare("SELECT revision FROM wardrobe_revisions WHERE user_id=?")
      .bind(userId)
      .first(),
  ).toEqual({ revision: 0 });
  expect(
    await env.DB.prepare("SELECT COUNT(*) AS n FROM items WHERE user_id=?").bind(userId).first(),
  ).toEqual({ n: 0 });
  await uploadAsset(env, userId, slot.id, async () => imageBytes());
  const first = await createItem(env.DB, userId, 0, input);
  const second = await createItem(env.DB, userId, 1, input);
  expect((await getItem(env.DB, userId, first.id))?.imageIds).toEqual([slot.id]);
  expect((await getItem(env.DB, userId, second.id))?.imageIds).toEqual([slot.id]);
  expect(
    itemInputSchema.safeParse({
      ...input,
      imageIds: Array.from({ length: 6 }, () => crypto.randomUUID()),
    }).success,
  ).toBe(false);
});

it("条件读取仍校验 owner 与 R2 对象，匹配 ETag 返回无正文 304", async () => {
  const userId = await owner();
  const slot = await allocateAsset(env.DB, userId);
  await uploadAsset(env, userId, slot.id, async () => imageBytes());
  const first = await readAsset(env, userId, slot.id);
  const tag = first.headers.get("etag") ?? "";
  expect(tag).toBeTruthy();
  await first.arrayBuffer();
  const cached = await readAsset(env, userId, slot.id, tag);
  expect(cached.status).toBe(304);
  expect(await cached.text()).toBe("");
  await expect(readAsset(env, await owner(), slot.id, tag)).rejects.toThrow("图片不存在");
  const asset = await env.DB.prepare("SELECT object_key FROM assets WHERE id=?")
    .bind(slot.id)
    .first<{ object_key: string }>();
  if (!asset) throw new Error("missing fixture");
  await env.BUCKET.delete(asset.object_key);
  await expect(readAsset(env, userId, slot.id, tag)).rejects.toThrow("图片暂时无法读取");
});
