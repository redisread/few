import {
  categoryIconKinds,
  type GarmentIconKind,
  garmentIconKinds,
  garmentIconPaths,
} from "@few/api/garment-icons";
import { categories, garmentTypes } from "@few/api/garment-types";
import { describe, expect, it } from "vitest";

describe("garment type picker icons", () => {
  it("assigns one custom icon to every category", () => {
    expect(Object.keys(categoryIconKinds).sort()).toEqual([...categories].sort());
    for (const category of categories) {
      expect(categoryIconKinds[category]).toBeTruthy();
    }
  });

  it("covers every shared garment type without a missing icon", () => {
    expect(Object.keys(garmentIconKinds).sort()).toEqual(garmentTypes.map(({ id }) => id).sort());
    for (const type of garmentTypes) {
      const kind = garmentIconKinds[type.id];
      expect(kind).toBeTruthy();
      expect(garmentIconPaths[kind]).toEqual(expect.any(Array));
      expect(garmentIconPaths[kind].length).toBeGreaterThan(0);
    }
  });

  it("keeps the icon path catalog closed over the supported kinds", () => {
    const kinds = new Set<GarmentIconKind>(Object.values(garmentIconKinds));
    expect(Object.keys(garmentIconPaths).sort()).toEqual([...kinds].sort());
    for (const paths of Object.values(garmentIconPaths)) {
      expect(paths.every(({ d, tone }) => d.length > 0 && ["line", "accent"].includes(tone))).toBe(
        true,
      );
    }
  });
});
