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

test("断网退出区分已清本机与未能清理，不能给出虚假撤销成功", async () => {
  const { endSession } = await import("../apps/mobile/src/features/auth/end-session.ts");
  assert.equal(
    await endSession({ signOut: async () => ({ error: null }), getCookie: async () => "" }),
    "revoked",
  );
  const rejected = async () => {
    throw new Error("offline");
  };
  assert.equal(await endSession({ signOut: rejected, getCookie: async () => "" }), "local-only");
  assert.equal(
    await endSession({ signOut: rejected, getCookie: async () => "still-present" }),
    "unknown",
  );
  assert.equal(await endSession({ signOut: rejected, getCookie: rejected }), "unknown");
  assert.equal(
    await endSession({
      signOut: async () => ({ error: { status: 503 } }),
      getCookie: async () => "",
    }),
    "local-only",
  );
});

test("原生启动先同步配置，避免已有工程缺失相机权限说明", async () => {
  const { readFile } = await import("node:fs/promises");
  const pkg = JSON.parse(
    await readFile(new URL("../apps/mobile/package.json", import.meta.url), "utf8"),
  );
  for (const platform of ["ios", "android"]) {
    assert.ok(pkg.scripts[platform].indexOf(`expo prebuild --platform ${platform}`) >= 0);
    assert.ok(
      pkg.scripts[platform].indexOf("expo prebuild") <
        pkg.scripts[platform].indexOf(`expo run:${platform}`),
    );
  }
});
