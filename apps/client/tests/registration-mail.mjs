import assert from "node:assert/strict";
import { setTimeout } from "node:timers/promises";
import { origin } from "./local-accounts.mjs";

export async function mailFor(email) {
  const secret = process.env.PALETTE_REGISTRATION_TEST_SECRET;
  assert.ok(secret, "use the local registration test Worker");
  const response = await fetch(`${origin}/api/__nsh-registration-test/mail`, {
    method: "POST",
    headers: { "X-NSH-Registration-Test": secret },
    body: email,
    redirect: "error",
  });
  assert.equal(response.status, 200, "local mailbox response");
  return response.json();
}

export function verificationLink(message) {
  const link = message?.match(/https?:\/\/\S+/)?.[0];
  assert.ok(link, "verification email contains a link");
  const url = new URL(link);
  assert.equal(url.origin, origin);
  assert.equal(url.pathname, "/api/auth/verify-email");
  assert.ok(url.searchParams.has("token"));
  assert.equal(url.searchParams.get("callbackURL"), "/login?verified=1");
  return url;
}

export async function verifyLatestMail(email, priorCount) {
  const messages = await mailFor(email);
  assert.ok(
    messages.length > priorCount,
    "a real verification email was added to the local mailbox",
  );
  const url = verificationLink(messages.at(-1));
  const verified = await fetch(url, { redirect: "manual" });
  assert.equal(verified.status, 302);
  const redirect = new URL(verified.headers.get("location"), origin);
  assert.equal(redirect.href, `${origin}/login?verified=1`);
}

export async function waitForResendAndVerify(email) {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    const messages = await mailFor(email);
    // Registration and an attempted unverified login each send before explicit resend.
    if (messages.length >= 3) {
      await verifyLatestMail(email, 2);
      return;
    }
    await setTimeout(300);
  }
  throw new Error("未收到模拟器重发的验证邮件");
}
