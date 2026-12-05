import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { origin, password } from "./local-accounts.mjs";
import { mailFor, verifyLatestMail, waitForResendAndVerify } from "./registration-mail.mjs";

const [action, file] = process.argv.slice(2);
assert.ok(file, "provide a local native fixture path");
if (action === "seed") {
  const first = `registration-new-${crypto.randomUUID().slice(0, 8)}@example.com`;
  const second = `registration-existing-${crypto.randomUUID().slice(0, 8)}@example.com`;
  assert.deepEqual(await mailFor(second), [], "start against the isolated test mailbox");
  const response = await fetch(`${origin}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({
      email: second,
      password,
      name: "旧测试账号",
      callbackURL: "/login?verified=1",
    }),
  });
  assert.ok(response.ok, `existing fixture registration: ${response.status}`);
  await response.body?.cancel();
  await verifyLatestMail(second, 0);
  await writeFile(
    file,
    JSON.stringify({
      first,
      second,
      password,
      registration: true,
      mailboxKey: process.env.PALETTE_REGISTRATION_TEST_SECRET,
    }),
    {
      mode: 0o600,
    },
  );
} else {
  assert.equal(action, "verify");
  const { first } = JSON.parse(await readFile(file, "utf8"));
  assert.match(first, /^registration-new-[0-9a-f-]+@example\.com$/);
  await waitForResendAndVerify(first);
  console.log("本地注册、未验证时登录提示及重发邮件均已收到，已打开最终验证链接");
}
