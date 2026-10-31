import assert from "node:assert/strict";
import test from "node:test";
import { toggleSelection } from "../apps/mobile/src/features/outfits/selection.ts";

test("跨搜索和分页选择保留之前衣物，再次点击只移除目标", () => {
  const first = [{ id: "a" }, { id: "b" }];
  const next = toggleSelection(first, { id: "c" });
  assert.deepEqual(
    next.map((i) => i.id),
    ["a", "b", "c"],
  );
  assert.deepEqual(
    toggleSelection(next, { id: "b" }).map((i) => i.id),
    ["a", "c"],
  );
  assert.deepEqual(first, [{ id: "a" }, { id: "b" }]);
});

test("达到上限仍能移除已选衣物，不能追加第41件", () => {
  const full = Array.from({ length: 40 }, (_, i) => ({ id: String(i) }));
  assert.deepEqual(toggleSelection(full, { id: "new" }), full);
  assert.equal(toggleSelection(full, { id: "0" }).length, 39);
});
