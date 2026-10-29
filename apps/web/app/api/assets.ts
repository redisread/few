import { Hono } from "hono";
import type { AppEnv } from "../../src/server/http";
import { requireUser } from "../../src/server/middleware/require-user";
import { allocateAsset, readAsset, uploadAsset } from "../../src/server/services/assets";
import { readUploadBody } from "../../src/server/services/upload-body";
export const assetsApi = new Hono<AppEnv>();
assetsApi.use("*", requireUser);
assetsApi.post("/", async (c) =>
  c.json(
    { ...(await allocateAsset(c.env.DB, c.get("userId"))), requestId: c.get("requestId") },
    201,
  ),
);
assetsApi.put("/:id/content", async (c) =>
  c.json({
    ...(await uploadAsset(c.env, c.get("userId"), c.req.param("id"), () =>
      readUploadBody(c.req.raw),
    )),
    requestId: c.get("requestId"),
  }),
);
assetsApi.get("/:id/content", (c) =>
  readAsset(c.env, c.get("userId"), c.req.param("id"), c.req.header("If-None-Match")),
);
