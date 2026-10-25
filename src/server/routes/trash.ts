import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { revisionInputSchema } from "../../shared/item-contracts";
import { trashBatchQuerySchema, trashQuerySchema } from "../../shared/lifecycle";
import { type AppEnv, HttpError, readJson } from "../http";
import { requireUser } from "../middleware/require-user";
import { listTrash } from "../services/lifecycle-read";
import { previewRestoration, restoreDeleted } from "../services/restorations";
import { listTrashBatches } from "../services/trash-batches";
export const trashApi = new Hono<AppEnv>();
trashApi.use(
  "*",
  requireUser,
  bodyLimit({
    maxSize: 32 * 1024,
    onError: (c) => c.json({ message: "请求内容过大", requestId: c.get("requestId") }, 413),
  }),
);
trashApi.post("/:kind/:id/restore", async (c) => {
  const kind = z.enum(["batch", "item", "outfit"]).safeParse(c.req.param("kind"));
  if (!kind.success) throw new HttpError(422, "恢复类型无效");
  const input = await readJson(c, revisionInputSchema);
  return c.json({
    ...(await restoreDeleted(
      c.env.DB,
      c.get("userId"),
      { kind: kind.data, id: c.req.param("id") },
      input.revision,
    )),
    requestId: c.get("requestId"),
  });
});

trashApi.get("/batches", async (c) => {
  const query = trashBatchQuerySchema.safeParse(c.req.query());
  if (!query.success) throw new HttpError(422, "分页条件无效");
  return c.json(await listTrashBatches(c.env.DB, c.get("userId"), query.data));
});
trashApi.get("/", async (c) => {
  const query = trashQuerySchema.safeParse(c.req.query());
  if (!query.success) throw new HttpError(422, "筛选条件无效");
  return c.json({
    ...(await listTrash(c.env.DB, c.get("userId"), query.data)),
    requestId: c.get("requestId"),
  });
});

trashApi.get("/:kind/:id/preview", async (c) => {
  const kind = z.enum(["batch", "item", "outfit"]).safeParse(c.req.param("kind"));
  if (!kind.success) throw new HttpError(422, "恢复类型无效");
  return c.json({
    ...(await previewRestoration(c.env.DB, c.get("userId"), {
      kind: kind.data,
      id: c.req.param("id"),
    })),
    requestId: c.get("requestId"),
  });
});
