import { logger } from "@few/observability/server";
import { type SQL, sql } from "drizzle-orm";
import { prepared } from "../db/commit";
import { demoFixture } from "./fixture";
import { DEMO_EMAIL, DEMO_USER_ID } from "./identity";
import { demoImages, isDemoSeedAsset } from "./images";

function requiredId<K>(ids: Map<K, string>, key: K): string {
  const id = ids.get(key);
  if (!id) throw new Error("演示数据关联不存在");
  return id;
}

const DAY = 86_400_000;
// 北京时间 04:00 即 UTC 前一天 20:00。漏跑后下一次触发补偿一次。
export const demoResetBoundary = (now: number) =>
  Math.floor((now + 4 * 3_600_000) / DAY) * DAY - 4 * 3_600_000;

export async function resetDemoIfDue(db: D1Database, now = Date.now()) {
  const boundary = demoResetBoundary(now);
  const state = await db
    .prepare("SELECT reset_boundary FROM demo_state WHERE user_id=?")
    .bind(DEMO_USER_ID)
    .first<{ reset_boundary: number }>();
  if (state && state.reset_boundary >= boundary) {
    await db
      .prepare("UPDATE user SET name=?,email=?,email_verified=1,updated_at=? WHERE id=?")
      .bind("Few 演示", DEMO_EMAIL, now, DEMO_USER_ID)
      .run();
    return false;
  }
  const token = crypto.randomUUID();
  const owner = DEMO_USER_ID;
  const guard = sql`EXISTS(SELECT 1 FROM demo_state WHERE user_id=${owner} AND reset_token=${token})`;
  const statements: SQL[] = [
    sql`INSERT INTO user(id,name,email,email_verified,created_at,updated_at) VALUES(${owner},'Few 演示',${DEMO_EMAIL},1,${now},${now}) ON CONFLICT(id) DO UPDATE SET name=excluded.name,email=excluded.email,email_verified=1,updated_at=excluded.updated_at`,
    sql`INSERT INTO wardrobe_revisions(user_id) VALUES(${owner}) ON CONFLICT(user_id) DO NOTHING`,
    sql`INSERT INTO demo_state(user_id) VALUES(${owner}) ON CONFLICT(user_id) DO NOTHING`,
    sql`UPDATE demo_state SET reset_boundary=${boundary},reset_token=${token} WHERE user_id=${owner} AND reset_boundary<${boundary}`,
    sql`UPDATE wardrobe_revisions SET revision=revision+1,last_mutation_token=${token} WHERE user_id=${owner} AND ${guard}`,
  ];
  // FK 依赖从叶子往根删除；每句限定专用 owner。账号与会话不参与重置。
  for (const table of [
    "item_images",
    "outfit_images",
    "outfit_items",
    "item_scenes",
    "item_seasons",
    "item_clearances",
    "item_deletions",
    "outfit_deletions",
    "deletion_batches",
    "outfits",
    "items",
    "scenes",
  ]) {
    statements.push(sql`DELETE FROM ${sql.identifier(table)} WHERE user_id=${owner} AND ${guard}`);
  }
  // 留存墓碑供现有 R2 GC 重试；并发上传完成时也不能重新变为 ready。
  statements.push(
    sql`UPDATE assets SET status='deleting',updated_at=${now} WHERE user_id=${owner} AND status!='deleted' AND NOT ${isDemoSeedAsset(sql`assets.user_id`, sql`assets.id`, sql`assets.object_key`)} AND ${guard}`,
  );
  function insertRows(table: string, columns: string[], rows: (string | number | null)[][]) {
    const values = columns.map((_, index) => sql`json_extract(value, ${`$[${index}]`})`);
    statements.push(
      sql`INSERT INTO ${sql.identifier(table)} (${sql.join(
        columns.map((column) => sql.identifier(column)),
        sql`,`,
      )}) SELECT ${sql.join(values, sql`,`)} FROM json_each(${JSON.stringify(rows)}) WHERE ${guard}`,
    );
  }
  // 每轮使用新 UUID，重置前发出的资源 URL/表单不会误指向新对象。
  const itemIds = new Map(demoFixture.items.map((item) => [item.key, crypto.randomUUID()]));
  const outfitIds = new Map(demoFixture.outfits.map((outfit) => [outfit.key, crypto.randomUUID()]));
  const sceneIds = new Map(
    ["上班", "周末", "运动", "居家"].map((name) => [name, crypto.randomUUID()]),
  );
  insertRows(
    "scenes",
    ["id", "user_id", "name", "normalized_name", "sort_order", "created_at"],
    [...sceneIds].map(([name, id], index) => [id, owner, name, name, index, now]),
  );
  insertRows(
    "items",
    [
      "id",
      "user_id",
      "name",
      "type_id",
      "color_name",
      "color_hex",
      "brand",
      "purchased_on",
      "price_fen",
      "notes",
      "created_at",
      "updated_at",
    ],
    demoFixture.items.map((item, index) => [
      requiredId(itemIds, item.key),
      owner,
      item.name,
      item.typeId,
      item.colorName,
      item.colorHex,
      item.brand,
      item.purchasedOn,
      item.priceFen,
      item.notes,
      now - index,
      now - index,
    ]),
  );
  // 种子对象先部署到 R2，再发布引用它的 Worker；资产和衣物关联一起提交。
  statements.push(sql`INSERT INTO assets(id,user_id,object_key,status,mime_type,byte_size,width,height,upload_expires_at,created_at,updated_at)
    SELECT json_extract(value,'$.id'),${owner},json_extract(value,'$.objectKey'),'ready','image/jpeg',
      json_extract(value,'$.byteSize'),json_extract(value,'$.width'),json_extract(value,'$.height'),0,${now},${now}
    FROM json_each(${JSON.stringify(demoImages)}) WHERE ${guard}
    ON CONFLICT(id) DO UPDATE SET status='ready',mime_type=excluded.mime_type,
      byte_size=excluded.byte_size,width=excluded.width,height=excluded.height,updated_at=excluded.updated_at
    WHERE assets.user_id=excluded.user_id AND assets.object_key=excluded.object_key`);
  insertRows(
    "item_images",
    ["user_id", "item_id", "asset_id", "position"],
    demoImages.map((image) => [owner, requiredId(itemIds, image.itemKey), image.id, 0]),
  );
  insertRows(
    "item_seasons",
    ["user_id", "item_id", "season"],
    demoFixture.items.flatMap((item) =>
      item.seasons.map((season) => [owner, requiredId(itemIds, item.key), season]),
    ),
  );
  insertRows(
    "item_scenes",
    ["user_id", "item_id", "scene_id"],
    demoFixture.items.flatMap((item) =>
      item.scenes.map((name) => [owner, requiredId(itemIds, item.key), requiredId(sceneIds, name)]),
    ),
  );
  insertRows(
    "outfits",
    ["id", "user_id", "name", "is_favorite", "created_at", "updated_at"],
    demoFixture.outfits.map((outfit, index) => [
      requiredId(outfitIds, outfit.key),
      owner,
      outfit.name,
      Number(outfit.favorite),
      now - index,
      now - index,
    ]),
  );
  insertRows(
    "outfit_items",
    ["user_id", "outfit_id", "item_id", "sort_order"],
    demoFixture.outfits.flatMap((outfit) =>
      outfit.items.map((key, index) => [
        owner,
        requiredId(outfitIds, outfit.key),
        requiredId(itemIds, key),
        index,
      ]),
    ),
  );
  insertRows(
    "item_clearances",
    ["id", "user_id", "item_id", "cleared_on", "disposition", "reason", "created_at"],
    demoFixture.items.flatMap((item) =>
      item.clearance
        ? [
            [
              crypto.randomUUID(),
              owner,
              requiredId(itemIds, item.key),
              item.clearance.date,
              item.clearance.method === "sell" ? "sold" : "discarded",
              item.clearance.reason,
              now,
            ],
          ]
        : [],
    ),
  );
  const result = await db.batch(statements.map((statement) => prepared(db, statement)));
  const changed = result[3]?.meta.changes === 1;
  if (changed) logger.info("demo_reset", { boundary });
  return changed;
}
