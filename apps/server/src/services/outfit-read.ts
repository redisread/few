import type {
  OutfitDetail,
  OutfitItem,
  OutfitList,
  outfitQuerySchema,
} from "@few/api/outfit-contracts";
import { completeGroups, inspectOutfit } from "@few/domain/outfit-rules";
import { type SQL, sql } from "drizzle-orm";
import type { z } from "zod";
import { prepared } from "../db/commit";
import { HttpError } from "../http";
import { assertOutfitIntegrity, outfitIntegrityQuery } from "./outfit-integrity";

type Row = {
  id: string;
  name: string;
  isFavorite: number;
  imageId: string | null;
  createdAt: number;
  updatedAt: number;
};
type Member = Omit<OutfitItem, "cleared"> & { cleared: number; outfitId: string };
const fields = sql`o.id,o.name,o.is_favorite AS isFavorite,o.created_at AS createdAt,o.updated_at AS updatedAt,(SELECT asset_id FROM outfit_images oi WHERE oi.user_id=o.user_id AND oi.outfit_id=o.id) AS imageId`;
const live = sql`NOT EXISTS(SELECT 1 FROM outfit_deletions d WHERE d.user_id=o.user_id AND d.outfit_id=o.id AND d.restored_at IS NULL)`;
export function outfitMemberQuery(where: SQL) {
  return sql`SELECT oi.outfit_id AS outfitId,i.id,i.name,i.type_id AS typeId,t.category,i.color_name AS colorName,i.color_hex AS colorHex,i.brand,i.price_fen AS priceFen,i.updated_at AS updatedAt,
 (SELECT asset_id FROM item_images im WHERE im.user_id=i.user_id AND im.item_id=i.id AND im.position=0) AS imageId,
 EXISTS(SELECT 1 FROM item_clearances c WHERE c.user_id=i.user_id AND c.item_id=i.id AND c.restored_at IS NULL) AS cleared
 FROM outfit_items oi JOIN items i ON i.user_id=oi.user_id AND i.id=oi.item_id JOIN garment_types t ON t.id=i.type_id WHERE ${where} ORDER BY oi.sort_order,i.id`;
}
function assemble(row: Row, members: Member[], revision: number): OutfitDetail {
  const items = members
    .filter((item) => item.outfitId === row.id)
    .map((item) => ({ ...item, cleared: Boolean(item.cleared) }));
  const inspection = inspectOutfit(items);
  return {
    ...row,
    isFavorite: Boolean(row.isFavorite),
    items,
    status: inspection.status,
    missingGroups: inspection.missingGroups,
    revision,
  };
}
export async function getOutfit(db: D1Database, userId: string, id: string) {
  const results = await db.batch<Record<string, unknown>>([
    prepared(
      db,
      sql`SELECT ${fields} FROM outfits o WHERE o.user_id=${userId} AND o.id=${id} AND ${live}`,
    ),
    prepared(db, outfitMemberQuery(sql`oi.user_id=${userId} AND oi.outfit_id=${id}`)),
    prepared(db, sql`SELECT revision FROM wardrobe_revisions WHERE user_id=${userId}`),
    prepared(db, outfitIntegrityQuery(userId, id)),
  ]);
  assertOutfitIntegrity(results[3]);
  const row = results[0]?.results[0] as Row | undefined;
  return row
    ? assemble(row, results[1]?.results as Member[], Number(results[2]?.results[0]?.revision ?? 0))
    : null;
}
export function statusSql() {
  const invalid = sql`EXISTS(SELECT 1 FROM outfit_items oi JOIN item_clearances c ON c.user_id=oi.user_id AND c.item_id=oi.item_id AND c.restored_at IS NULL WHERE oi.user_id=o.user_id AND oi.outfit_id=o.id)`;
  const complete = sql.join(
    completeGroups.map(
      (group) =>
        sql`(${sql.join(
          group.map(
            (category) =>
              sql`EXISTS(SELECT 1 FROM outfit_items oi JOIN items i ON i.user_id=oi.user_id AND i.id=oi.item_id JOIN garment_types t ON t.id=i.type_id WHERE oi.user_id=o.user_id AND oi.outfit_id=o.id AND t.category=${category})`,
          ),
          sql` AND `,
        )})`,
    ),
    sql` OR `,
  );
  return sql`CASE WHEN ${invalid} THEN 'invalid' WHEN (${complete}) THEN 'valid' ELSE 'draft' END`;
}
export async function listOutfits(
  db: D1Database,
  userId: string,
  query: z.infer<typeof outfitQuerySchema>,
): Promise<OutfitList> {
  const where = [sql`o.user_id=${userId}`, live];
  if (query.filter === "favorite") where.push(sql`o.is_favorite=1`);
  else if (query.filter !== "all") where.push(sql`${statusSql()}=${query.filter}`);
  if (query.cursor) {
    let cursor: unknown;
    try {
      cursor = JSON.parse(atob(query.cursor));
    } catch {
      throw new HttpError(422, "列表游标无效");
    }
    if (
      !Array.isArray(cursor) ||
      cursor.length !== 2 ||
      !Number.isSafeInteger(cursor[0]) ||
      typeof cursor[1] !== "string" ||
      cursor[1].length > 60
    )
      throw new HttpError(422, "列表游标无效");
    where.push(
      sql`(o.updated_at<${cursor[0]} OR (o.updated_at=${cursor[0]} AND o.id>${cursor[1]}))`,
    );
  }
  const offset = !query.cursor && query.page ? (query.page - 1) * query.limit : 0;
  const matching = sql`FROM outfits o WHERE ${sql.join(where, sql` AND `)} ORDER BY o.updated_at DESC,o.id LIMIT ${query.limit + 1} OFFSET ${offset}`;
  const countQuery = sql`SELECT COUNT(*) AS totalCount FROM outfits o WHERE ${sql.join(where.slice(0, query.cursor ? -1 : undefined), sql` AND `)}`;
  const results = await db.batch<Record<string, unknown>>([
    prepared(db, sql`SELECT ${fields} ${matching}`),
    prepared(
      db,
      outfitMemberQuery(sql`oi.user_id=${userId} AND oi.outfit_id IN (SELECT o.id ${matching})`),
    ),
    prepared(db, sql`SELECT revision FROM wardrobe_revisions WHERE user_id=${userId}`),
    prepared(db, outfitIntegrityQuery(userId)),
    prepared(db, countQuery),
    prepared(
      db,
      sql`SELECT ${statusSql()} AS status, COUNT(*) AS count, SUM(o.is_favorite) AS favorite FROM outfits o WHERE o.user_id=${userId} AND ${live} GROUP BY status`,
    ),
  ]);
  assertOutfitIntegrity(results[3]);
  const rows = results[0]?.results as Row[];
  const members = results[1]?.results as Member[];
  const revision = Number(results[2]?.results[0]?.revision ?? 0);
  const visible = rows.slice(0, query.limit);
  const last = visible.at(-1);
  const counts = { total: 0, valid: 0, invalid: 0, draft: 0, favorite: 0 };
  const summary = results[5];
  const totalCount = Number(results[4]?.results[0]?.totalCount ?? 0);
  if (!summary) throw new Error("穿搭计数快照不完整");
  for (const row of summary.results as {
    status: "valid" | "draft" | "invalid";
    count: number;
    favorite: number;
  }[]) {
    counts[row.status] = row.count;
    counts.total += row.count;
    counts.favorite += row.favorite;
  }
  return {
    counts,
    outfits: visible.map((row) => assemble(row, members, revision)),
    totalCount,
    revision,
    nextCursor:
      rows.length > query.limit && last ? btoa(JSON.stringify([last.updatedAt, last.id])) : null,
  };
}
