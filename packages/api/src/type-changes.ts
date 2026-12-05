import { categories } from "@palette/api/garment-types";
import { itemInputSchema, revisionSchema } from "@palette/api/item-input";
import { z } from "zod";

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
const uuid = z.uuid();
export const typeChangePlanSchema = z.object({
  revision: revisionSchema,
  itemId: uuid,
  typeId: typeChangeQuerySchema.shape.typeId,
  outfits: z.array(
    z.object({
      id: uuid,
      name: z.string(),
      deleted: z.boolean(),
      items: z.array(
        z.object({
          id: uuid,
          name: z.string(),
          category: z.enum(categories),
          cleared: z.boolean(),
        }),
      ),
      conflicts: z.array(
        z.object({
          category: z.enum(categories),
          limit: z.number().int().positive(),
          label: z.string(),
        }),
      ),
    }),
  ),
});
export type TypeChangePlan = z.infer<typeof typeChangePlanSchema>;
