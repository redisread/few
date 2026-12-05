import { expect, open, test } from "nsh/test";

test("原生运行环境缺少安全桥接时不给出登录表单", async () => {
  const app = await open("./App.tsx", { platform: "ios" });
  expect(app.texts()).toContain("当前原生运行环境缺少安全连接，请从已配置的宿主启动。");
  expect(app.texts()).not.toContain("登录衣橱");
});
