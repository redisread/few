import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

export const origin = "http://localhost:5191";
export const password = "local-nsh-smoke-password";

export async function account() {
  const email = `nsh-smoke-${crypto.randomUUID()}@example.com`;
  const reply = await fetch(`${origin}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ email, name: "NSH 测试账号", password }),
  });
  assert.ok([200, 503].includes(reply.status), `local signup: ${reply.status}`);
  execFileSync(
    "corepack",
    [
      "pnpm",
      "exec",
      "wrangler",
      "d1",
      "execute",
      "DB",
      "--local",
      "--command",
      `UPDATE user SET email_verified=1 WHERE email='${email}'`,
    ],
    { stdio: "pipe", cwd: fileURLToPath(new URL("../../../", import.meta.url)) },
  );
  return email;
}

async function seedPrivatePhoto(email) {
  const signIn = await fetch(`${origin}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, rememberMe: true }),
    redirect: "manual",
  });
  assert.ok(signIn.ok, `fixture signin: ${signIn.status}`);
  const cookie = signIn.headers
    .getSetCookie()
    .find((value) => value.startsWith("better-auth.session_token="))
    ?.split(";")[0];
  assert.ok(cookie, "local server returned a fixture session");
  async function post(path, body) {
    const response = await fetch(origin + path, {
      method: "POST",
      headers: { Cookie: cookie, Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      redirect: "error",
    });
    assert.ok(response.ok, `fixture ${path}: ${response.status}`);
    return response.json();
  }
  const { revision } = await post("/api/bootstrap", {});
  const { id } = await post("/api/assets", {});
  const jpeg = await sharp({
    create: { width: 48, height: 24, channels: 3, background: "#285566" },
  })
    .jpeg()
    .toBuffer();
  const uploaded = await fetch(`${origin}/api/assets/${id}/content`, {
    method: "PUT",
    headers: { Cookie: cookie, Origin: origin, "Content-Type": "image/jpeg" },
    body: jpeg,
    redirect: "error",
  });
  assert.ok(uploaded.ok, `fixture upload: ${uploaded.status}`);
  const privateItem = "iOS 私图验证";
  const editableItem = "iOS 编辑私图";
  const created = await post("/api/items", {
    revision,
    item: { name: privateItem, typeId: "top_shirt", imageIds: [id] },
  });
  await post("/api/items", {
    revision: created.revision,
    item: { name: editableItem, typeId: "top_shirt", imageIds: [id] },
  });
  await post("/api/auth/sign-out", {});
  return { privateItem, editableItem };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const first = await account();
  const second = await account();
  const items = await seedPrivatePhoto(first);
  const root = new URL("../native/ios/.local/Accounts.json", import.meta.url);
  await writeFile(root, JSON.stringify({ first, second, password, ...items }), { mode: 0o600 });
}
