import { profileSchema } from "@palette/api/profile";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { createAuth } from "../../src/server/auth";
import { isDemoUser } from "../../src/server/demo/identity";
import { type AppEnv, readJson } from "../../src/server/http";
import { requireUser } from "../../src/server/middleware/require-user";
export const profileApi = new Hono<AppEnv>();
profileApi.post(
  "/update-user",
  requireUser,
  bodyLimit({ maxSize: 4096, onError: (c) => c.json({ message: "资料内容过大" }, 413) }),
  async (c) => {
    if (isDemoUser(c.get("userId"))) return c.json({ message: "演示账号资料不可修改" }, 403);
    const body = await readJson(c, profileSchema);
    return createAuth(c.env).auth.api.updateUser({
      body,
      headers: c.req.raw.headers,
      asResponse: true,
    });
  },
);
