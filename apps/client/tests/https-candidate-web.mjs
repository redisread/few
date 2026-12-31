import assert from "node:assert/strict";
import { createHash, X509Certificate } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { chromium, expect } from "@playwright/test";
import sharp from "sharp";
import { candidateOrigin as origin } from "../scripts/https-candidate.mjs";

const [tls, mode] = process.argv.slice(2);
const secret = process.env.PALETTE_REGISTRATION_TEST_SECRET;
assert.ok(tls && secret, "pass the TLS directory and use the isolated test mailbox secret");
assert.ok(!mode || mode === "--install", "supported option: --install");
const certificate = new X509Certificate(await readFile(join(tls, "cert.pem")));
const key = certificate.publicKey.export({ format: "der", type: "spki" });
const pin = createHash("sha256").update(key).digest("base64");
const profile = await mkdtemp(join(tmpdir(), "palette-nsh-candidate-chrome-"));
const context = await chromium.launchPersistentContext(profile, {
  channel: "chromium",
  headless: mode !== "--install",
  args: [`--ignore-certificate-errors-spki-list=${pin}`],
  viewport: { width: 390, height: 844 },
});
const first = `https-first-${crypto.randomUUID()}@example.com`;
const second = `https-second-${crypto.randomUUID()}@example.com`;
const password = "synthetic-candidate-password-1!";
const newPassword = "synthetic-candidate-password-2!";
const itemName = "候选私图衬衫";
const outfitName = "候选书签穿搭";
const actionHeaders = { Origin: origin, "X-Palette-Web-Client": "nsh" };

let apiRetryAt = 0;
context.on("response", (response) => {
  if (!response.url().startsWith(`${origin}/api/`) || response.status() !== 429) return;
  const retry = Number(response.headers()["x-retry-after"]);
  if (retry >= 1 && retry <= 60) apiRetryAt = Math.max(apiRetryAt, Date.now() + (retry + 1) * 1000);
});

function button(page, name) {
  return page.getByRole("button", { name, exact: true });
}
function heading(page, name) {
  return page.getByRole("heading", { name, exact: true });
}
function field(page, name) {
  return page.locator(`input[aria-label="${name}"]`);
}
async function post(path, data, status = 200, headers = actionHeaders) {
  const response = await context.request.post(origin + path, { data, headers });
  assert.equal(response.status(), status, path);
  return response;
}
async function mailLink(email, path) {
  // A separate TLS client trusts only the generated certificate. Browser sessions never get the secret.
  const response = await fetch(`${origin}/api/__nsh-registration-test/mail`, {
    method: "POST",
    headers: { "X-NSH-Registration-Test": secret },
    body: email,
    redirect: "error",
  });
  assert.equal(response.status, 200, "local mailbox responds over trusted TLS");
  const messages = await response.json();
  const match = messages.at(-1)?.match(/https:\/\/\S+/)?.[0];
  assert.ok(match, "test mailbox received the link");
  const url = new URL(match);
  assert.equal(url.origin, origin);
  assert.ok(url.pathname.startsWith(path), url.pathname);
  return url;
}
async function login(page, email, value, status = 204) {
  async function attempt() {
    await field(page, "邮箱地址").fill(email);
    await field(page, "密码").fill(value);
    const reply = page.waitForResponse(
      (r) => r.url() === `${origin}/api/auth/sign-in/email` && r.request().method() === "POST",
    );
    await button(page, "登录").click();
    return reply;
  }
  let response = await attempt();
  if (response.status() === 429) {
    const wait = Number(await response.headerValue("X-Retry-After"));
    assert.ok(wait >= 1 && wait <= 60, "Better Auth returned bounded retry timing");
    await setTimeout((wait + 1) * 1000);
    response = await attempt();
  }
  assert.equal(response.status(), status);
}

async function expectEmptyWardrobe(page) {
  const empty = page.getByText("衣橱暂无衣物", { exact: true });
  const limited = page.getByRole("alert").filter({ hasText: /Too many requests/ });
  await expect(empty.or(limited)).toBeVisible();
  if (await limited.isVisible()) {
    const remaining = apiRetryAt - Date.now();
    assert.ok(apiRetryAt > 0 && remaining <= 61_000, "the isolated backend supplied retry timing");
    if (remaining > 0) await setTimeout(remaining);
    const retrySession = button(page, "检查会话");
    if (await retrySession.isVisible()) await retrySession.click();
    else await button(page, "刷新衣橱").click();
  }
  await expect(empty).toBeVisible();
}

try {
  const page = context.pages()[0] ?? (await context.newPage());
  const document = await page.goto(origin);
  assert.equal(document.status(), 200);
  const security = await document.securityDetails();
  assert.ok(security?.protocol.startsWith("TLS"));
  assert.equal(await page.evaluate(() => window.isSecureContext), true);
  await expect(heading(page, "登录衣橱")).toBeVisible();
  const manifest = await context.request.get(`${origin}/manifest.webmanifest`);
  assert.equal(manifest.status(), 200);
  assert.match(manifest.headers()["content-type"], /manifest\+json/);
  const foreignManifest = await context.request.get(`${origin}/manifest.webmanifest`, {
    headers: { Origin: "http://localhost:4319" },
  });
  assert.equal(foreignManifest.headers()["access-control-allow-origin"], undefined);
  const sentinels = [
    `.dev.vars.nsh-candidate-test-${crypto.randomUUID()}`,
    `nsh-candidate-test-${crypto.randomUUID()}.key`,
  ];
  for (const sentinel of sentinels) {
    const sentinelFile = fileURLToPath(new URL(`../../web/${sentinel}`, import.meta.url));
    await writeFile(sentinelFile, "harmless fixture", { flag: "wx", mode: 0o600 });
    try {
      const restricted = await context.request.get(`${origin}/${sentinel}`);
      assert.ok([403, 404].includes(restricted.status()), "candidate rejects reserved local files");
    } finally {
      await rm(sentinelFile);
    }
  }
  const { id, start_url, scope, display, icons } = await manifest.json();
  assert.deepEqual(
    { id, start_url, scope, display },
    {
      id: "/",
      start_url: "/",
      scope: "/",
      display: "standalone",
    },
  );
  assert.equal(
    await page.locator('link[rel="manifest"]').getAttribute("href"),
    "/manifest.webmanifest",
  );
  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
  assert.ok(apple);
  for (const icon of [...icons, { src: apple }]) {
    const png = await context.request.get(new URL(icon.src, origin).href);
    assert.equal(png.status(), 200);
    assert.equal((await png.body()).subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  }

  const unknown = await context.request.post(`${origin}/api/__nsh-registration-test/mail`, {
    data: first,
  });
  assert.equal(unknown.status(), 404);
  await button(page, "注册账号").click();
  await field(page, "邮箱地址").fill(first);
  await field(page, "密码").fill(password);
  await button(page, "发送验证邮件").click();
  await expect(heading(page, "验证邮箱")).toBeVisible();
  assert.equal((await context.request.get(`${origin}/api/items`)).status(), 401);
  const verification = await mailLink(first, "/api/auth/verify-email");
  assert.equal(verification.searchParams.get("callbackURL"), "/login?verified=1");
  await page.goto(verification.href);
  await expect(page).toHaveURL(`${origin}/login?verified=1`);
  await expect(page.getByText("邮箱已验证，请登录。", { exact: true })).toBeVisible();
  await login(page, first, password);
  await expect(heading(page, "我的衣橱")).toBeVisible();

  const cookie = (await context.cookies(origin)).find(({ name }) =>
    name.endsWith(".session_token"),
  );
  assert.ok(cookie?.httpOnly && cookie.secure && cookie.sameSite === "Lax");
  assert.equal(cookie.path, "/");
  assert.ok(!cookie.domain.startsWith("."));
  const session = await context.request.get(`${origin}/api/auth/get-session`, {
    headers: actionHeaders,
  });
  const identity = await session.json();
  assert.deepEqual(Object.keys(identity), ["user"]);
  assert.deepEqual(Object.keys(identity.user).sort(), ["emailVerified", "id"]);
  assert.equal(identity.user.emailVerified, true);

  const jpeg = await sharp({
    create: { width: 32, height: 24, channels: 3, background: "#496f69" },
  })
    .jpeg()
    .toBuffer();
  const { revision } = await (await post("/api/bootstrap", {})).json();
  const { id: asset } = await (await post("/api/assets", {}, 201)).json();
  const photoURL = `${origin}/api/assets/${asset}/content`;
  const upload = await context.request.put(photoURL, {
    data: jpeg,
    headers: { ...actionHeaders, "Content-Type": "image/jpeg" },
  });
  assert.equal(upload.status(), 200);
  const item = await (
    await post(
      "/api/items",
      {
        revision,
        item: { name: itemName, typeId: "top_shirt", imageIds: [asset] },
      },
      201,
    )
  ).json();
  const outfit = await (
    await post(
      "/api/outfits",
      {
        revision: item.revision,
        outfit: { name: outfitName, itemIds: [item.id], imageId: asset },
      },
      201,
    )
  ).json();

  await page.goto(`${origin}/items/${item.id}`);
  await expect(page).toHaveURL(`${origin}/#item=${item.id}`);
  await expect(page.getByRole("img", { name: itemName, exact: true })).toBeVisible();
  assert.deepEqual(await (await context.request.get(photoURL)).body(), jpeg);
  await page.goto(`${origin}/outfits/${outfit.id}`);
  await expect(page).toHaveURL(`${origin}/#outfit=${outfit.id}`);
  await expect(heading(page, outfitName)).toBeVisible();
  await expect(page.getByRole("img", { name: "穿搭效果图", exact: true })).toBeVisible();
  await page.goto(`${origin}/?q=${encodeURIComponent(itemName)}`);
  await expect(page.getByRole("textbox", { name: "搜索衣物" })).toHaveValue(itemName);
  await expect(page.getByText(itemName, { exact: true })).toBeVisible();
  await page.goto(origin);
  await expect(heading(page, "我的衣橱")).toBeVisible();

  if (mode === "--install") {
    const devtools = await context.newCDPSession(page);
    const manifestStatus = await devtools.send("Page.getAppManifest");
    assert.equal(manifestStatus.url, `${origin}/manifest.webmanifest`);
    const manifestId = `${origin}/`;
    await devtools.send("PWA.install", { manifestId, installUrlOrBundleUrl: manifestId });
    try {
      // CDP installs the app silently. Choose the app-window preference in the temporary profile.
      await devtools.send("PWA.changeAppUserSettings", { manifestId, displayMode: "standalone" });
      const [installed] = await Promise.all([
        context.waitForEvent("page"),
        devtools.send("PWA.launch", { manifestId }),
      ]);
      await expect(installed).toHaveURL(manifestId);
      await expect
        .poll(() => installed.evaluate(() => matchMedia("(display-mode: standalone)").matches))
        .toBe(true);
      await expect(heading(installed, "我的衣橱")).toBeVisible();
      await button(installed, itemName).click();
      await expect(installed.getByRole("img", { name: itemName, exact: true })).toBeVisible();
      assert.deepEqual(await (await installed.request.get(photoURL)).body(), jpeg);
      await installed.close();
    } finally {
      await devtools.send("PWA.uninstall", { manifestId });
    }
  }

  await button(page, "我的").click();
  await button(page, "退出登录").click();
  await expect(heading(page, "登录衣橱")).toBeVisible();
  await button(page, "忘记密码？").click();
  await field(page, "邮箱地址").fill(first);
  await button(page, "发送重置链接").click();
  await expect(
    page.getByText("如果这个邮箱已注册，你将收到密码重置邮件。", { exact: true }),
  ).toBeVisible();
  const reset = await mailLink(first, "/api/auth/reset-password/");
  await page.goto(reset.href);
  assert.equal(new URL(page.url()).pathname, "/reset-password");
  await page.getByLabel("密码", { exact: true }).fill(newPassword);
  await page.getByRole("button", { name: "保存新密码", exact: true }).click();
  await expect(page).toHaveURL(`${origin}/login?reset=1`);
  await expect(page.getByText("密码已更新，请使用新密码登录。", { exact: true })).toBeVisible();
  await login(page, first, password, 401);
  await login(page, first, newPassword);
  await button(page, itemName).click();
  await expect(page.getByRole("img", { name: itemName, exact: true })).toBeVisible();
  assert.deepEqual(await (await page.request.get(photoURL)).body(), jpeg);
  const legacy = await context.newPage();
  await legacy.goto(`${origin}/?q=${encodeURIComponent(itemName)}`);
  const legacyPhoto = legacy.locator(`img[src*="${asset}"]`);
  await expect(legacyPhoto).toBeVisible();

  await post(
    "/api/auth/sign-up/email",
    {
      email: second,
      name: "候选第二账号",
      password,
      callbackURL: "/login?verified=1",
    },
    204,
  );
  const other = await context.newPage();
  await other.goto((await mailLink(second, "/api/auth/verify-email")).href);
  // The successful verification can open the existing wardrobe when a cookie is already present.
  await button(other, "我的").click();
  await button(other, "退出登录").click();
  await expect(heading(page, "登录衣橱")).toBeVisible();
  await expect(legacyPhoto).toHaveCount(0);
  await expect(legacy.getByText(itemName, { exact: true })).toHaveCount(0);
  await login(other, second, password);
  await expectEmptyWardrobe(other);
  await expect(page.getByRole("img", { name: itemName, exact: true })).toHaveCount(0);
  await expect(page.getByText(itemName, { exact: true })).toHaveCount(0);
  await legacy.goto(`${origin}/?q=${encodeURIComponent(itemName)}`);
  await expect(legacy.getByText("没有找到符合条件的衣物")).toBeVisible();
  await expect(legacyPhoto).toHaveCount(0);
  assert.equal((await context.request.get(photoURL)).status(), 404);
  assert.equal((await context.request.get(`${origin}/api/items/${item.id}`)).status(), 404);
  const pinned = await context.request.get(`${origin}/api/items`, {
    headers: { ...actionHeaders, "X-Palette-Expected-Owner": identity.user.id },
  });
  assert.equal(pinned.status(), 401);
  console.log(
    "HTTPS Chromium：主页、安装身份、旧书签、邮件验证与重置、安全 Cookie、私图与换号通过",
  );
  if (mode === "--install") console.log("Chromium 安装后从启动 URL 打开 standalone 窗口并复用会话");
} finally {
  await context.close();
  await rm(profile, { recursive: true, force: true });
}
