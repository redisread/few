import { z } from "zod";
import { revisionSchema } from "./item-input";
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
  outfits: NamedEntity[];
  clearance: ClearanceEvent | null;
  revision: number;
};
export type RestoreResult = {
  revision: number;
  restoredItems: NamedEntity[];
  restoredOutfits: NamedEntity[];
  blockedOutfits: { id: string; name: string; dependencies: NamedEntity[] }[];
};
