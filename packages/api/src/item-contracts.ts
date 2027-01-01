import { type Category, categories, type GarmentTypeId, seasons } from "@few/api/garment-types";
import { type ItemInput, itemInputSchema, revisionSchema } from "@few/api/item-input";
import { z } from "zod";

export const createItemSchema = z.strictObject({ revision: revisionSchema, item: itemInputSchema });
export const revisionInputSchema = z.strictObject({ revision: revisionSchema });
export const MAX_SCENE_NAME_LENGTH = 40;
export const sceneInputSchema = z.strictObject({
  revision: revisionSchema,
  name: z.string().trim().min(1).max(MAX_SCENE_NAME_LENGTH),
});
export const itemQuerySchema = z.strictObject({
  q: z.string().trim().max(100).optional(),
  category: z.enum(categories).optional(),
  type: z.string().max(60).optional(),
  season: z
    .string()
    .max(27)
    .refine(
      (value) =>
        value.split(",").length <= 4 &&
        value.split(",").every((entry) => seasons.some((season) => season === entry)),
      "季节筛选无效",
    )
    .optional(),
  scene: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(60).default(30),
  page: z.coerce.number().int().positive().max(10000).optional(),
  cursor: z.string().max(200).optional(),
});
export type ItemQuery = z.infer<typeof itemQuerySchema>;
export type Scene = { id: string; name: string; sortOrder: number };
export type Bootstrap = { revision: number; scenes: Scene[] };
export type ItemSummary = {
  imageId: string | null;
  id: string;
  name: string;
  typeId: GarmentTypeId;
  category: Category;
  colorName: string | null;
  colorHex: string | null;
  brand: string | null;
  priceFen: number | null;
  updatedAt: number;
};
export type ItemDetail = ItemInput & {
  revision: number;
  id: string;
  createdAt: number;
  updatedAt: number;
};
export type ItemList = {
  items: (ItemSummary & Pick<ItemInput, "seasons" | "sceneIds">)[];
  totalCount: number;
  currentCount: number;
  revision: number;
  nextCursor: string | null;
};

export const MAX_SCENES = 100;

// Read boundaries strip transport metadata while validating the shared domain shape.
export const itemSummarySchema = itemInputSchema
  .pick({
    name: true,
    typeId: true,
    colorName: true,
    colorHex: true,
    brand: true,
    priceFen: true,
    seasons: true,
    sceneIds: true,
  })
  .extend({
    id: z.uuid(),
    imageId: z.uuid().nullable(),
    category: z.enum(categories),
    updatedAt: z.number().int(),
  });
export const itemListSchema = z.object({
  items: z.array(itemSummarySchema),
  totalCount: z.number().int().nonnegative(),
  currentCount: z.number().int().nonnegative(),
  revision: revisionSchema,
  nextCursor: z.string().nullable(),
});
export const itemDetailSchema = itemInputSchema
  .extend({
    id: z.uuid(),
    revision: revisionSchema,
    createdAt: z.number().int(),
    updatedAt: z.number().int(),
  })
  .strip();
export const itemResponseSchema = z.object({ item: itemDetailSchema });
export const outfitCandidateResponseSchema = z.object({
  item: itemDetailSchema.extend({ cleared: z.boolean() }),
});
export const bootstrapSchema = z.object({
  revision: revisionSchema,
  scenes: z.array(z.object({ id: z.uuid(), name: z.string(), sortOrder: z.number().int() })),
});
