import { type ItemInput, itemInputSchema } from "@palette/api/item-input";
import type { TypeResolution } from "@palette/api/type-changes";
import { sql } from "drizzle-orm";
import { commitWardrobeChange, RevisionConflict } from "../db/commit";
import { HttpError } from "../http";
import { itemRelations, validateScenes } from "./item-writes";
import { createItem, getItem } from "./items";
import { previewTypeChange, typeChangeWrites } from "./type-changes";

export async function updateItem(
  db: D1Database,
  userId: string,
  id: string,
  expectedRevision: number,
  input: ItemInput,
  resolutions: TypeResolution[] = [],
) {
  const current = await getItem(db, userId, id);
  if (!current) throw new HttpError(404, "衣物不存在");
  if (current.revision !== expectedRevision) throw new RevisionConflict();
  const typePlan =
    current.typeId !== input.typeId ? await previewTypeChange(db, userId, id, input.typeId) : null;
  if (typePlan && typePlan.revision !== expectedRevision) throw new RevisionConflict();
  if (!typePlan && resolutions.length) throw new HttpError(422, "未修改类型，不能调整穿搭关系");
  await validateScenes(db, userId, input.sceneIds);
  const revision = await commitWardrobeChange(db, userId, expectedRevision, (guard) => [
    sql`UPDATE items SET name=${input.name},type_id=${input.typeId},color_name=${input.colorName},color_hex=${input.colorHex},brand=${input.brand},purchased_on=${input.purchasedOn},price_fen=${input.priceFen},notes=${input.notes},updated_at=${Date.now()} WHERE user_id=${userId} AND id=${id} AND ${guard}`,
    sql`DELETE FROM item_images WHERE user_id=${userId} AND item_id=${id} AND ${guard}`,
    sql`DELETE FROM item_seasons WHERE user_id=${userId} AND item_id=${id} AND ${guard}`,
    sql`DELETE FROM item_scenes WHERE user_id=${userId} AND item_id=${id} AND ${guard}`,
    ...itemRelations(userId, id, input, guard),
    ...(typePlan ? typeChangeWrites(userId, typePlan, resolutions, guard) : []),
  ]);
  return { id, revision };
}
export async function copyItem(
  db: D1Database,
  userId: string,
  id: string,
  expectedRevision: number,
) {
  const source = await getItem(db, userId, id);
  if (!source) throw new HttpError(404, "衣物不存在");
  if (source.revision !== expectedRevision) throw new RevisionConflict();
  const input = itemInputSchema
    .strip()
    .parse({ ...source, name: `${source.name.slice(0, 96)}（副本）` });
  return createItem(db, userId, expectedRevision, input);
}
