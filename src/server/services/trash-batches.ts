import { sql } from "drizzle-orm";
import { z } from "zod";
import type { TrashBatchEntry, TrashBatches } from "../../shared/lifecycle";
import { prepared } from "../db/commit";
import { cursorPredicate } from "./lifecycle-read";

export async function listTrashBatches(
  db: D1Database,
  userId: string,
  query: { limit: number; cursor?: string },
): Promise<TrashBatches> {
  const batches = sql`SELECT b.id,b.created_at AS createdAt FROM deletion_batches b WHERE b.user_id=${userId} AND (EXISTS(SELECT 1 FROM item_deletions d WHERE d.user_id=b.user_id AND d.batch_id=b.id AND d.restored_at IS NULL) OR EXISTS(SELECT 1 FROM outfit_deletions d WHERE d.user_id=b.user_id AND d.batch_id=b.id AND d.restored_at IS NULL)) AND ${cursorPredicate(query.cursor, sql`b.created_at`, sql`b.id`)} ORDER BY b.created_at DESC,b.id LIMIT ${query.limit + 1}`;
  const [batchRows, itemRows, outfitRows, version, totals] = await db.batch<
    Record<string, unknown>
  >([
    prepared(db, batches),
    prepared(
      db,
      sql`SELECT i.id,i.name,d.id AS deletionId,b.id AS batchId,b.kind AS batchKind,b.created_at AS createdAt,'item' AS kind,t.name AS typeName,(SELECT asset_id FROM item_images im WHERE im.user_id=i.user_id AND im.item_id=i.id AND im.position=0) AS imageId FROM item_deletions d JOIN items i ON i.user_id=d.user_id AND i.id=d.item_id JOIN garment_types t ON t.id=i.type_id JOIN deletion_batches b ON b.user_id=d.user_id AND b.id=d.batch_id WHERE d.user_id=${userId} AND d.restored_at IS NULL AND b.id IN (SELECT id FROM (${batches})) ORDER BY i.name,i.id`,
    ),
    prepared(
      db,
      sql`SELECT o.id,o.name,d.id AS deletionId,b.id AS batchId,b.kind AS batchKind,b.created_at AS createdAt,'outfit' AS kind,NULL AS typeName,(SELECT asset_id FROM outfit_images im WHERE im.user_id=o.user_id AND im.outfit_id=o.id) AS imageId,(SELECT json_group_array(json_object('id',i.id,'name',i.name)) FROM outfit_items oi JOIN items i ON i.user_id=oi.user_id AND i.id=oi.item_id WHERE oi.user_id=o.user_id AND oi.outfit_id=o.id AND EXISTS(SELECT 1 FROM item_deletions gone WHERE gone.user_id=i.user_id AND gone.item_id=i.id AND gone.restored_at IS NULL)) AS dependencies FROM outfit_deletions d JOIN outfits o ON o.user_id=d.user_id AND o.id=d.outfit_id JOIN deletion_batches b ON b.user_id=d.user_id AND b.id=d.batch_id WHERE d.user_id=${userId} AND d.restored_at IS NULL AND b.id IN (SELECT id FROM (${batches})) ORDER BY o.name,o.id`,
    ),
    prepared(db, sql`SELECT revision FROM wardrobe_revisions WHERE user_id=${userId}`),
    prepared(
      db,
      sql`SELECT (SELECT COUNT(*) FROM item_deletions WHERE user_id=${userId} AND restored_at IS NULL) AS items,(SELECT COUNT(*) FROM outfit_deletions WHERE user_id=${userId} AND restored_at IS NULL) AS outfits`,
    ),
  ]);
  if (!batchRows || !itemRows || !outfitRows || !version || !totals)
    throw new Error("回收站快照不完整");
  const found = batchRows.results as { id: string; createdAt: number }[];
  const visible = found.slice(0, query.limit);
  const items = (itemRows.results as Omit<TrashBatchEntry, "dependencies">[]).map((entry) => ({
    ...entry,
    dependencies: [],
  }));
  const outfits = (
    outfitRows.results as (Omit<TrashBatchEntry, "dependencies"> & { dependencies: string })[]
  ).map((entry) => ({
    ...entry,
    dependencies: z
      .array(z.object({ id: z.string(), name: z.string() }))
      .parse(JSON.parse(entry.dependencies)),
  }));
  const last = visible.at(-1);
  return {
    batches: visible.map((batch) => ({
      ...batch,
      entries: [...items, ...outfits].filter((entry) => entry.batchId === batch.id),
    })),
    revision: Number(version?.results[0]?.revision ?? 0),
    nextCursor:
      found.length > query.limit && last ? btoa(JSON.stringify([last.createdAt, last.id])) : null,
    counts: {
      items: Number(totals?.results[0]?.items ?? 0),
      outfits: Number(totals?.results[0]?.outfits ?? 0),
    },
  };
}
