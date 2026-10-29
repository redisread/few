import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { bootstrap } from "../apps/web/src/server/services/bootstrap";
import { createScene } from "../apps/web/src/server/services/scenes";

it("场景最后一个名额并发只写一次，超限回滚版本，初始化仍幂等", async () => {
  const userId = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO user(id,name,email) VALUES(?,?,?)")
    .bind(userId, "场景", `${userId}@example.com`)
    .run();
  await bootstrap(env.DB, userId);
  await env.DB.batch(
    Array.from({ length: 95 }, (_, index) =>
      env.DB.prepare(
        "INSERT INTO scenes(id,user_id,name,normalized_name,sort_order,created_at) VALUES(?,?,?,?,?,?)",
      ).bind(crypto.randomUUID(), userId, `场景${index}`, `场景${index}`, index + 4, Date.now()),
    ),
  );
  const results = await Promise.allSettled([
    createScene(env.DB, userId, 0, "最后A"),
    createScene(env.DB, userId, 0, "最后B"),
  ]);
  expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
  await expect(createScene(env.DB, userId, 1, "超限")).rejects.toThrow("100");
  expect(
    await env.DB.prepare("SELECT revision FROM wardrobe_revisions WHERE user_id=?")
      .bind(userId)
      .first("revision"),
  ).toBe(1);
  expect((await bootstrap(env.DB, userId)).scenes).toHaveLength(100);
});
