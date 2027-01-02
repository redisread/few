import { env } from "cloudflare:workers";
import { itemInputSchema } from "@few/api/item-input";
import { outfitInputSchema } from "@few/api/outfit-contracts";
import { expect, it } from "vitest";
import { initializeRevision } from "../apps/server/src/db/commit";
import { updateItem } from "../apps/server/src/services/item-edit";
import { createItem } from "../apps/server/src/services/items";
import { getOutfit, listOutfits } from "../apps/server/src/services/outfit-read";
import { copyOutfit, saveOutfit, setOutfitFavorite } from "../apps/server/src/services/outfits";

async function owner() {
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO user(id,name,email) VALUES(?,?,?)")
    .bind(id, "穿搭测试", `${id}@example.com`)
    .run();
  await initializeRevision(env.DB, id);
  return id;
}
it("创建完整穿搭、独立收藏与复制，状态先筛选再分页，清理动态失效", async () => {
  const userId = await owner();
  const ids: string[] = [];
  for (const typeId of ["top_shirt", "bottom_trousers", "shoes_sneakers"])
    ids.push(
      (
        await createItem(
          env.DB,
          userId,
          ids.length,
          itemInputSchema.parse({ name: typeId, typeId }),
        )
      ).id,
    );
  const outfit = await saveOutfit(
    env.DB,
    userId,
    3,
    outfitInputSchema.parse({ name: "日常", itemIds: ids }),
  );
  expect((await getOutfit(env.DB, userId, outfit.id))?.status).toBe("valid");
  await setOutfitFavorite(env.DB, userId, outfit.id, 4, true);
  const copy = await copyOutfit(env.DB, userId, outfit.id, 5);
  expect((await getOutfit(env.DB, userId, copy.id))?.isFavorite).toBe(false);
  await saveOutfit(env.DB, userId, 6, outfitInputSchema.parse({ itemIds: [] }));
  expect((await listOutfits(env.DB, userId, { filter: "valid", limit: 1 })).outfits).toHaveLength(
    1,
  );
  expect((await listOutfits(env.DB, userId, { filter: "valid", limit: 1 })).totalCount).toBe(2);
  expect((await listOutfits(env.DB, userId, { filter: "draft", limit: 1 })).outfits[0]?.name).toBe(
    "未命名穿搭",
  );
  await expect(
    updateItem(
      env.DB,
      userId,
      ids[0] ?? "",
      7,
      itemInputSchema.parse({ name: "错误类型", typeId: "shoes_boots" }),
    ),
  ).rejects.toThrow("部位数量");
  await env.DB.prepare(
    "INSERT INTO item_clearances(id,user_id,item_id,cleared_on,disposition,created_at) VALUES(?,?,?,?,?,?)",
  )
    .bind(crypto.randomUUID(), userId, ids[0], "2026-10-25", "donated", Date.now())
    .run();
  expect((await getOutfit(env.DB, userId, outfit.id))?.status).toBe("invalid");
  expect(
    (await listOutfits(env.DB, userId, { filter: "favorite", limit: 20 })).outfits[0]?.status,
  ).toBe("invalid");
  expect((await listOutfits(env.DB, userId, { filter: "valid", limit: 20 })).outfits).toHaveLength(
    0,
  );
  expect(
    (await listOutfits(env.DB, userId, { filter: "invalid", limit: 20 })).outfits,
  ).toHaveLength(2);
  expect(
    (await listOutfits(env.DB, userId, { filter: "invalid", limit: 1, page: 2 })).outfits,
  ).toHaveLength(1);
  expect(
    (await listOutfits(env.DB, userId, { filter: "invalid", limit: 1, page: 2 })).totalCount,
  ).toBe(2);
  expect(await getOutfit(env.DB, await owner(), outfit.id)).toBeNull();
  const invalidCopy = await copyOutfit(env.DB, userId, outfit.id, 7);
  expect((await getOutfit(env.DB, userId, invalidCopy.id))?.status).toBe("invalid");
});
it("自由拼贴保存保留全部衣物部位与原始顺序", async () => {
  const userId = await owner();
  let revision = 0;
  const ids: string[] = [];
  for (const typeId of [
    "top_shirt",
    "bottom_trousers",
    "onepiece_dress",
    "shoes_sneakers",
    "underwear_socks",
    "accessory_bag",
  ]) {
    const item = await createItem(
      env.DB,
      userId,
      revision,
      itemInputSchema.parse({ name: typeId, typeId }),
    );
    ids.push(item.id);
    revision = item.revision;
  }

  const saved = await saveOutfit(
    env.DB,
    userId,
    revision,
    outfitInputSchema.parse({ name: "自由拼贴", itemIds: ids }),
  );

  expect((await getOutfit(env.DB, userId, saved.id))?.items.map(({ id }) => id)).toEqual(ids);
});

it("超量上装和跨用户选衣不能写入，不消耗版本", async () => {
  const userId = await owner();
  const ids: string[] = [];
  for (let i = 0; i < 4; i++)
    ids.push(
      (
        await createItem(
          env.DB,
          userId,
          i,
          itemInputSchema.parse({ name: "上装", typeId: "top_shirt" }),
        )
      ).id,
    );
  await expect(
    saveOutfit(env.DB, userId, 4, outfitInputSchema.parse({ itemIds: ids })),
  ).rejects.toThrow("上装");
  const other = await owner();
  await expect(
    saveOutfit(env.DB, other, 0, outfitInputSchema.parse({ itemIds: [ids[0]] })),
  ).rejects.toThrow("衣物");
  expect(
    await env.DB.prepare("SELECT revision FROM wardrobe_revisions WHERE user_id=?")
      .bind(userId)
      .first(),
  ).toEqual({ revision: 4 });
});

it("穿搭副本换效果图不影响原图，外部账户图片不能关联", async () => {
  const { allocateAsset, uploadAsset } = await import("../apps/server/src/services/assets");
  const { imageBytes } = await import("./fixtures/image");
  const userId = await owner();
  const first = await allocateAsset(env.DB, userId);
  const second = await allocateAsset(env.DB, userId);
  for (const asset of [first, second])
    await uploadAsset(env, userId, asset.id, async () => imageBytes());
  const original = await saveOutfit(
    env.DB,
    userId,
    0,
    outfitInputSchema.parse({ name: "效果图", itemIds: [], imageId: first.id }),
  );
  const copy = await copyOutfit(env.DB, userId, original.id, 1);
  expect((await getOutfit(env.DB, userId, copy.id))?.imageId).toBe(first.id);
  await saveOutfit(
    env.DB,
    userId,
    2,
    outfitInputSchema.parse({ name: "新效果图", itemIds: [], imageId: second.id }),
    copy.id,
  );
  expect((await getOutfit(env.DB, userId, original.id))?.imageId).toBe(first.id);
  expect((await getOutfit(env.DB, userId, copy.id))?.imageId).toBe(second.id);
  await expect(
    saveOutfit(
      env.DB,
      await owner(),
      0,
      outfitInputSchema.parse({ itemIds: [], imageId: first.id }),
    ),
  ).rejects.toThrow("图片已过期或不可用");
});

it("草稿读取返回具体缺少部位，支持上下装、连体与空组合", async () => {
  const userId = await owner();
  let revision = 0;
  const ids: string[] = [];
  for (const typeId of ["top_shirt", "bottom_trousers", "onepiece_dress", "shoes_sneakers"]) {
    const item = await createItem(
      env.DB,
      userId,
      revision,
      itemInputSchema.parse({ name: typeId, typeId }),
    );
    ids.push(item.id);
    revision = item.revision;
  }
  for (const [members, missing] of [
    [
      [],
      [
        ["top", "bottom", "shoes"],
        ["onepiece", "shoes"],
      ],
    ],
    [[ids[0], ids[1]], [["shoes"]]],
    [[ids[2]], [["shoes"]]],
    [[ids[2], ids[3]], []],
  ] as const) {
    const saved = await saveOutfit(
      env.DB,
      userId,
      revision,
      outfitInputSchema.parse({ itemIds: members }),
    );
    revision = saved.revision;
    expect((await getOutfit(env.DB, userId, saved.id))?.missingGroups).toEqual(missing);
  }
});
