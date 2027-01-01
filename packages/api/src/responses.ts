import { categories, garmentTypes } from "@few/api/garment-types";
import { itemSummarySchema } from "@few/api/item-contracts";
import { revisionSchema } from "@few/api/item-input";
import { dispositions } from "@few/api/lifecycle";
import { z } from "zod";
export const mutationSchema = z.object({ revision: revisionSchema });
export const createdSchema = mutationSchema.extend({ id: z.uuid() });
export const assetSchema = z.object({ id: z.uuid() });
export const sceneCreatedSchema = createdSchema;
const named = z.object({ id: z.uuid(), name: z.string() });
const status = z.enum(["valid", "draft", "invalid"]);
const count = z.number().int().nonnegative();
const outfitItem = itemSummarySchema.extend({ cleared: z.boolean() }).strip();
const outfit = z.object({
  id: z.uuid(),
  name: z.string(),
  isFavorite: z.boolean(),
  imageId: z.uuid().nullable(),
  items: z.array(outfitItem),
  status,
  missingGroups: z.array(z.array(z.enum(categories))).default([]),
  createdAt: z.number(),
  updatedAt: z.number(),
});
const counts = z.object({
  total: count,
  valid: count,
  invalid: count,
  draft: count,
  favorite: count,
});
export const outfitsSchema = z.object({
  outfits: z.array(outfit),
  counts,
  totalCount: count,
  revision: revisionSchema,
  nextCursor: z.string().nullable(),
});
export const outfitResponseSchema = z.object({
  outfit: outfit.extend({ revision: revisionSchema }),
});
const event = z.object({
  id: z.uuid(),
  clearedOn: z.string(),
  disposition: z.enum(dispositions),
  reason: z.string().nullable(),
  createdAt: z.number(),
  restoredAt: z.number().nullable(),
  restoreSource: z.enum(["clearance_restore", "trash_restore"]).nullable(),
});
export const impactSchema = z.object({
  item: named,
  outfits: z.array(named.extend({ status, summary: z.string() })),
  clearance: event.nullable(),
  revision: revisionSchema,
});
export const clearancePageSchema = z.object({
  entries: z.array(
    event.extend({
      category: z.enum(categories),
      typeId: z.enum(garmentTypes.map((t) => t.id)),
      itemId: z.uuid(),
      name: z.string(),
      imageId: z.uuid().nullable(),
    }),
  ),
  revision: revisionSchema,
  nextCursor: z.string().nullable(),
});
const trashEntry = named.extend({
  deletionId: z.uuid(),
  batchId: z.uuid(),
  batchKind: z.enum(["item_only", "item_with_outfits", "outfit_only"]),
  createdAt: z.number(),
  imageId: z.uuid().nullable(),
  kind: z.enum(["item", "outfit"]),
  typeName: z.string().nullable(),
  dependencies: z.array(named),
});
export const trashPageSchema = z.object({
  entries: z.array(trashEntry.omit({ kind: true, typeName: true, dependencies: true })),
  revision: revisionSchema,
  nextCursor: z.string().nullable(),
});
export const trashBatchesSchema = z.object({
  batches: z.array(z.object({ id: z.uuid(), createdAt: z.number(), entries: z.array(trashEntry) })),
  revision: revisionSchema,
  nextCursor: z.string().nullable(),
  counts: z.object({ items: count, outfits: count }),
});
export const restoreSchema = z.object({
  revision: revisionSchema,
  restoredItems: z.array(named),
  restoredOutfits: z.array(named),
  blockedOutfits: z.array(named.extend({ dependencies: z.array(named) })),
});
export const typePlanSchema = z.object({
  revision: revisionSchema,
  itemId: z.uuid(),
  typeId: z.enum(garmentTypes.map((t) => t.id)),
  outfits: z.array(
    named.extend({
      deleted: z.boolean(),
      items: z.array(named.extend({ category: z.enum(categories), cleared: z.boolean() })),
      conflicts: z.array(
        z.object({ category: z.enum(categories), limit: count, label: z.string() }),
      ),
    }),
  ),
});
const group = z.object({ id: z.string(), name: z.string(), count });
export const statsSchema = z.object({
  trash: z.object({ items: count, outfits: count }),
  totalClearances: count,
  current: z.object({
    count,
    pricedCount: count,
    totalPriceFen: z.number().nullable(),
    priceCoverage: z.number().nullable(),
    byType: z.array(group),
    bySeason: z.array(group),
    byScene: z.array(group),
  }),
  clearances: z.object({ count, byType: z.array(group), byDisposition: z.array(group) }),
  outfits: counts,
});
export const profileReplySchema = z.object({ status: z.boolean() });
