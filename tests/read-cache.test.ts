import { afterEach, expect, it, vi } from "vitest";
import { api, clearApiCache } from "../apps/web/src/lib/http";

afterEach(() => {
  clearApiCache();
  vi.unstubAllGlobals();
});
it("合并相同读取，成功写入后重新读取", async () => {
  const fetcher = vi.fn(async () => Response.json({ value: 1 }));
  vi.stubGlobal("fetch", fetcher);
  await Promise.all([api("/items/a"), api("/items/a")]);
  await api("/items/a");
  expect(fetcher).toHaveBeenCalledTimes(1);
  await api("/items/a", { method: "PATCH", body: "{}" });
  await api("/items/a");
  expect(fetcher).toHaveBeenCalledTimes(3);
});
it("清除会话后旧读取不能重新填充缓存", async () => {
  let finish = (_: Response) => {};
  const fetcher = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise<Response>((r) => {
          finish = r;
        }),
    )
    .mockResolvedValue(Response.json({ value: "new" }));
  vi.stubGlobal("fetch", fetcher);
  const old = api("/items/a");
  clearApiCache();
  finish(Response.json({ value: "old" }));
  await old;
  expect(await api("/items/a")).toEqual({ value: "new" });
});
it("取消一个读取者不取消另一个；全部离开后中止请求", async () => {
  let finish = (_: Response) => {};
  let networkSignal: AbortSignal | null | undefined;
  vi.stubGlobal(
    "fetch",
    vi.fn((_url, init: RequestInit) => {
      networkSignal = init.signal;
      return new Promise<Response>((resolve) => {
        finish = resolve;
      });
    }),
  );
  const one = new AbortController();
  const two = new AbortController();
  const a = api("/items/shared", { signal: one.signal });
  const b = api("/items/shared", { signal: two.signal });
  one.abort();
  await expect(a).rejects.toThrow("Aborted");
  expect(networkSignal?.aborted).toBe(false);
  finish(Response.json({ ok: true }));
  await expect(b).resolves.toEqual({ ok: true });
  const last = new AbortController();
  const c = api("/items/other", { signal: last.signal });
  last.abort();
  await expect(c).rejects.toThrow("Aborted");
  expect(networkSignal?.aborted).toBe(true);
});
