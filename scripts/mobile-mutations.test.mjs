import assert from "node:assert/strict";
import test from "node:test";
import { z } from "../apps/mobile/node_modules/zod/index.js";
import { ApiError, createApi } from "../apps/mobile/src/data/api.ts";

test("原生写入显式发送可信Origin和Cookie，不自动重试409", async () => {
  const calls = [];
  const api = createApi({
    baseURL: "https://palette.test",
    getCookie: async () => "session",
    fetch: async (url, init) => {
      calls.push({ url, init });
      return Response.json({ message: "版本冲突" }, { status: 409 });
    },
  });
  await assert.rejects(
    () => api.request("/api/items", z.object({}), { method: "POST", body: { revision: 1 } }),
    (e) => e instanceof ApiError && e.status === 409,
  );
  assert.equal(calls.length, 1);
  assert.equal(calls[0].init.headers.Origin, "https://palette.test");
  assert.equal(calls[0].init.headers.Cookie, "session");
  assert.equal(calls[0].init.credentials, "omit");
});
test("取消/缺凭据/外部路径不发送请求，响应需符合契约", async () => {
  let count = 0;
  const api = createApi({
    baseURL: "https://palette.test",
    getCookie: async () => "",
    fetch: async () => {
      count++;
      return Response.json({});
    },
  });
  await assert.rejects(
    () => api.request("/api/items", z.object({})),
    (e) => e.status === 401,
  );
  assert.equal(count, 0);
  await assert.rejects(() => api.request("https://evil.test", z.object({})));
  assert.equal(count, 0);
  const ac = new AbortController();
  ac.abort();
  await assert.rejects(() => api.request("/api/items", z.object({}), { signal: ac.signal }), {
    name: "AbortError",
  });
  const bad = createApi({
    baseURL: "https://palette.test",
    getCookie: async () => "cookie",
    fetch: async () => Response.json({}),
  });
  await assert.rejects(
    () => bad.request("/api/items", z.object({ revision: z.number() })),
    (e) => e.status === 502,
  );
});
