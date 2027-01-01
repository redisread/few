import { seasons } from "@few/api/garment-types";
import type { ItemList, ItemQuery, ItemSummary } from "@few/api/item-contracts";
import { type SQL, sql } from "drizzle-orm";
import { z } from "zod";
import { prepared } from "../db/commit";
import { HttpError } from "../http";

function cursorCondition(cursor: string): SQL {
  let decoded: unknown;
  try {
    decoded = JSON.parse(atob(cursor));
  } catch {
    throw new HttpError(422, "列表游标无效");
  }
  if (
    !Array.isArray(decoded) ||
    decoded.length !== 2 ||
    !Number.isSafeInteger(decoded[0]) ||
    typeof decoded[1] !== "string" ||
    decoded[1].length > 60
  )
    throw new HttpError(422, "列表游标无效");
  const [time, id] = decoded;
  return sql`(i.updated_at < ${time} OR (i.updated_at = ${time} AND i.id > ${id}))`;
}
export async function listItems(
  db: D1Database,
  userId: string,
  query: ItemQuery,
): Promise<ItemList> {
  const predicates: SQL[] = [
    sql`i.user_id=${userId}`,
    sql`NOT EXISTS(SELECT 1 FROM item_clearances c WHERE c.user_id=i.user_id AND c.item_id=i.id AND c.restored_at IS NULL)`,
    sql`NOT EXISTS(SELECT 1 FROM item_deletions d WHERE d.user_id=i.user_id AND d.item_id=i.id AND d.restored_at IS NULL)`,
  ];
  const active = sql.join([...predicates], sql` AND `);
  if (query.q) {
    const term = `%${query.q.replace(/[!%_]/g, "!$&")}%`;
    predicates.push(
      sql`(i.name LIKE ${term} ESCAPE '!' OR i.brand LIKE ${term} ESCAPE '!' OR i.color_name LIKE ${term} ESCAPE '!')`,
    );
  }
  if (query.category) predicates.push(sql`t.category=${query.category}`);
  if (query.type) predicates.push(sql`i.type_id=${query.type}`);
  if (query.season)
    predicates.push(
      sql`EXISTS(SELECT 1 FROM item_seasons s WHERE s.user_id=i.user_id AND s.item_id=i.id AND s.season IN (${sql.join(
        query.season.split(",").map((season) => sql`${season}`),
        sql`, `,
      )}))`,
    );
  if (query.scene)
    predicates.push(
      sql`EXISTS(SELECT 1 FROM item_scenes s WHERE s.user_id=i.user_id AND s.item_id=i.id AND s.scene_id=${query.scene})`,
    );
  const isFiltered = Boolean(
    query.q || query.category || query.type || query.season || query.scene,
  );
  const filtered = sql.join([...predicates], sql` AND `);
  if (query.cursor) predicates.push(cursorCondition(query.cursor));
  else if (query.page && query.page > 1) predicates.push(sql`1=1`);
  const offset = !query.cursor && query.page ? (query.page - 1) * query.limit : 0;
  const totalsQuery = isFiltered
    ? sql`SELECT (SELECT COUNT(*) FROM items i JOIN garment_types t ON t.id=i.type_id WHERE ${active}) AS currentCount, (SELECT COUNT(*) FROM items i JOIN garment_types t ON t.id=i.type_id WHERE ${filtered}) AS totalCount`
    : sql`SELECT COUNT(*) AS currentCount FROM items i WHERE ${active}`;
  const [rows, version, totals] = await db.batch<Record<string, unknown>>([
    prepared(
      db,
      sql`SELECT (SELECT json_group_array(season) FROM item_seasons s WHERE s.user_id=i.user_id AND s.item_id=i.id) AS seasons, (SELECT json_group_array(scene_id) FROM item_scenes s WHERE s.user_id=i.user_id AND s.item_id=i.id) AS sceneIds, (SELECT asset_id FROM item_images im WHERE im.user_id=i.user_id AND im.item_id=i.id AND im.position=0) AS imageId,i.id,i.name,i.type_id AS typeId,t.category,i.color_name AS colorName,i.color_hex AS colorHex,i.brand,i.price_fen AS priceFen,i.updated_at AS updatedAt
      FROM items i JOIN garment_types t ON t.id=i.type_id WHERE ${sql.join(predicates, sql` AND `)} ORDER BY i.updated_at DESC,i.id ASC LIMIT ${query.limit + 1} OFFSET ${offset}`,
    ),
    prepared(db, sql`SELECT revision FROM wardrobe_revisions WHERE user_id=${userId}`),
    prepared(db, totalsQuery),
  ]);
  if (!rows || !version || !totals) throw new Error("衣物列表快照不完整");
  const found = (rows.results as (ItemSummary & { seasons: string; sceneIds: string })[]).map(
    (row) => ({
      ...row,
      seasons: z.array(z.enum(seasons)).parse(JSON.parse(row.seasons)),
      sceneIds: z.array(z.uuid()).parse(JSON.parse(row.sceneIds)),
    }),
  );
  const visible = found.slice(0, query.limit);
  const last = visible.at(-1);
  const currentCount = Number(totals?.results[0]?.currentCount ?? 0);
  const totalCount = isFiltered ? Number(totals?.results[0]?.totalCount ?? 0) : currentCount;
  return {
    items: visible,
    totalCount,
    currentCount,
    revision: Number(version?.results[0]?.revision ?? 0),
    nextCursor:
      found.length > query.limit && last ? btoa(JSON.stringify([last.updatedAt, last.id])) : null,
  };
}
