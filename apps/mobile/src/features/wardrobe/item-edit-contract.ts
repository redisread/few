import { itemResponseSchema } from "@palette/api/item-contracts";

export const itemEditResponseSchema = itemResponseSchema.transform(({ item }) => {
  const { id: _, revision, createdAt: __, updatedAt: ___, ...input } = item;
  return { revision, input };
});
