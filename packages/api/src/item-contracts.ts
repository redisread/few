import { type Category, categories, type GarmentTypeId, seasons } from "@palette/api/garment-types";
import { type ItemInput, itemInputSchema, revisionSchema } from "@palette/api/item-input";
import { z } from "zod";

export const createItemSchema = z.strictObject({ revision: revisionSchema, item: itemInputSchema });
export const revisionInputSchema = z.strictObject({ revision: revisionSchema });
export const sceneInputSchema = z.strictObject({
  revision: revisionSchema,
  name: z.string().trim().min(1).max(40),
});
export const itemQuerySchema = z.strictObject({
  q: z.string().trim().max(100).optional(),
  category: z.enum(categories).optional(),
  type: z.string().max(60).optional(),
  season: z.enum(seasons).optional(),
  scene: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(60).default(30),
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
