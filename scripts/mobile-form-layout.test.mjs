import assert from "node:assert/strict";
import test from "node:test";
import {
  createFieldNavigator,
  isOptionalField,
} from "../apps/mobile/src/features/wardrobe/form-navigation.ts";

test("隐藏字段先展开，布局完成后才滚动；重复布局不重复跳转", () => {
  const positions = new Map();
  const scrolls = [];
  const navigator = createFieldNavigator(
    (key, done) => {
      if (positions.has(key)) done(positions.get(key));
    },
    (y) => scrolls.push(y),
  );
  assert.equal(isOptionalField("purchasedOn"), true);
  assert.equal(isOptionalField("priceFen"), true);
  assert.equal(isOptionalField("name"), false);
  navigator.request("purchasedOn");
  assert.deepEqual(scrolls, []);
  positions.set("purchasedOn", 812);
  navigator.layout();
  navigator.layout();
  assert.deepEqual(scrolls, [800]);
});

test("迟到的测量不覆盖新的错误定位，类型冲突可定位", () => {
  const callbacks = [];
  const scrolls = [];
  const navigator = createFieldNavigator(
    (key, done) => callbacks.push({ key, done }),
    (y) => scrolls.push(y),
  );
  navigator.request("notes");
  navigator.request("typeConflict");
  callbacks[0].done(900);
  assert.deepEqual(scrolls, []);
  callbacks[1].done(10);
  assert.deepEqual(scrolls, [0]);
});
