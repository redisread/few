import { sql } from "drizzle-orm";
import type { CountGroup, StatsQuery, WardrobeStats } from "../../shared/stats";
import { prepared } from "../db/commit";
import { assertOutfitIntegrity, outfitIntegrityQuery } from "./outfit-integrity";
import { statusSql } from "./outfit-read";
export async function readStats(
  db: D1Database,
  userId: string,
  query: StatsQuery,
): Promise<WardrobeStats> {
  const live = sql`i.user_id=${userId} AND NOT EXISTS(SELECT 1 FROM item_deletions d WHERE d.user_id=i.user_id AND d.item_id=i.id AND d.restored_at IS NULL)`;
  const active = sql`${live} AND NOT EXISTS(SELECT 1 FROM item_clearances c WHERE c.user_id=i.user_id AND c.item_id=i.id AND c.restored_at IS NULL)`;
  const cleared = sql`${live} AND c.restored_at IS NULL AND ${query.from ? sql`c.cleared_on>=${query.from}` : sql`1`} AND ${query.to ? sql`c.cleared_on<=${query.to}` : sql`1`}`;
  const [totals, types, seasons, scenes, clearTypes, dispositions, outfits, integrity, additional] =
    await db.batch<Record<string, unknown>>([
      prepared(
        db,
        sql`SELECT COUNT(*) AS count,COUNT(i.price_fen) AS pricedCount,SUM(i.price_fen) AS totalPriceFen FROM items i WHERE ${active}`,
      ),
      prepared(
        db,
        sql`SELECT t.id,t.name,COUNT(*) AS count FROM items i JOIN garment_types t ON t.id=i.type_id WHERE ${active} GROUP BY t.id,t.name ORDER BY count DESC,t.id`,
      ),
      prepared(
        db,
        sql`SELECT s.season AS id,s.season AS name,COUNT(*) AS count FROM items i JOIN item_seasons s ON s.user_id=i.user_id AND s.item_id=i.id WHERE ${active} GROUP BY s.season ORDER BY s.season`,
      ),
      prepared(
        db,
        sql`SELECT s.id,s.name,COUNT(*) AS count FROM items i JOIN item_scenes rel ON rel.user_id=i.user_id AND rel.item_id=i.id JOIN scenes s ON s.user_id=rel.user_id AND s.id=rel.scene_id WHERE ${active} GROUP BY s.id,s.name ORDER BY count DESC,s.id`,
      ),
      prepared(
        db,
        sql`SELECT t.id,t.name,COUNT(*) AS count FROM items i JOIN item_clearances c ON c.user_id=i.user_id AND c.item_id=i.id JOIN garment_types t ON t.id=i.type_id WHERE ${cleared} GROUP BY t.id,t.name ORDER BY count DESC,t.id`,
      ),
      prepared(
        db,
        sql`SELECT c.disposition AS id,c.disposition AS name,COUNT(*) AS count FROM items i JOIN item_clearances c ON c.user_id=i.user_id AND c.item_id=i.id WHERE ${cleared} GROUP BY c.disposition ORDER BY c.disposition`,
      ),
      prepared(
        db,
        sql`SELECT ${statusSql()} AS status,COUNT(*) AS count,SUM(o.is_favorite) AS favorite FROM outfits o WHERE o.user_id=${userId} AND NOT EXISTS(SELECT 1 FROM outfit_deletions d WHERE d.user_id=o.user_id AND d.outfit_id=o.id AND d.restored_at IS NULL) GROUP BY status`,
      ),
      prepared(db, outfitIntegrityQuery(userId)),
      prepared(
        db,
        sql`SELECT (SELECT COUNT(*) FROM item_deletions WHERE user_id=${userId} AND restored_at IS NULL) AS items, (SELECT COUNT(*) FROM outfit_deletions WHERE user_id=${userId} AND restored_at IS NULL) AS outfits, (SELECT COUNT(*) FROM items i JOIN item_clearances c ON c.user_id=i.user_id AND c.item_id=i.id WHERE ${live} AND c.restored_at IS NULL) AS totalClearances`,
      ),
    ]);
  assertOutfitIntegrity(integrity);
  if (!totals || !types || !seasons || !scenes || !clearTypes || !dispositions || !outfits)
    throw new Error("统计快照不完整");
  const total = totals.results[0] as {
    count: number;
    pricedCount: number;
    totalPriceFen: number | null;
  };
  const outfitCounts = { total: 0, valid: 0, invalid: 0, draft: 0, favorite: 0 };
  for (const row of outfits.results as {
    status: "valid" | "invalid" | "draft";
    count: number;
    favorite: number;
  }[]) {
    outfitCounts[row.status] = row.count;
    outfitCounts.total += row.count;
    outfitCounts.favorite += row.favorite;
  }
  const byType = clearTypes.results as CountGroup[];
  return {
    trash: {
      items: Number(additional?.results[0]?.items ?? 0),
      outfits: Number(additional?.results[0]?.outfits ?? 0),
    },
    totalClearances: Number(additional?.results[0]?.totalClearances ?? 0),
    current: {
      ...total,
      priceCoverage: total.count ? total.pricedCount / total.count : null,
      byType: types.results as CountGroup[],
      bySeason: seasons.results as CountGroup[],
      byScene: scenes.results as CountGroup[],
    },
    clearances: {
      count: byType.reduce((sum, row) => sum + row.count, 0),
      byType,
      byDisposition: dispositions.results as CountGroup[],
    },
    outfits: outfitCounts,
  };
}
