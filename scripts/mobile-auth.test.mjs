import assert from "node:assert/strict";
import test from "node:test";
import { authConfiguration } from "../apps/mobile/src/features/auth/config.ts";

test("本地默认与生产配置分离，安全存储按服务地址隔离", () => {
  const local = authConfiguration(undefined, true);
  assert.equal(local.baseURL, "http://localhost:5173");
  const production = authConfiguration("https://palette.jiahongw.com/", false);
  assert.equal(production.baseURL, "https://palette.jiahongw.com");
  assert.notEqual(local.storagePrefix, production.storagePrefix);
  assert.match(production.storagePrefix, /^[a-zA-Z0-9._-]+$/);
});
test("发布版不默默连接本地、不明文传凭据，拒绝非 origin 地址", () => {
  for (const url of [
    undefined,
    "http://palette.jiahongw.com",
    "https://user:secret@host.test",
    "https://host.test/api",
    "https://host.test?x=1",
    "file:///tmp/x",
  ]) {
    assert.throws(() => authConfiguration(url, false));
  }
});
