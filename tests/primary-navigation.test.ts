import { describe, expect, it } from "vitest";
import { contextFor, morphState, section } from "../apps/web/src/navigation/primary-navigation";

describe("liquid navigation route model", () => {
  it("preserves the four semantic sections", () => {
    expect(section("/")).toBe("/");
    expect(section("/outfits/123")).toBe("/outfits");
    expect(section("/stats")).toBe("/stats");
    expect(section("/trash")).toBe("/account");
  });

  it("maps route context actions and morph thresholds", () => {
    expect(contextFor("/outfits")).toEqual({
      label: "纸娃娃组合穿搭",
      to: "/outfits/new?studio=1",
    });
    expect(contextFor("/stats")).toEqual({ label: "衣橱概览", to: "/" });
    expect(morphState(96)).toBe("rest");
    expect(morphState(97, false)).toBe("split");
    expect(morphState(80, true)).toBe("split");
    expect(morphState(63, true)).toBe("rest");
  });
});
