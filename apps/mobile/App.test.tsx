import { expect, open, test } from "nsh/test";

test("原生运行环境缺少安全桥接时不给出登录表单", async () => {
  const app = await open("./App.tsx", { platform: "ios" });
  expect(app.texts()).toContain("当前版本无法连接，请检查网络或从官方入口打开");
  expect(app.texts()).not.toContain("登录衣橱");
});
