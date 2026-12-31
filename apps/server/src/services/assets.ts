import { logger } from "@few/observability/server";
import { createR2Storage } from "@few/storage/server";
import { sql } from "drizzle-orm";
import { prepared } from "../db/commit";
import { HttpError } from "../http";
import { validateImage } from "./image-validation";

export async function allocateAsset(db: D1Database, userId: string) {
  const id = crypto.randomUUID();
  const now = Date.now();
  const expiresAt = now + 15 * 60 * 1000;
  const result = await prepared(
    db,
    sql`INSERT INTO assets(id,user_id,object_key,status,upload_expires_at,created_at,updated_at)
    SELECT ${id},${userId},${`users/${userId}/assets/${id}`},'pending',${expiresAt},${now},${now}
    WHERE (SELECT COUNT(*) FROM assets WHERE user_id=${userId} AND created_at>${now - 60 * 60 * 1000}) < 100`,
  ).run();
  if (result.meta.changes !== 1) throw new HttpError(429, "图片上传有些频繁，请稍后再试。");
  return { id, expiresAt };
}

async function cleanupFailedUpload(env: Pick<Env, "DB" | "BUCKET">, userId: string, id: string) {
  await prepared(
    env.DB,
    sql`UPDATE assets SET status='deleting',updated_at=${Date.now()} WHERE user_id=${userId} AND id=${id} AND status='uploading'`,
  ).run();
  const row = await prepared(
    env.DB,
    sql`SELECT object_key FROM assets WHERE user_id=${userId} AND id=${id} AND status IN ('deleting','deleted')`,
  ).first<{ object_key: string }>();
  if (!row) return; // 不确定结果时不删除 ready；可能已有合法关联，留给补偿任务判断。
  await createR2Storage(env.BUCKET).delete(row.object_key);
  await prepared(
    env.DB,
    sql`UPDATE assets SET status='deleted',updated_at=${Date.now()} WHERE user_id=${userId} AND id=${id} AND status IN ('deleting','deleted')`,
  ).run();
}

export async function uploadAsset(
  env: Pick<Env, "DB" | "BUCKET">,
  userId: string,
  id: string,
  readBytes: () => Promise<Uint8Array>,
) {
  const claimed = await prepared(
    env.DB,
    sql`UPDATE assets SET status='uploading',upload_started_at=${Date.now()},updated_at=${Date.now()}
    WHERE user_id=${userId} AND id=${id} AND status='pending' AND upload_expires_at>${Date.now()} RETURNING object_key`,
  ).first<{ object_key: string }>();
  if (!claimed) throw new HttpError(409, "上传槽位已使用或过期，请重新选择图片上传。");
  try {
    const bytes = await readBytes();
    const metadata = validateImage(bytes);
    await createR2Storage(env.BUCKET).put(claimed.object_key, bytes, metadata.mimeType);
    const result = await prepared(
      env.DB,
      sql`UPDATE assets SET status='ready',mime_type=${metadata.mimeType},byte_size=${metadata.byteSize},width=${metadata.width},height=${metadata.height},updated_at=${Date.now()}
      WHERE user_id=${userId} AND id=${id} AND status='uploading' AND upload_expires_at>${Date.now()}`,
    ).run();
    if (result.meta.changes !== 1) throw new HttpError(409, "本次上传已过期，请重试。");
    return { id, ...metadata };
  } catch (error) {
    try {
      await cleanupFailedUpload(env, userId, id);
    } catch {
      logger.error("asset_cleanup_pending", { assetId: id });
    }
    throw error;
  }
}

export async function readAsset(
  env: Pick<Env, "DB" | "BUCKET">,
  userId: string,
  id: string,
  ifNoneMatch?: string,
) {
  const asset = await prepared(
    env.DB,
    sql`SELECT object_key,mime_type FROM assets WHERE user_id=${userId} AND id=${id} AND status='ready'`,
  ).first<{ object_key: string; mime_type: string }>();
  if (!asset) throw new HttpError(404, "图片不存在");
  // 私有条件请求仍验证 owner、ready 状态以及对象是否存在。
  const metadata = ifNoneMatch ? await createR2Storage(env.BUCKET).head(asset.object_key) : null;
  if (ifNoneMatch && !metadata) throw new HttpError(404, "图片暂时无法读取");
  const cacheHeaders = {
    "Cache-Control": "private, max-age=3600, stale-while-revalidate=60",
    Vary: "Cookie",
    "X-Content-Type-Options": "nosniff",
  };
  if (
    metadata &&
    ifNoneMatch
      ?.split(",")
      .some((tag) => tag.trim().replace(/^W\//, "") === metadata.httpEtag || tag.trim() === "*")
  ) {
    return new Response(null, {
      status: 304,
      headers: { ...cacheHeaders, ETag: metadata.httpEtag },
    });
  }
  const object = await createR2Storage(env.BUCKET).get(asset.object_key);
  if (!object) throw new HttpError(404, "图片暂时无法读取");
  return new Response(object.body, {
    headers: {
      "Content-Type": asset.mime_type,
      "Content-Length": String(object.size),
      ...cacheHeaders,
      ETag: object.httpEtag,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
