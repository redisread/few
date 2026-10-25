import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import {
  createItemSchema,
  itemQuerySchema,
  revisionInputSchema,
  sceneInputSchema,
} from "../../shared/item-contracts";
import { type AppEnv, HttpError, readJson } from "../http";
import { requireUser } from "../middleware/require-user";
import { bootstrap, readWardrobe } from "../services/bootstrap";
import { copyItem, updateItem } from "../services/item-edit";
import { listItems } from "../services/item-list";
import { createItem, getItem } from "../services/items";
import { createScene } from "../services/scenes";

export const wardrobe = new Hono<AppEnv>();
for (const path of ["/bootstrap", "/items", "/items/*", "/scenes"]) {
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
  const input = await readJson(c, createItemSchema);
  return c.json({
    ...(await updateItem(c.env.DB, c.get("userId"), c.req.param("id"), input.revision, input.item)),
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
