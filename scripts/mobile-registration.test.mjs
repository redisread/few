import assert from "node:assert/strict";
import test from "node:test";
import { submitAuthentication } from "../apps/mobile/src/features/auth/flow.ts";

function fixture(error = null) {
  const calls = [];
  const call = (name) => async (input) => {
    calls.push({ name, input });
    return { error };
  };
  return {
    calls,
    client: {
      signUp: { email: call("signup") },
      signIn: { email: call("login") },
      sendVerificationEmail: call("verify"),
      requestPasswordReset: call("forgot"),
    },
  };
}
const origin = "https://palette.jiahongw.com";
const input = { email: "test@example.com", password: "test-password-42" };
test("注册使用固定网页回调，进入验证页而不是直接授权", async () => {
  const f = fixture();
  const result = await submitAuthentication("signup", input, f.client, origin);
  assert.equal(result.mode, "verify");
  assert.equal(result.authenticated, false);
  assert.equal(f.calls[0].input.callbackURL, `${origin}/login?verified=1`);
  assert.equal(f.calls[0].input.name, "衣谱用户");
});
test("邮件故障保留验证重发入口，未知网络异常保留原表单", async () => {
  assert.equal(
    (
      await submitAuthentication(
        "signup",
        input,
        fixture({ code: "MAIL_DELIVERY_FAILED", status: 503 }).client,
        origin,
      )
    ).mode,
    "verify",
  );
  const f = fixture();
  f.client.signUp.email = async () => {
    throw Error("offline");
  };
  const result = await submitAuthentication("signup", input, f.client, origin);
  assert.equal(result.mode, "signup");
  assert.ok(result.error);
});
test("未验证登录转验证页，忘记密码使用不泄漏账号存在性的提示", async () => {
  assert.equal(
    (
      await submitAuthentication(
        "login",
        input,
        fixture({ code: "EMAIL_NOT_VERIFIED" }).client,
        origin,
      )
    ).mode,
    "verify",
  );
  const f = fixture();
  const result = await submitAuthentication("forgot", input, f.client, origin);
  assert.match(result.message, /如果这个邮箱已注册/);
  assert.equal(f.calls[0].input.redirectTo, `${origin}/reset-password`);
  assert.equal((await submitAuthentication("verify", input, f.client, origin)).mode, "verify");
});
test("无效邮箱和短注册密码不发请求，登录不改变现有密码规则", async () => {
  const f = fixture();
  assert.ok(
    (await submitAuthentication("signup", { ...input, password: "short" }, f.client, origin)).error,
  );
  assert.ok(
    (await submitAuthentication("forgot", { ...input, email: "bad" }, f.client, origin)).error,
  );
  assert.equal(f.calls.length, 0);
  assert.equal((await submitAuthentication("login", input, f.client, origin)).authenticated, true);
});

test("未验证登录邮件失败可重发，找回邮件失败留在找回表单", async () => {
  const f = fixture({ code: "MAIL_DELIVERY_FAILED", status: 503 });
  assert.equal((await submitAuthentication("login", input, f.client, origin)).mode, "verify");
  const reset = await submitAuthentication("forgot", input, f.client, origin);
  assert.equal(reset.mode, "forgot");
  assert.match(reset.error, /重置邮件/);
});
