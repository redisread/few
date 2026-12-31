import { env } from "cloudflare:workers";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { app } from "../apps/server/src/index";
import * as mailService from "../apps/server/src/services/email";

const origin = "http://localhost:5173";
afterEach(() => vi.restoreAllMocks());
beforeEach(async () => {
  await env.DB.prepare("DELETE FROM rate_limit").run();
});
async function signIn() {
  const email = `${crypto.randomUUID()}@example.com`;
  const password = "wardrobe-password-42";
  const mail = vi.spyOn(mailService, "sendEmail").mockResolvedValue({ id: "test" });
  await request("/auth/sign-up/email", "POST", { email, password, name: "衣橱测试" });
  const message = mail.mock.calls.at(-1)?.[1];
  if (!message || !("text" in message)) throw new Error("缺少验证邮件");
  const url = message.text?.match(/https?:\/\/\S+/)?.[0];
  if (!url) throw new Error("缺少验证链接");
  await app.request(url, {}, env);
  const login = await request("/auth/sign-in/email", "POST", { email, password });
  return login.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
}
function request(path: string, method = "GET", body?: unknown, cookie?: string, source = origin) {
  return app.request(
    `${origin}/api${path}`,
    {
      method,
      headers: {
        "content-type": "application/json",
        "cf-connecting-ip": "192.0.2.15",
        origin: source,
        ...(cookie ? { cookie } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    },
    env,
  );
}
it("登录后初始化四个场景，衣物保存与过滤分页，其他账户不可读取", async () => {
  const cookie = await signIn();
  expect((await request("/items")).status).toBe(401);
  const bootstrap = await request("/bootstrap", "POST", {}, cookie);
  expect(bootstrap.status).toBe(200);
  expect((await request("/stats")).status).toBe(401);
  expect((await request("/stats", "GET", undefined, cookie)).status).toBe(200);
  expect(
    (await request("/stats?from=2026-10-25&to=2026-01-01", "GET", undefined, cookie)).status,
  ).toBe(422);
  const initial = await bootstrap.json<{ revision: number; scenes: { id: string }[] }>();
  expect(initial.scenes).toHaveLength(4);
  const repeat = await (await request("/bootstrap", "POST", {}, cookie)).json<{
    scenes: unknown[];
  }>();
  expect(repeat.scenes).toHaveLength(4);
  const input = {
    name: "白色衬衫 100%",
    typeId: "top_shirt",
    priceFen: 0,
    seasons: ["spring"],
    sceneIds: [initial.scenes[0]?.id],
  };
  const created = await request("/items", "POST", { revision: 0, item: input }, cookie);
  expect(created.status).toBe(201);
  const result = await created.json<{ id: string; revision: number }>();
  expect(result.revision).toBe(1);
  expect(
    (await request(`/items/${result.id}/type-change?typeId=bottom_skirt`, "GET", undefined, cookie))
      .status,
  ).toBe(200);
  expect(
    (await request(`/items/${result.id}/type-change?typeId=invalid`, "GET", undefined, cookie))
      .status,
  ).toBe(422);
  expect((await request(`/items/${result.id}`, "GET", undefined, cookie)).status).toBe(200);
  const filtered = await (
    await request("/items?q=100%25&season=spring&limit=1", "GET", undefined, cookie)
  ).json<{ items: { name: string }[] }>();
  expect(filtered.items).toHaveLength(1);
  const multi = await request("/items?season=autumn,spring", "GET", undefined, cookie);
  expect(multi.status).toBe(200);
  expect((await multi.json<{ totalCount: number }>()).totalCount).toBe(1);
  expect((await request("/items?season=spring,bogus", "GET", undefined, cookie)).status).toBe(422);
  expect((await request("/items", "POST", { revision: 0, item: input }, cookie)).status).toBe(409);
  const other = await signIn();
  expect((await request(`/items/${result.id}`, "GET", undefined, other)).status).toBe(404);
  expect(
    (await request("/items", "POST", { revision: 1, item: input }, cookie, "https://evil.example"))
      .status,
  ).toBe(403);
  expect(
    (await request("/items", "POST", { revision: 1, item: { ...input, priceFen: -2 } }, cookie))
      .status,
  ).toBe(422);
});

it("图片 HTTP 端点要求会话，真实字节验证后仅本人可读取", async () => {
  const { imageBytes } = await import("./fixtures/image");
  const cookie = await signIn();
  const slotResponse = await request("/assets", "POST", {}, cookie);
  expect(slotResponse.status).toBe(201);
  const slot = await slotResponse.json<{ id: string }>();
  const url = `${origin}/api/assets/${slot.id}/content`;
  expect((await app.request(url, {}, env)).status).toBe(401);
  const uploaded = await app.request(
    url,
    { method: "PUT", headers: { cookie, origin, "content-type": "image/png" }, body: imageBytes() },
    env,
  );
  expect(uploaded.status).toBe(200);
  const read = await app.request(url, { headers: { cookie } }, env);
  expect(read.headers.get("content-type")).toBe("image/png");
  expect(read.headers.get("cache-control")).toBe(
    "private, max-age=3600, stale-while-revalidate=60",
  );
  expect(read.headers.get("vary")).toBe("Cookie");
  const other = await signIn();
  expect((await app.request(url, { headers: { cookie: other } }, env)).status).toBe(404);
});

it("清理删除恢复端点校验身份、输入和预览版本", async () => {
  const cookie = await signIn();
  await request("/bootstrap", "POST", {}, cookie);
  const item = await (
    await request(
      "/items",
      "POST",
      { revision: 0, item: { name: "生命周期", typeId: "top_shirt" } },
      cookie,
    )
  ).json<{ id: string }>();
  const impactPath = `/items/${item.id}/impact`;
  expect((await request(impactPath)).status).toBe(401);
  expect((await request(impactPath, "GET", undefined, cookie)).status).toBe(200);
  const clearPath = `/items/${item.id}/clearance`;
  const clearance = { revision: 1, clearedOn: "2026-10-25", disposition: "sold" };
  expect(
    (await request(clearPath, "POST", { ...clearance, disposition: "invalid" }, cookie)).status,
  ).toBe(422);
  expect((await request(clearPath, "POST", clearance, cookie, "https://evil.example")).status).toBe(
    403,
  );
  expect((await request(clearPath, "POST", clearance, cookie)).status).toBe(200);
  const cleared = await (await request(`/items/${item.id}`, "GET", undefined, cookie)).json<{
    item: { cleared: boolean };
  }>();
  expect(cleared.item.cleared).toBe(true);
  expect(
    (await request(`/items/${item.id}/delete`, "POST", { revision: 1, cascade: false }, cookie))
      .status,
  ).toBe(409);
  expect((await request(`${clearPath}/restore`, "POST", { revision: 2 }, cookie)).status).toBe(200);
  const deleted = await request(
    `/items/${item.id}/delete`,
    "POST",
    { revision: 3, cascade: false },
    cookie,
  );
  expect(deleted.status).toBe(200);
  const { batchId } = await deleted.json<{ batchId: string }>();
  expect((await request("/trash?kind=item", "GET", undefined, cookie)).status).toBe(200);
  expect((await request("/clearances?scope=all", "GET", undefined, cookie)).status).toBe(200);
  expect((await request("/trash?limit=1000", "GET", undefined, cookie)).status).toBe(422);
  const other = await signIn();
  expect(
    (await request(`/trash/batch/${batchId}/restore`, "POST", { revision: 0 }, other)).status,
  ).toBe(404);
  expect(
    (await request(`/trash/batch/${batchId}/restore`, "POST", { revision: 4 }, cookie)).status,
  ).toBe(200);
  expect((await request(impactPath, "GET", undefined, cookie)).status).toBe(200);
});

it("账户显示名称校验并持久化，不能借资料接口修改邮箱", async () => {
  const cookie = await signIn();
  expect((await request("/auth/update-user", "POST", { name: "新名称" })).status).toBe(401);
  expect((await request("/auth/update-user", "POST", { name: "   " }, cookie)).status).toBe(422);
  expect(
    (
      await request(
        "/auth/update-user",
        "POST",
        { name: "新名称", email: "another@example.com" },
        cookie,
      )
    ).status,
  ).toBe(422);
  expect(
    (await request("/auth/update-user", "POST", { name: "  我的 Few  " }, cookie)).status,
  ).toBe(200);
  const me = await (await request("/me", "GET", undefined, cookie)).json<{
    user: { name: string };
  }>();
  expect(me.user.name).toBe("我的 Few");
});

it("账号匹配条件只拒绝过时请求，不改变会话归属", async () => {
  const first = await signIn();
  const second = await signIn();
  const session = await (await request("/auth/get-session", "GET", undefined, first)).json<{
    user: { id: string };
  }>();
  const expected = { "x-few-expected-owner": session.user.id };
  const readProfile = (cookie: string) =>
    app.request(`${origin}/api/me`, { headers: { cookie, ...expected } }, env);
  expect((await readProfile(first)).status).toBe(200);
  expect((await readProfile(second)).status).toBe(401);
  const otherProfile = () => request("/me", "GET", undefined, second);
  const beforeName = (await (await otherProfile()).json<{ user: { name: string } }>()).user.name;
  expect(
    (
      await app.request(
        `${origin}/api/auth/update-user`,
        {
          method: "POST",
          headers: { cookie: second, origin, "content-type": "application/json", ...expected },
          body: JSON.stringify({ name: "旧账号的名称" }),
        },
        env,
      )
    ).status,
  ).toBe(401);
  expect((await (await otherProfile()).json<{ user: { name: string } }>()).user.name).toBe(
    beforeName,
  );
  const read = (cookie: string) =>
    app.request(`${origin}/api/outfits`, { headers: { cookie, ...expected } }, env);
  expect((await read(first)).status).toBe(200);
  expect((await read(second)).status).toBe(401);

  const before = await (await request("/bootstrap", "POST", {}, second)).json<{
    revision: number;
  }>();
  const rejectedWrite = await app.request(
    `${origin}/api/outfits`,
    {
      method: "POST",
      headers: { cookie: second, origin, "content-type": "application/json", ...expected },
      body: JSON.stringify({
        revision: before.revision,
        outfit: { name: "旧账号草稿", itemIds: [] },
      }),
    },
    env,
  );
  expect(rejectedWrite.status).toBe(401);
  const current = await (await request("/outfits", "GET", undefined, second)).json<{
    revision: number;
    outfits: unknown[];
  }>();
  expect(current.revision).toBe(before.revision);
  expect(current.outfits).toEqual([]);
});
