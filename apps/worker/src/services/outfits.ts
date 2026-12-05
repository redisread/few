import type { Category } from "@palette/api/garment-types";
import type { OutfitInput } from "@palette/api/outfit-contracts";
import { inspectOutfit } from "@palette/domain/outfit-rules";
import { type SQL, sql } from "drizzle-orm";
import { commitWardrobeChange, prepared, RevisionConflict } from "../db/commit";
import { HttpError } from "../http";
import { getOutfit } from "./outfit-read";

async function validateMembers(
  db: D1Database,
  userId: string,
  input: OutfitInput,
  allowedCleared: ReadonlySet<string>,
  expectedRevision: number,
) {
  const [members, version] = await db.batch<Record<string, unknown>>([
    prepared(
      db,
      sql`SELECT i.id,t.category,
 EXISTS(SELECT 1 FROM item_clearances c WHERE c.user_id=i.user_id AND c.item_id=i.id AND c.restored_at IS NULL) AS cleared,
 EXISTS(SELECT 1 FROM item_deletions d WHERE d.user_id=i.user_id AND d.item_id=i.id AND d.restored_at IS NULL) AS deleted
 FROM items i JOIN garment_types t ON t.id=i.type_id WHERE i.user_id=${userId} AND ${
   input.itemIds.length
     ? sql`i.id IN (${sql.join(
         input.itemIds.map((id) => sql`${id}`),
         sql`,`,
       )})`
     : sql`0`
 }`,
    ),
    prepared(db, sql`SELECT revision FROM wardrobe_revisions WHERE user_id=${userId}`),
  ]);
  if (version?.results[0]?.revision !== expectedRevision) throw new RevisionConflict();
  if (!members) throw new Error("成员快照不完整");
  const rows = members.results as {
    id: string;
    category: Category;
    cleared: number;
    deleted: number;
  }[];
  if (
    rows.length !== input.itemIds.length ||
    rows.some((item) => item.deleted || (item.cleared && !allowedCleared.has(item.id)))
  )
    throw new HttpError(422, "所选衣物不存在、已清理或已删除，请刷新选择器。");
  const conflicts = inspectOutfit(
    rows.map((item) => ({ ...item, cleared: Boolean(item.cleared) })),
  ).conflicts;
  if (conflicts.length)
    throw new HttpError(
      422,
      conflicts.map((conflict) => `${conflict.label}最多${conflict.limit}件`).join("；"),
    );
}
function relationships(userId: string, id: string, input: OutfitInput, guard: SQL) {
  return [
    ...input.itemIds.map(
      (itemId, index) =>
        sql`INSERT INTO outfit_items(user_id,outfit_id,item_id,sort_order) SELECT ${userId},${id},${itemId},${index} WHERE ${guard}`,
    ),
    ...(input.imageId
      ? [
          sql`INSERT INTO outfit_images(user_id,outfit_id,asset_id) SELECT ${userId},${id},${input.imageId} WHERE ${guard}`,
        ]
      : []),
  ];
}
export async function saveOutfit(
  db: D1Database,
  userId: string,
  expectedRevision: number,
  input: OutfitInput,
  id?: string,
  copySourceIds: ReadonlySet<string> = new Set(),
) {
  const current = id ? await getOutfit(db, userId, id) : null;
  if (id && !current) throw new HttpError(404, "穿搭不存在");
  if (current && current.revision !== expectedRevision) throw new RevisionConflict();
  await validateMembers(
    db,
    userId,
    input,
    current ? new Set(current.items.map((item) => item.id)) : copySourceIds,
    expectedRevision,
  );
  const nextId = id ?? crypto.randomUUID();
  const now = Date.now();
  const revision = await commitWardrobeChange(db, userId, expectedRevision, (guard) => [
    ...(id
      ? [
          sql`UPDATE outfits SET name=${input.name},updated_at=${now} WHERE user_id=${userId} AND id=${id} AND ${guard}`,
          sql`DELETE FROM outfit_items WHERE user_id=${userId} AND outfit_id=${id} AND ${guard}`,
          sql`DELETE FROM outfit_images WHERE user_id=${userId} AND outfit_id=${id} AND ${guard}`,
        ]
      : [
          sql`INSERT INTO outfits(id,user_id,name,is_favorite,created_at,updated_at) SELECT ${nextId},${userId},${input.name},0,${now},${now} WHERE ${guard}`,
        ]),
    ...relationships(userId, nextId, input, guard),
  ]);
  return { id: nextId, revision };
}
export async function copyOutfit(
  db: D1Database,
  userId: string,
  id: string,
  expectedRevision: number,
) {
  const source = await getOutfit(db, userId, id);
  if (!source) throw new HttpError(404, "穿搭不存在");
  if (source.revision !== expectedRevision) throw new RevisionConflict();
  return saveOutfit(
    db,
    userId,
    expectedRevision,
    {
      name: `${source.name.slice(0, 96)}（副本）`,
      itemIds: source.items.map((item) => item.id),
      imageId: source.imageId,
    },
    undefined,
    new Set(source.items.map((item) => item.id)),
  );
}
export async function setOutfitFavorite(
  db: D1Database,
  userId: string,
  id: string,
  expectedRevision: number,
  favorite: boolean,
) {
  const source = await getOutfit(db, userId, id);
  if (!source) throw new HttpError(404, "穿搭不存在");
  if (source.revision !== expectedRevision) throw new RevisionConflict();
  const revision = await commitWardrobeChange(db, userId, expectedRevision, (guard) => [
    sql`UPDATE outfits SET is_favorite=${favorite ? 1 : 0},updated_at=${Date.now()} WHERE user_id=${userId} AND id=${id} AND ${guard}`,
  ]);
  return { id, revision };
}
