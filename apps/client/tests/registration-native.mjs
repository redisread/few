import assert from "node:assert/strict";
import { constants } from "node:fs";
import { open, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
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
  const iosFixture = fileURLToPath(new URL("../native/ios/.local/Accounts.json", import.meta.url));
  const isIos = resolve(file) === iosFixture;
  const contents = {
    first,
    second,
    password,
    registration: true,
    ...(isIos ? { mailboxKey: process.env.PALETTE_REGISTRATION_TEST_SECRET } : {}),
  };
  const output = await open(
    file,
    constants.O_WRONLY | constants.O_CREAT | constants.O_TRUNC | constants.O_NOFOLLOW,
    0o600,
  );
  try {
    await output.chmod(0o600);
    await output.writeFile(JSON.stringify(contents));
  } finally {
    await output.close();
  }
} else {
  const { first } = JSON.parse(await readFile(file, "utf8"));
  assert.match(first, /^registration-new-[a-f0-9]{8}@example\.com$/);
  if (action === "check") {
    assert.deepEqual(
      await mailFor(first),
      [],
      "the current test mailbox must have a clean fixture",
    );
  } else {
    assert.equal(action, "verify");
    await waitForResendAndVerify(first);
    console.log("本地注册、未验证时登录提示及重发邮件均已收到，已打开最终验证链接");
  }
}
