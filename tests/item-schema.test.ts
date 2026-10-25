import { env } from "cloudflare:workers";
import { expect, it } from "vitest";

it("数据库拒绝跨用户场景关联；迁移含完整固定字典", async () => {
  const first = crypto.randomUUID();
  const second = crypto.randomUUID();
  const item = crypto.randomUUID();
  const scene = crypto.randomUUID();
  for (const id of [first, second])
    await env.DB.prepare("INSERT INTO user(id,name,email) VALUES(?,?,?)")
      .bind(id, "测试", `${id}@example.com`)
      .run();
  await env.DB.prepare(
    "INSERT INTO items(id,user_id,name,type_id,created_at,updated_at) VALUES(?,?,?,?,?,?)",
  )
    .bind(item, first, "衬衫", "top_shirt", 1, 1)
    .run();
  await env.DB.prepare(
    "INSERT INTO scenes(id,user_id,name,normalized_name,sort_order,created_at) VALUES(?,?,?,?,?,?)",
  )
    .bind(scene, second, "周末", "周末", 0, 1)
    .run();
  await expect(
    env.DB.prepare("INSERT INTO item_scenes(user_id,item_id,scene_id) VALUES(?,?,?)")
      .bind(first, item, scene)
      .run(),
  ).rejects.toThrow();
  expect(await env.DB.prepare("SELECT COUNT(*) AS count FROM garment_types").first()).toEqual({
    count: 28,
  });
  expect(
    await env.DB.prepare("SELECT COUNT(*) AS count FROM item_scenes WHERE item_id=?")
      .bind(item)
      .first(),
  ).toEqual({ count: 0 });
});
