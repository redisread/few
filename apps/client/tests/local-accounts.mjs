import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { pattern } from "./photo-crop-fixture.mjs";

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

export async function seedPrivatePhoto(email, { withHistory, withCrop } = {}) {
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
  async function image(width, background, fixture) {
    const { id } = await post("/api/assets", {});
    const jpeg =
      fixture ??
      (await sharp({ create: { width, height: 24, channels: 3, background } })
        .jpeg()
        .toBuffer());
    const uploaded = await fetch(`${origin}/api/assets/${id}/content`, {
      method: "PUT",
      headers: { Cookie: cookie, Origin: origin, "Content-Type": "image/jpeg" },
      body: jpeg,
      redirect: "error",
    });
    assert.ok(uploaded.ok, `fixture upload: ${uploaded.status}`);
    await uploaded.body?.cancel();
    return id;
  }
  const id = await image(48, "#285566");
  const privateItem = "iOS 私图验证";
  const editableItem = "iOS 编辑私图";
  const created = await post("/api/items", {
    revision,
    item: { name: privateItem, typeId: "top_shirt", imageIds: [id] },
  });
  const editable = await post("/api/items", {
    revision: created.revision,
    item: { name: editableItem, typeId: "top_shirt", imageIds: [id] },
  });
  const fixtures = { privateItem, editableItem, privateItemId: created.id, privatePhotoId: id };
  if (withHistory) {
    const clearedItem = "History fixture";
    const historyPhotos = [id, await image(64, "#963451")];
    const historical = await post("/api/items", {
      revision: editable.revision,
      item: { name: clearedItem, typeId: "top_shirt", imageIds: historyPhotos },
    });
    const outfit = await post("/api/outfits", {
      revision: historical.revision,
      outfit: { name: "Historical fixture outfit", itemIds: [historical.id] },
    });
    await post(`/api/items/${historical.id}/clearance`, {
      revision: outfit.revision,
      clearedOn: "2026-04-16",
      disposition: "donated",
      reason: "Local history fixture",
    });
    Object.assign(fixtures, { clearedItem, historyItemId: historical.id, historyPhotos });
  }
  if (withCrop) {
    const cropItem = "裁剪模拟器验证";
    const fixture = await sharp(await pattern(1920, 1280, [280, 320], [200, 1056]))
      .jpeg()
      .toBuffer();
    const boundary = await sharp(await pattern(220, 99, [110, 48]))
      .jpeg()
      .toBuffer();
    const cropImages = [await image(1920, "#bbb", fixture), id, await image(220, "#bbb", boundary)];
    const item = await post("/api/items", {
      revision: editable.revision,
      item: { name: cropItem, typeId: "top_shirt", imageIds: cropImages },
    });
    Object.assign(fixtures, { cropItem, cropItemId: item.id, cropImages });
  }
  await post("/api/auth/sign-out", {});
  return fixtures;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const first = await account();
  const second = await account();
  const withHistory = process.argv.includes("--history");
  const withCrop = process.argv.includes("--crop");
  assert.ok(!(withHistory && withCrop), "choose a single optional fixture");
  const items = await seedPrivatePhoto(first, { withHistory, withCrop });
  const root = new URL("../native/ios/.local/Accounts.json", import.meta.url);
  await writeFile(root, JSON.stringify({ first, second, password, ...items }), { mode: 0o600 });
}
