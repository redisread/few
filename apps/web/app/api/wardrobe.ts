import {
  createItemSchema,
  itemQuerySchema,
  revisionInputSchema,
  sceneInputSchema,
} from "@palette/api/item-contracts";
import { clearanceQuerySchema, clearanceSchema, deleteItemSchema } from "@palette/api/lifecycle";
import { typeChangeQuerySchema, updateItemSchema } from "@palette/api/type-changes";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { type AppEnv, HttpError, readJson } from "../../src/server/http";
import { requireUser } from "../../src/server/middleware/require-user";
import { bootstrap, readWardrobe } from "../../src/server/services/bootstrap";
import { clearItem, itemImpact, restoreClearance } from "../../src/server/services/clearances";
import { deleteItem } from "../../src/server/services/deletions";
import { copyItem, updateItem } from "../../src/server/services/item-edit";
import { listItems } from "../../src/server/services/item-list";
import { createItem, getItem } from "../../src/server/services/items";
import { listClearances } from "../../src/server/services/lifecycle-read";
import { createScene } from "../../src/server/services/scenes";
import { previewTypeChange } from "../../src/server/services/type-changes";

export const wardrobe = new Hono<AppEnv>();
for (const path of ["/bootstrap", "/items", "/items/*", "/scenes", "/clearances"]) {
  wardrobe.use(
    path,
    bodyLimit({
      maxSize: 32 * 1024,
      onError: (c) => c.json({ message: "请求内容过大", requestId: c.get("requestId") }, 413),
    }),
  );
  wardrobe.use(path, requireUser);
}
wardrobe.post("/bootstrap", async (c) =>
  c.json({ ...(await bootstrap(c.env.DB, c.get("userId"))), requestId: c.get("requestId") }),
);
wardrobe.get("/scenes", async (c) =>
  c.json({ ...(await readWardrobe(c.env.DB, c.get("userId"))), requestId: c.get("requestId") }),
);
wardrobe.post("/scenes", async (c) => {
  const input = await readJson(c, sceneInputSchema);
  return c.json(
    {
      ...(await createScene(c.env.DB, c.get("userId"), input.revision, input.name)),
      requestId: c.get("requestId"),
    },
    201,
  );
});
wardrobe.get("/items", async (c) => {
  const parsed = itemQuerySchema.safeParse(c.req.query());
  if (!parsed.success) throw new HttpError(422, "筛选条件无效");
  return c.json({
    ...(await listItems(c.env.DB, c.get("userId"), parsed.data)),
    requestId: c.get("requestId"),
  });
});
wardrobe.post("/items", async (c) => {
  const input = await readJson(c, createItemSchema);
  return c.json(
    {
      ...(await createItem(c.env.DB, c.get("userId"), input.revision, input.item)),
      requestId: c.get("requestId"),
    },
    201,
  );
});
wardrobe.get("/items/:id", async (c) => {
  const item = await getItem(c.env.DB, c.get("userId"), c.req.param("id"));
  if (!item) throw new HttpError(404, "衣物不存在");
  return c.json({ item, requestId: c.get("requestId") });
});

wardrobe.patch("/items/:id", async (c) => {
  const input = await readJson(c, updateItemSchema);
  return c.json({
    ...(await updateItem(
      c.env.DB,
      c.get("userId"),
      c.req.param("id"),
      input.revision,
      input.item,
      input.resolutions,
    )),
    requestId: c.get("requestId"),
  });
});
wardrobe.post("/items/:id/copy", async (c) => {
  const input = await readJson(c, revisionInputSchema);
  return c.json(
    {
      ...(await copyItem(c.env.DB, c.get("userId"), c.req.param("id"), input.revision)),
      requestId: c.get("requestId"),
    },
    201,
  );
});

wardrobe.get("/items/:id/impact", async (c) =>
  c.json({
    ...(await itemImpact(c.env.DB, c.get("userId"), c.req.param("id"))),
    requestId: c.get("requestId"),
  }),
);
wardrobe.post("/items/:id/clearance", async (c) => {
  const input = await readJson(c, clearanceSchema);
  return c.json({
    ...(await clearItem(c.env.DB, c.get("userId"), c.req.param("id"), input)),
    requestId: c.get("requestId"),
  });
});
wardrobe.post("/items/:id/clearance/restore", async (c) => {
  const input = await readJson(c, revisionInputSchema);
  return c.json({
    ...(await restoreClearance(c.env.DB, c.get("userId"), c.req.param("id"), input.revision)),
    requestId: c.get("requestId"),
  });
});
wardrobe.post("/items/:id/delete", async (c) => {
  const input = await readJson(c, deleteItemSchema);
  return c.json({
    ...(await deleteItem(
      c.env.DB,
      c.get("userId"),
      c.req.param("id"),
      input.revision,
      input.cascade,
    )),
    requestId: c.get("requestId"),
  });
});

wardrobe.get("/clearances", async (c) => {
  const query = clearanceQuerySchema.safeParse(c.req.query());
  if (!query.success) throw new HttpError(422, "筛选条件无效");
  return c.json({
    ...(await listClearances(c.env.DB, c.get("userId"), query.data)),
    requestId: c.get("requestId"),
  });
});

wardrobe.get("/items/:id/type-change", async (c) => {
  const query = typeChangeQuerySchema.safeParse(c.req.query());
  if (!query.success) throw new HttpError(422, "衣物类型无效");
  return c.json({
    ...(await previewTypeChange(c.env.DB, c.get("userId"), c.req.param("id"), query.data.typeId)),
    requestId: c.get("requestId"),
  });
});
