import { type Category, categories, categoryLabels } from "@palette/api/garment-types";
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

import type { OutfitStatus } from "@palette/api/outfit-status";

export type { OutfitStatus } from "@palette/api/outfit-status";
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
  const missing = completeGroups.map((group) => group.filter((category) => counts[category] === 0));
  const missingGroups = complete
    ? []
    : missing.filter(
        (group, index) =>
          !missing.some(
            (other, otherIndex) =>
              otherIndex !== index &&
              other.every((category) => group.includes(category)) &&
              (other.length < group.length || otherIndex < index),
          ),
      );
  return { status, conflicts, invalidIds, counts, missingGroups };
}
export function missingPartsText(groups: readonly (readonly Category[])[]) {
  return groups.length
    ? `还缺：${groups.map((group) => group.map((category) => categoryLabels[category]).join("、")).join("；或")}`
    : "";
}
