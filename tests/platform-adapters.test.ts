import { env } from "cloudflare:workers";
import { prepared } from "@palette/db/connection";
import { runJobs } from "@palette/jobs/server";
import { createMemoryLogger } from "@palette/observability/server";
import { createMemoryStorage, createR2Storage } from "@palette/storage/server";
import { sql } from "drizzle-orm";
import { expect, it } from "vitest";

it("SQL参数绑定而非插入SQL文本", async () => {
  const value = "' OR 1=1 --";
  expect(await prepared(env.DB, sql`SELECT ${value} AS value`).first("value")).toBe(value);
});
for (const kind of ["memory", "r2"] as const) {
  it(`${kind} 存储保留内容与ETag并支持删除`, async () => {
    const storage = kind === "memory" ? createMemoryStorage() : createR2Storage(env.BUCKET);
    const key = crypto.randomUUID();
    expect(await storage.head(key)).toBeNull();
    await storage.put(key, new Uint8Array([1, 2, 3]), "image/png");
    const object = await storage.get(key);
    expect(object?.size).toBe(3);
    expect(object?.httpEtag).toBe((await storage.head(key))?.httpEtag);
    expect(new Uint8Array(await new Response(object?.body).arrayBuffer())).toEqual(
      new Uint8Array([1, 2, 3]),
    );
    await storage.delete(key);
    expect(await storage.get(key)).toBeNull();
  });
}
it("本地存储确定性失败不写入", async () => {
  const storage = createMemoryStorage({ fail: true });
  await expect(storage.put("a", new Uint8Array([1]), "image/png")).rejects.toThrow();
});
it("任务失败仍运行后续补偿且向调度器报告失败", async () => {
  const calls: string[] = [];
  await expect(
    runJobs([
      async () => {
        calls.push("reset");
        throw new Error("failed");
      },
      async () => {
        calls.push("gc");
      },
    ]),
  ).rejects.toThrow("failed");
  expect(calls).toEqual(["reset", "gc"]);
});
it("日志本地出口保留事件与等级快照", () => {
  const logger = createMemoryLogger();
  const fields = { count: 1 };
  logger.info("completed", fields);
  fields.count = 2;
  expect(logger.records).toEqual([{ level: "info", event: "completed", count: 1 }]);
});
