import { env } from "cloudflare:workers";
import { bootstrapSchema, itemListSchema, itemResponseSchema } from "@palette/api/item-contracts";
import { itemInputSchema } from "@palette/api/item-input";
import { expect, it } from "vitest";
import { app } from "../apps/web/src/server/index";
import { allocateAsset, uploadAsset } from "../apps/web/src/server/services/assets";
import { bootstrap } from "../apps/web/src/server/services/bootstrap";
import { createItem } from "../apps/web/src/server/services/items";
import { imageBytes } from "./fixtures/image";

const origin = "http://localhost:5173";
async function account() {
  const email = `native-read-${crypto.randomUUID()}@example.com`;
  const body = { email, password: "native-read-password-42", name: "原生读取" };
  const signup = await app.request(
    `${origin}/api/auth/sign-up/email`,
    {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify(body),
    },
    env,
  );
  const { user } = await signup.json<{ user: { id: string } }>();
  await env.DB.prepare("UPDATE user SET email_verified=1 WHERE id=?").bind(user.id).run();
  const login = await app.request(
    `${origin}/api/auth/sign-in/email`,
    {
      method: "POST",
      headers: { "expo-origin": "palette://", "content-type": "application/json" },
      body: JSON.stringify(body),
    },
    env,
  );
  expect(login.status).toBe(200);
  return {
    id: user.id,
    cookie: login.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; "),
  };
}
it("原生Cookie读取真实分页/详情/私图，契约可解析且其他账号无权访问", async () => {
  const owner = await account();
  const initial = await bootstrap(env.DB, owner.id);
  const asset = await allocateAsset(env.DB, owner.id);
  await uploadAsset(env, owner.id, asset.id, async () => imageBytes());
  const first = await createItem(
    env.DB,
    owner.id,
    0,
    itemInputSchema.parse({
      name: "原生白衬衫",
      typeId: "top_shirt",
      imageIds: [asset.id],
      sceneIds: [initial.scenes[0]?.id],
      seasons: ["spring"],
    }),
  );
  await createItem(
    env.DB,
    owner.id,
    first.revision,
    itemInputSchema.parse({ name: "第二件衣物", typeId: "top_shirt" }),
  );
  const read = (path: string, cookie = owner.cookie) =>
    app.request(`${origin}${path}`, { headers: { cookie } }, env);
  const list = itemListSchema.parse(await (await read("/api/items?limit=1")).json());
  expect(list.totalCount).toBe(2);
  expect(list.nextCursor).toBeTruthy();
  const next = itemListSchema.parse(
    await (
      await read(`/api/items?limit=1&cursor=${encodeURIComponent(list.nextCursor ?? "")}`)
    ).json(),
  );
  expect(next.items[0]?.id).not.toBe(list.items[0]?.id);
  expect(
    itemResponseSchema.parse(await (await read(`/api/items/${first.id}`)).json()).item.imageIds,
  ).toEqual([asset.id]);
  expect(bootstrapSchema.parse(await (await read("/api/scenes")).json()).scenes).toHaveLength(4);
  const image = await read(`/api/assets/${asset.id}/content?viewer=${owner.id}`);
  expect(image.status).toBe(200);
  expect(new Uint8Array(await image.arrayBuffer())).toEqual(imageBytes());
  const other = await account();
  expect(itemListSchema.parse(await (await read("/api/items", other.cookie)).json()).items).toEqual(
    [],
  );
  expect((await read(`/api/items/${first.id}`, other.cookie)).status).toBe(404);
  expect(
    (await read(`/api/assets/${asset.id}/content?viewer=${owner.id}`, other.cookie)).status,
  ).toBe(404);
  await env.DB.prepare("DELETE FROM session WHERE user_id=?").bind(owner.id).run();
  expect((await read("/api/items")).status).toBe(401);
});
