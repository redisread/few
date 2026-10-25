import { type Category, categories, categoryLabels } from "./garment-types";
export const completeGroups: readonly (readonly Category[])[] = [
  ["top", "bottom", "shoes"],
  ["onepiece", "shoes"],
];
export const outfitLimits: Partial<Record<Category, number>> = {
  top: 3,
  bottom: 1,
  onepiece: 1,
  shoes: 1,
};
export type OutfitStatus = "valid" | "draft" | "invalid";
export const outfitStatusLabels: Record<OutfitStatus, string> = {
  valid: "有效",
  draft: "草稿",
  invalid: "失效",
};
export function inspectOutfit(
  items: readonly { id: string; category: Category; cleared?: boolean }[],
) {
  const counts = Object.fromEntries(
    categories.map((category) => [
      category,
      items.filter((item) => item.category === category).length,
    ]),
  ) as Record<Category, number>;
  const conflicts = categories
    .filter((category) => counts[category] > (outfitLimits[category] ?? Infinity))
    .map((category) => ({
      category,
      limit: outfitLimits[category] ?? 0,
      label: categoryLabels[category],
    }));
  const invalidIds = items.filter((item) => item.cleared).map((item) => item.id);
  const complete = completeGroups.some((group) => group.every((category) => counts[category] > 0));
  const status: OutfitStatus = invalidIds.length ? "invalid" : complete ? "valid" : "draft";
  return { status, conflicts, invalidIds, counts };
}
