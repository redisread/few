import { MAX_SCENES } from "@few/api/item-contracts";
import { scenes } from "@few/db/schema/items";
import { wardrobeRevisions } from "@few/db/schema/revision";
import { asc, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { prepared } from "../db/commit";
import { HttpError } from "../http";

export async function bootstrap(db: D1Database, userId: string) {
  const initial = await readWardrobeSnapshot(db, userId);
  if (initial.initialized) return { revision: initial.revision, scenes: initial.scenes };
  const now = Date.now();
  const presets = ["上班", "周末", "运动", "居家"];
  // 只有初次初始化会创建预设。唯一约束令网络重试和并发初始化幂等。
  await db.batch([
    prepared(
      db,
      sql`INSERT INTO wardrobe_revisions(user_id) VALUES(${userId}) ON CONFLICT(user_id) DO NOTHING`,
    ),
    ...presets.map((name, index) =>
      prepared(
        db,
        sql`INSERT INTO scenes(id,user_id,name,normalized_name,sort_order,created_at)
      VALUES(${crypto.randomUUID()},${userId},${name},${name},${index},${now}) ON CONFLICT(user_id,normalized_name) DO NOTHING`,
      ),
    ),
  ]);
  return readWardrobe(db, userId);
}

async function readWardrobeSnapshot(db: D1Database, userId: string) {
  const orm = drizzle(db);
  const [versions, labels] = await orm.batch([
    orm
      .select({ revision: wardrobeRevisions.revision })
      .from(wardrobeRevisions)
      .where(eq(wardrobeRevisions.userId, userId)),
    orm
      .select({ id: scenes.id, name: scenes.name, sortOrder: scenes.sortOrder })
      .from(scenes)
      .where(eq(scenes.userId, userId))
      .orderBy(asc(scenes.sortOrder), asc(scenes.name))
      .limit(MAX_SCENES + 1),
  ]);
  if (labels.length > MAX_SCENES) throw new HttpError(500, "场景数据超过容量，请联系支持。");
  return {
    initialized: versions.length > 0,
    revision: versions[0]?.revision ?? 0,
    scenes: labels,
  };
}

export async function readWardrobe(db: D1Database, userId: string) {
  const { revision, scenes: labels } = await readWardrobeSnapshot(db, userId);
  return { revision, scenes: labels };
}
