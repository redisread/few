import type { Category, GarmentTypeId } from "@palette/api/garment-types";
import { revisionSchema } from "@palette/api/item-input";
import { z } from "zod";
import type { OutfitStatus } from "./outfit-status";
export const dispositions = ["sold", "donated", "discarded", "other"] as const;
export const dispositionLabels = {
  sold: "出售",
  donated: "捐赠",
  discarded: "丢弃",
  other: "其他",
};
export const clearanceSchema = z.strictObject({
  revision: revisionSchema,
  clearedOn: z.iso.date(),
  disposition: z.enum(dispositions),
  reason: z
    .string()
    .trim()
    .max(1000)
    .nullish()
    .transform((value) => value || null),
});
export const deleteItemSchema = z.strictObject({ revision: revisionSchema, cascade: z.boolean() });
export type ClearanceInput = z.infer<typeof clearanceSchema>;
export type NamedEntity = { id: string; name: string };
export type ClearanceEvent = {
  id: string;
  clearedOn: string;
  disposition: (typeof dispositions)[number];
  reason: string | null;
  createdAt: number;
  restoredAt: number | null;
  restoreSource: "clearance_restore" | "trash_restore" | null;
};
export type ItemImpact = {
  item: NamedEntity;
  outfits: (NamedEntity & { status: OutfitStatus; summary: string })[];
  clearance: ClearanceEvent | null;
  revision: number;
};
export type RestoreResult = {
  revision: number;
  restoredItems: NamedEntity[];
  restoredOutfits: NamedEntity[];
  blockedOutfits: { id: string; name: string; dependencies: NamedEntity[] }[];
};

const pageFields = {
  limit: z.coerce.number().int().min(1).max(60).default(30),
  cursor: z.string().max(200).optional(),
};
export const clearanceQuerySchema = z.strictObject({
  ...pageFields,
  scope: z.enum(["current", "all"]).default("current"),
  itemId: z.uuid().optional(),
});
export const trashQuerySchema = z.strictObject({
  ...pageFields,
  kind: z.enum(["item", "outfit"]).default("item"),
});
export type ClearanceQuery = z.infer<typeof clearanceQuerySchema>;
export type TrashQuery = z.infer<typeof trashQuerySchema>;
export type ClearanceEntry = ClearanceEvent & {
  category: Category;
  typeId: GarmentTypeId;
  itemId: string;
  name: string;
  imageId: string | null;
};
export type TrashEntry = NamedEntity & {
  deletionId: string;
  batchId: string;
  batchKind: "item_only" | "item_with_outfits" | "outfit_only";
  createdAt: number;
  imageId: string | null;
};
export type HistoryPage<T> = { entries: T[]; revision: number; nextCursor: string | null };

export type TrashBatchEntry = TrashEntry & {
  kind: "item" | "outfit";
  typeName: string | null;
  dependencies: NamedEntity[];
};
export type TrashBatch = { id: string; createdAt: number; entries: TrashBatchEntry[] };
export type TrashBatches = {
  batches: TrashBatch[];
  revision: number;
  nextCursor: string | null;
  counts: { items: number; outfits: number };
};
export const trashBatchQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(20).default(10),
  cursor: z.string().max(200).optional(),
});
