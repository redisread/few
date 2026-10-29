import { logger } from "@palette/observability/server";
import { sql } from "drizzle-orm";
import { HttpError } from "../http";
export function outfitIntegrityQuery(userId: string, id?: string) {
  return sql`SELECT o.id FROM outfits o JOIN outfit_items oi ON oi.user_id=o.user_id AND oi.outfit_id=o.id JOIN item_deletions d ON d.user_id=oi.user_id AND d.item_id=oi.item_id AND d.restored_at IS NULL WHERE o.user_id=${userId} AND ${id ? sql`o.id=${id}` : sql`1`} AND NOT EXISTS(SELECT 1 FROM outfit_deletions od WHERE od.user_id=o.user_id AND od.outfit_id=o.id AND od.restored_at IS NULL) LIMIT 1`;
}
export function assertOutfitIntegrity(result: D1Result<Record<string, unknown>> | undefined) {
  if (!result) throw new Error("完整性检查结果缺失");
  if (result.results.length) {
    const id = result.results[0]?.id;
    logger.error("wardrobe_integrity_failed", {
      outfitId: typeof id === "string" ? id : undefined,
    });
    throw new HttpError(500, "穿搭数据完整性异常，请稍后重试或联系支持。");
  }
}
