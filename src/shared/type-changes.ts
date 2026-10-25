import { z } from "zod";
import type { Category, GarmentTypeId } from "./garment-types";
import { itemInputSchema, revisionSchema } from "./item-input";
import type { inspectOutfit } from "./outfit-rules";
export const typeChangeQuerySchema = z.strictObject({ typeId: itemInputSchema.shape.typeId });
export const typeResolutionsSchema = z
  .array(
    z.strictObject({
      outfitId: z.uuid(),
      keepItemIds: z
        .array(z.uuid())
        .max(40)
        .refine((ids) => new Set(ids).size === ids.length, "保留单品不能重复"),
    }),
  )
  .max(500)
  .refine(
    (rows) => new Set(rows.map((row) => row.outfitId)).size === rows.length,
    "穿搭不能重复提交",
  );
export const updateItemSchema = z.strictObject({
  revision: revisionSchema,
  item: itemInputSchema,
  resolutions: typeResolutionsSchema.optional(),
});
export type TypeResolution = z.infer<typeof typeResolutionsSchema>[number];
export type TypeChangePlan = {
  revision: number;
  itemId: string;
  typeId: GarmentTypeId;
  outfits: {
    id: string;
    name: string;
    deleted: boolean;
    items: { id: string; name: string; category: Category; cleared: boolean }[];
    conflicts: ReturnType<typeof inspectOutfit>["conflicts"];
  }[];
};
