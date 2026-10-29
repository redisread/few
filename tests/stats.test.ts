import { env } from "cloudflare:workers";
import { itemInputSchema } from "@palette/api/item-input";
import { expect, it } from "vitest";
import { bootstrap } from "../apps/web/src/server/services/bootstrap";
import { clearItem } from "../apps/web/src/server/services/clearances";
import { deleteItem } from "../apps/web/src/server/services/deletions";
import { createItem } from "../apps/web/src/server/services/items";
import { saveOutfit, setOutfitFavorite } from "../apps/web/src/server/services/outfits";
import { readStats } from "../apps/web/src/server/services/stats";

it("金额不被多选放大，空衣橱仍保留清理与穿搭统计，已删除排除", async () => {
  const userId = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO user(id,name,email) VALUES(?,?,?)")
    .bind(userId, "统计", `${userId}@example.com`)
    .run();
  const initial = await bootstrap(env.DB, userId);
  const a = await createItem(
    env.DB,
    userId,
    0,
    itemInputSchema.parse({
      name: "多选衣物",
      typeId: "top_shirt",
      priceFen: 10000,
      seasons: ["spring", "summer"],
      sceneIds: initial.scenes.slice(0, 2).map((row) => row.id),
    }),
  );
  const b = await createItem(
    env.DB,
    userId,
    1,
    itemInputSchema.parse({ name: "零元", typeId: "bottom_trousers", priceFen: 0 }),
  );
  const c = await createItem(
    env.DB,
    userId,
    2,
    itemInputSchema.parse({ name: "未填写", typeId: "shoes_boots" }),
  );
  const outfit = await saveOutfit(env.DB, userId, 3, {
    name: "完整组合",
    itemIds: [a.id, b.id, c.id],
    imageId: null,
  });
  await setOutfitFavorite(env.DB, userId, outfit.id, 4, true);
  const full = await readStats(env.DB, userId, {});
  expect(full.current.count).toBe(3);
  expect(full.current.pricedCount).toBe(2);
  expect(full.current.totalPriceFen).toBe(10000);
  expect(full.current.priceCoverage).toBeCloseTo(2 / 3);
  expect(full.current.bySeason).toHaveLength(2);
  expect(full.current.byScene).toHaveLength(2);
  expect(full.outfits.valid).toBe(1);
  await clearItem(env.DB, userId, a.id, {
    revision: 5,
    clearedOn: "2026-09-01",
    disposition: "sold",
    reason: null,
  });
  const partly = await readStats(env.DB, userId, {});
  expect(partly.current.totalPriceFen).toBe(0);
  expect(partly.current.pricedCount).toBe(1);
  expect(partly.outfits.invalid).toBe(1);
  expect(partly.outfits.favorite).toBe(1);
  await clearItem(env.DB, userId, b.id, {
    revision: 6,
    clearedOn: "2026-10-01",
    disposition: "donated",
    reason: null,
  });
  await clearItem(env.DB, userId, c.id, {
    revision: 7,
    clearedOn: "2026-10-25",
    disposition: "other",
    reason: null,
  });
  const empty = await readStats(env.DB, userId, {});
  expect(empty.current.count).toBe(0);
  expect(empty.current.totalPriceFen).toBeNull();
  expect(empty.current.priceCoverage).toBeNull();
  expect(empty.clearances.count).toBe(3);
  expect(empty.outfits.invalid).toBe(1);
  expect(
    (await readStats(env.DB, userId, { from: "2026-10-01", to: "2026-10-24" })).clearances.count,
  ).toBe(1);
  await deleteItem(env.DB, userId, a.id, 8, true);
  const deleted = await readStats(env.DB, userId, {});
  expect(deleted.clearances.count).toBe(2);
  expect(deleted.outfits.total).toBe(0);
  expect(deleted.outfits.favorite).toBe(0);
  const other = await readStats(env.DB, "other", {});
  expect(other.current.count).toBe(0);
  expect(other.clearances.count).toBe(0);
  expect(other.outfits.total).toBe(0);
});
