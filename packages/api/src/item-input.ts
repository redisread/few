import { garmentTypes, seasons } from "@palette/api/garment-types";
import { z } from "zod";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => value || null);
const calendarDate = z.iso
  .date()
  .nullable()
  .optional()
  .transform((value) => value ?? null);
const unique = <T>(values: T[]) => [...new Set(values)];
export const revisionSchema = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const MAX_ITEM_SCENES = 30;
export const itemInputSchema = z.strictObject({
  imageIds: z
    .array(z.uuid())
    .max(5, "最多添加5张图片")
    .default([])
    .refine((ids) => new Set(ids).size === ids.length, "同一张图片不能重复添加"),
  name: z.string().trim().min(1, "请填写衣物名称").max(100),
  typeId: z.enum(garmentTypes.map((type) => type.id)),
  colorName: optionalText(40),
  colorHex: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .nullish()
    .transform((value) => value ?? null),
  brand: optionalText(100),
  purchasedOn: calendarDate,
  priceFen: z
    .number()
    .int()
    .min(0)
    .max(Number.MAX_SAFE_INTEGER)
    .nullish()
    .transform((value) => value ?? null),
  notes: optionalText(2000),
  seasons: z.array(z.enum(seasons)).max(16).default([]).transform(unique),
  sceneIds: z.array(z.uuid()).max(MAX_ITEM_SCENES).default([]).transform(unique),
});
export type ItemInput = z.infer<typeof itemInputSchema>;
