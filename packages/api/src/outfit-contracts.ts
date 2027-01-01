import type { Category } from "@few/api/garment-types";
import type { ItemSummary } from "@few/api/item-contracts";
import { revisionSchema } from "@few/api/item-input";
import { z } from "zod";
import type { OutfitStatus } from "./outfit-status";
export const outfitInputSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .max(100)
    .default("")
    .transform((value) => value || "未命名穿搭"),
  itemIds: z
    .array(z.uuid())
    .max(40, "一套穿搭最多40件单品")
    .refine((ids) => new Set(ids).size === ids.length, "单品不能重复选择"),
  imageId: z.uuid().nullable().default(null),
});
export const saveOutfitSchema = z.strictObject({
  revision: revisionSchema,
  outfit: outfitInputSchema,
});
export const favoriteSchema = z.strictObject({ revision: revisionSchema, favorite: z.boolean() });
export const outfitQuerySchema = z.strictObject({
  filter: z.enum(["all", "favorite", "valid", "draft", "invalid"]).default("all"),
  limit: z.coerce.number().int().min(1).max(30).default(20),
  page: z.coerce.number().int().positive().max(10000).optional(),
  cursor: z.string().max(200).optional(),
});
export type OutfitInput = z.infer<typeof outfitInputSchema>;
export type OutfitItem = ItemSummary & { cleared: boolean };
export type OutfitDetail = {
  id: string;
  name: string;
  isFavorite: boolean;
  imageId: string | null;
  items: OutfitItem[];
  status: OutfitStatus;
  missingGroups?: Category[][];
  revision: number;
  createdAt: number;
  updatedAt: number;
};
export type OutfitList = {
  counts: { total: number; valid: number; invalid: number; draft: number; favorite: number };
  outfits: Omit<OutfitDetail, "revision">[];
  totalCount: number;
  revision: number;
  nextCursor: string | null;
};
