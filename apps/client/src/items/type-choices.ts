import type { TypeChangePlan } from "@palette/api/type-changes";

export type TypeChoices = Record<string, string[]>;
export type TypeReviewDraft = { plan: TypeChangePlan; choices: TypeChoices };

export function choicesForPlan(
  plan: TypeChangePlan,
  previous: TypeReviewDraft | null,
): TypeChoices {
  const sameChange =
    previous?.plan.itemId === plan.itemId && previous.plan.typeId === plan.typeId ? previous : null;
  const oldOutfits = new Map(sameChange?.plan.outfits.map((outfit) => [outfit.id, outfit]));
  return Object.fromEntries(
    plan.outfits
      .filter((outfit) => outfit.conflicts.length)
      .map((outfit) => {
        const kept = sameChange?.choices[outfit.id];
        const old = oldOutfits.get(outfit.id);
        const removed = new Set(
          kept && old ? old.items.filter(({ id }) => !kept.includes(id)).map(({ id }) => id) : [],
        );
        return [outfit.id, outfit.items.filter(({ id }) => !removed.has(id)).map(({ id }) => id)];
      }),
  );
}
