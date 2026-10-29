import assert from "node:assert/strict";
import test from "node:test";
import { validateVersions } from "./toolchain.mjs";

const expected = { node: "24.19.0", corepack: "0.35.0", pnpm: "12.15.0" };
test("匹配版本可通过", () => {
  assert.doesNotThrow(() => validateVersions(expected, expected));
});
for (const name of ["node", "corepack", "pnpm"]) {
  test(`${name} 缺失或漂移阻止继续安装`, () => {
    for (const value of ["", "99.0.0"]) {
      assert.throws(
        () => validateVersions({ ...expected, [name]: value }, expected),
        new RegExp(name),
      );
    }
  });
}
