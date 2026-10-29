import { env } from "cloudflare:workers";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  commitWardrobeChange,
  initializeRevision,
  RevisionConflict,
} from "../apps/web/src/server/db/commit";

async function owner() {
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO user (id,name,email) VALUES (?,?,?)")
    .bind(id, "original", `${id}@example.com`)
    .run();
  await initializeRevision(env.DB, id);
  return id;
}

describe("D1 revision guarded batch", () => {
  it("两个同版本提交恰好一个成功，旧计划不能修改用户数据", async () => {
    const userId = await owner();
    const write = (name: string) =>
      commitWardrobeChange(env.DB, userId, 0, (guard) => [
        sql`UPDATE user SET name=${name} WHERE id=${userId} AND ${guard}`,
      ]);
    const results = await Promise.allSettled([write("first"), write("second")]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const failed = results.find((result) => result.status === "rejected");
    expect(failed?.status === "rejected" && failed.reason).toBeInstanceOf(RevisionConflict);
    const before = await env.DB.prepare("SELECT name FROM user WHERE id=?").bind(userId).first();
    await expect(write("stale")).rejects.toBeInstanceOf(RevisionConflict);
    expect(await env.DB.prepare("SELECT name FROM user WHERE id=?").bind(userId).first()).toEqual(
      before,
    );
    expect(
      await env.DB.prepare("SELECT revision FROM wardrobe_revisions WHERE user_id=?")
        .bind(userId)
        .first(),
    ).toEqual({ revision: 1 });
  });

  it("中间语句违反约束时，前面的实体和revision更新全部回滚", async () => {
    const userId = await owner();
    const other = await owner();
    await expect(
      commitWardrobeChange(env.DB, userId, 0, (guard) => [
        sql`UPDATE user SET name='changed' WHERE id=${userId} AND ${guard}`,
        sql`UPDATE user SET email=${`${other}@example.com`} WHERE id=${userId} AND ${guard}`,
      ]),
    ).rejects.toThrow();
    expect(await env.DB.prepare("SELECT name FROM user WHERE id=?").bind(userId).first()).toEqual({
      name: "original",
    });
    expect(
      await env.DB.prepare("SELECT revision FROM wardrobe_revisions WHERE user_id=?")
        .bind(userId)
        .first(),
    ).toEqual({ revision: 0 });
  });
});
