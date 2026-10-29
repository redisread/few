import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { app } from "../apps/web/src/server/index";

describe("Worker 路由", () => {
  it("健康接口使用 JSON 并提供内容类型保护", async () => {
    const response = await app.request("http://localhost/api/health", {}, env);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok", service: "palette" });
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });
  it("未知 API 不回退为前端 HTML", async () => {
    const response = await app.request("http://localhost/api/not-a-route", {}, env);
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toContain("application/json");
  });
});
