import { logger } from "@palette/observability/server";
import { createR2Storage } from "@palette/storage/server";
import { sql } from "drizzle-orm";
import { prepared } from "../db/commit";
import { isDemoSeedAsset } from "../demo/images";

const BATCH_SIZE = 10;
const RETAIN_UNATTACHED_MS = 24 * 60 * 60 * 1000;
type Candidate = { id: string; object_key: string };

export async function collectAssets(env: Pick<Env, "DB" | "BUCKET">) {
  const now = Date.now();
  // 标记和引用检查在同一语句内完成；关联触发器使两种提交顺序都安全。
  const claimed = await prepared(
    env.DB,
    sql`UPDATE assets SET status='deleting',updated_at=${now}
   WHERE id IN (SELECT a.id FROM assets a
     WHERE (a.status='deleting' OR (a.status IN ('pending','uploading') AND a.upload_expires_at<${now}) OR (a.status='ready' AND a.updated_at<${now - RETAIN_UNATTACHED_MS}))
       AND NOT ${isDemoSeedAsset(sql`a.user_id`, sql`a.id`, sql`a.object_key`)}
       AND NOT EXISTS(SELECT 1 FROM item_images i WHERE i.user_id=a.user_id AND i.asset_id=a.id)
       AND NOT EXISTS(SELECT 1 FROM outfit_images o WHERE o.user_id=a.user_id AND o.asset_id=a.id)
     ORDER BY a.updated_at,a.id LIMIT ${BATCH_SIZE})
   RETURNING id,object_key`,
  ).all<Candidate>();
  let removed = 0;
  let failed = 0;
  for (const row of claimed.results) {
    try {
      await createR2Storage(env.BUCKET).delete(row.object_key);
      await prepared(
        env.DB,
        sql`UPDATE assets SET status='deleted',updated_at=${now} WHERE id=${row.id} AND status='deleting'`,
      ).run();
      removed++;
    } catch {
      failed++;
      logger.error("asset_gc_retry", { assetId: row.id });
    }
  }
  // updated_at 在墓碑状态表示最后一次巡检。每轮推进最旧行，避免只检查同一批 key。
  const tombstones = await prepared(
    env.DB,
    sql`SELECT id,object_key FROM assets WHERE status='deleted' AND NOT ${isDemoSeedAsset(sql`assets.user_id`, sql`assets.id`, sql`assets.object_key`)} ORDER BY updated_at,id LIMIT ${BATCH_SIZE}`,
  ).all<Candidate>();
  for (const row of tombstones.results) {
    try {
      await createR2Storage(env.BUCKET).delete(row.object_key);
    } catch {
      failed++;
      logger.error("asset_tombstone_retry", { assetId: row.id });
    }
    // 删除失败也推进巡检位置，单个持续失败的 key 不能饿死其余墓碑。
    try {
      await prepared(
        env.DB,
        sql`UPDATE assets SET updated_at=${now} WHERE id=${row.id} AND status='deleted'`,
      ).run();
    } catch {
      failed++;
      logger.error("asset_tombstone_cursor_retry", { assetId: row.id });
    }
  }
  const result = { removed, tombstones: tombstones.results.length, failed };
  logger.info("asset_gc", { ...result });
  return result;
}
